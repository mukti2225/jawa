import { and, desc, eq, gte, lt } from "drizzle-orm";
import { db } from "@/db";
import {
  activityLogs,
  agentHandoffs,
  collaborationArtifacts,
  collaborationMembers,
  collaborationTasks,
  collaborationWorkflows,
  goalDeliverables,
  type AgentHandoffRow,
  type CollaborationArtifactRow,
  type CollaborationMemberRow,
  type CollaborationTaskRow,
  type CollaborationWorkflowRow,
  type ProfileRow,
} from "@/db/schema";
import { frameUntrustedData } from "@/core/ai/agent-safety";
import { getActiveAIProvider } from "@/core/ai/gemini-provider";
import { buildJawirPersonalityPrompt } from "@/core/ai/personality";
import { getAIConfig } from "@/core/ai/provider";
import { getDailyAiUsage, recordAiUsage } from "@/core/ai/usage";
import {
  ensureAllAgentDefinitions,
  executeAuthorizedAgentTool,
} from "@/core/agent/registry";
import { getAgentSpec } from "@/core/agent/types";
import { getLocalTimeParts } from "@/core/intelligence/types";
import { acquireJobLock, releaseJobLock } from "@/core/jobs/locks";
import { createNotification } from "@/core/notifications/engine";
import { buildCollaborationPlanDeterministically } from "./team-formation.ts";
import {
  aggregateAndEvaluateCollaboration,
  validateAndSanitizeHandoff,
  type CollaborationScenario,
} from "./types.ts";

export interface CollaborationWorkflowBundle {
  workflow: CollaborationWorkflowRow;
  members: CollaborationMemberRow[];
  tasks: CollaborationTaskRow[];
  handoffs: AgentHandoffRow[];
  artifacts: CollaborationArtifactRow[];
}

async function getCollaborationWorkflowsToday(
  ownerId: string,
  timeZone: string
): Promise<number> {
  const localDate = getLocalTimeParts(new Date(), timeZone).dateKey;
  const startOfDay =
    timeZone === "Asia/Jakarta"
      ? new Date(`${localDate}T00:00:00+07:00`)
      : new Date(`${localDate}T00:00:00Z`);

  const rows = await db
    .select({ id: collaborationWorkflows.id })
    .from(collaborationWorkflows)
    .where(
      and(
        eq(collaborationWorkflows.ownerId, ownerId),
        gte(collaborationWorkflows.createdAt, startOfDay)
      )
    );
  return rows.length;
}

export async function createCollaborationWorkflow(input: {
  profile: ProfileRow;
  objective: string;
  scenarioOverride?: CollaborationScenario;
  executionModeOverride?: "sequential" | "parallel_bounded";
  goalId?: string | null;
}): Promise<
  | { ok: true; workflow: CollaborationWorkflowRow }
  | { ok: false; error: string }
> {
  const ownerId = input.profile.id;
  const objective = input.objective.trim();
  if (objective.length < 6) {
    return {
      ok: false,
      error: "Tujuan kolaborasi terlalu singkat. Jelaskan sasaran tim dengan jelas.",
    };
  }

  const todayCount = await getCollaborationWorkflowsToday(
    ownerId,
    input.profile.timezone
  );
  if (todayCount >= 1) {
    return {
      ok: false,
      error: "Batas harian 1 workflow multi-agen baru per hari telah tercapai.",
    };
  }

  const plan = buildCollaborationPlanDeterministically({
    objective,
    scenarioOverride: input.scenarioOverride,
    executionModeOverride: input.executionModeOverride,
  });

  const idempotencyKey = `collab:${Date.now()}:${objective.slice(0, 24)}`;

  const [workflow] = await db
    .insert(collaborationWorkflows)
    .values({
      ownerId,
      goalId: input.goalId ?? null,
      title: plan.title,
      objective: plan.objective,
      scenario: plan.scenario,
      executionMode: plan.executionMode,
      status: "awaiting_approval",
      planApproved: false,
      planVersion: 1,
      successCriteria: plan.successCriteria,
      maxAgents: plan.members.length,
      maxParallelTasks: 2,
      maxAiBudget: plan.maxAiBudget,
      maxSteps: plan.maxSteps,
      idempotencyKey,
    })
    .returning();

  await db.insert(collaborationMembers).values(
    plan.members.map((m) => ({
      ownerId,
      workflowId: workflow.id,
      agentId: m.agentId,
      agentName: m.agentName,
      roleSummary: m.roleSummary,
      allowedTools: m.allowedTools,
      allowedDataSources: m.allowedDataSources,
      orderIndex: m.orderIndex,
    }))
  );

  await db.insert(collaborationTasks).values(
    plan.tasks.map((t) => ({
      ownerId,
      workflowId: workflow.id,
      orderIndex: t.orderIndex,
      assignedAgentId: t.assignedAgentId,
      title: t.title,
      objective: t.objective,
      dependsOnIndices: t.dependsOnIndices,
      parallelGroup: t.parallelGroup,
      allowedCapabilities: t.allowedCapabilities,
      allowedTools: t.allowedTools,
      expectedOutput: t.expectedOutput,
      aiBudget: t.aiBudget,
      status: "pending",
      idempotencyKey: `collab_task:${workflow.id}:${t.orderIndex}`,
    }))
  );

  await db.insert(activityLogs).values({
    ownerId,
    title: `Rencana kolaborasi dibuat: ${workflow.title}`,
    detail: `${plan.members.length} agen · ${plan.tasks.length} subtask · menunggu persetujuan pemilik`,
    category: "create",
    engine: "Team Orchestrator",
    status: "ok",
    aiCallsUsed: 0,
  });

  return { ok: true, workflow };
}

export async function approveCollaborationWorkflow(input: {
  ownerId: string;
  workflowId: string;
  approved: boolean;
}): Promise<{ ok: true; status: string } | { ok: false; error: string }> {
  const [wf] = await db
    .select()
    .from(collaborationWorkflows)
    .where(
      and(
        eq(collaborationWorkflows.id, input.workflowId),
        eq(collaborationWorkflows.ownerId, input.ownerId)
      )
    )
    .limit(1);

  if (!wf) return { ok: false, error: "Workflow kolaborasi tidak ditemukan." };

  const nextStatus = input.approved ? "draft" : "cancelled";
  await db
    .update(collaborationWorkflows)
    .set({
      planApproved: input.approved,
      status: nextStatus,
      updatedAt: new Date(),
    })
    .where(eq(collaborationWorkflows.id, wf.id));

  return { ok: true, status: nextStatus };
}

export async function updateCollaborationWorkflowStatus(input: {
  ownerId: string;
  workflowId: string;
  status: "paused" | "cancelled" | "draft";
}): Promise<{ ok: true } | { ok: false; error: string }> {
  await db
    .update(collaborationWorkflows)
    .set({ status: input.status, updatedAt: new Date() })
    .where(
      and(
        eq(collaborationWorkflows.id, input.workflowId),
        eq(collaborationWorkflows.ownerId, input.ownerId)
      )
    );
  return { ok: true };
}

/**
 * Executes a collaboration workflow sequentially or in bounded parallel (max 2),
 * enforcing per-agent enablement, permissions, checkpoints, handoff sanitization,
 * and atomic shared AI budget.
 */
export async function executeCollaborationWorkflow(input: {
  profile: ProfileRow;
  workflowId: string;
  trigger: "manual" | "scheduled";
}): Promise<
  | { ok: true; status: string; aiCallsUsed: number }
  | { ok: false; error: string }
> {
  const ownerId = input.profile.id;
  const now = new Date();

  const [wf] = await db
    .select()
    .from(collaborationWorkflows)
    .where(
      and(
        eq(collaborationWorkflows.id, input.workflowId),
        eq(collaborationWorkflows.ownerId, ownerId)
      )
    )
    .limit(1);

  if (!wf) return { ok: false, error: "Workflow kolaborasi tidak ditemukan." };
  if (!wf.planApproved) {
    return {
      ok: false,
      error: "Rencana kolaborasi belum disetujui pemilik.",
    };
  }
  if (wf.status === "cancelled" || wf.status === "paused") {
    return {
      ok: false,
      error: `Workflow berstatus "${wf.status}".`,
    };
  }

  const [members, tasks, allAgentDefs] = await Promise.all([
    db
      .select()
      .from(collaborationMembers)
      .where(eq(collaborationMembers.workflowId, wf.id))
      .orderBy(collaborationMembers.orderIndex),
    db
      .select()
      .from(collaborationTasks)
      .where(eq(collaborationTasks.workflowId, wf.id))
      .orderBy(collaborationTasks.orderIndex),
    ensureAllAgentDefinitions(ownerId),
  ]);

  const defMap = new Map(allAgentDefs.map((d) => [d.agentId, d]));
  for (const m of members) {
    const def = defMap.get(m.agentId);
    if (!def || !def.enabled || def.emergencyPaused) {
      return {
        ok: false,
        error: def?.emergencyPaused
          ? `${m.agentName} sedang dijeda darurat di Pengaturan.`
          : `${m.agentName} belum aktif. Aktifkan semua anggota tim di Pengaturan -> Orkestrator Agen sebelum menjalankan kolaborasi.`,
      };
    }
  }

  const lock = await acquireJobLock(`collab_exec:${wf.id}`, ownerId, 28_000, now);
  if (!lock) {
    return { ok: false, error: "Workflow kolaborasi sedang dijalankan proses lain." };
  }

  try {
    await db
      .update(collaborationWorkflows)
      .set({
        status: "running",
        startedAt: wf.startedAt ?? now,
        updatedAt: now,
      })
      .where(eq(collaborationWorkflows.id, wf.id));

    const effectiveMaxAiBudget =
      input.trigger === "scheduled"
        ? Math.min(3, wf.maxAiBudget)
        : Math.min(6, wf.maxAiBudget);

    let sharedAiCallsUsed = wf.aiCallsUsed;
    let totalStepsExecuted = wf.stepsExecuted;

    // Atomic reservation helper for bounded parallel tasks
    const tryReserveAiCall = (): boolean => {
      if (sharedAiCallsUsed >= effectiveMaxAiBudget) return false;
      sharedAiCallsUsed += 1;
      return true;
    };

    const runSingleSubtask = async (task: CollaborationTaskRow) => {
      const def = defMap.get(task.assignedAgentId)!;
      const spec = getAgentSpec(task.assignedAgentId);

      // Re-check workflow pause/cancel before starting task
      const [freshWf] = await db
        .select({ status: collaborationWorkflows.status })
        .from(collaborationWorkflows)
        .where(eq(collaborationWorkflows.id, wf.id))
        .limit(1);
      if (freshWf?.status === "cancelled" || freshWf?.status === "paused") {
        return;
      }

      await db
        .update(collaborationTasks)
        .set({
          status: "running",
          attemptCount: task.attemptCount + 1,
          updatedAt: new Date(),
        })
        .where(eq(collaborationTasks.id, task.id));

      const startStep = Math.max(0, task.checkpointStepIndex + 1);
      const collectedData: Record<string, unknown>[] = [];
      const sourceRefs: { source: string; label: string; syncedAt?: string | null }[] = [];

      for (let stepIdx = startStep; stepIdx < task.allowedTools.length; stepIdx++) {
        if (totalStepsExecuted >= wf.maxSteps) break;
        const toolId = task.allowedTools[stepIdx];

        const toolRes = await executeAuthorizedAgentTool({
          ownerId,
          toolId,
          params: { query: task.objective },
          allowedTools: def.allowedTools,
        });
        totalStepsExecuted++;
        collectedData.push({
          toolId,
          summary: toolRes.summary,
          data: toolRes.sanitizedData,
        });
        sourceRefs.push({
          source: toolId,
          label: toolRes.summary,
          syncedAt: new Date().toISOString(),
        });

        await db
          .update(collaborationTasks)
          .set({ checkpointStepIndex: stepIdx, updatedAt: new Date() })
          .where(eq(collaborationTasks.id, task.id));
      }

      // Read permitted upstream handoffs as untrusted data
      const upstreamHandoffs = await db
        .select()
        .from(agentHandoffs)
        .where(
          and(
            eq(agentHandoffs.workflowId, wf.id),
            eq(agentHandoffs.toAgentId, task.assignedAgentId)
          )
        );

      const deterministicSummary = collectedData
        .map((d) => `• ${String(d.summary)}`)
        .join("\n");

      let finalTaskSummary = deterministicSummary || "Langkah deterministik selesai.";
      let taskAiCalls = 0;

      const config = getAIConfig(input.profile.aiDailyLimit);
      const globalQuota = await getDailyAiUsage(
        ownerId,
        input.profile.timezone,
        config.dailyLimit
      );

      if (
        collectedData.length > 0 &&
        globalQuota.remaining > sharedAiCallsUsed &&
        Boolean(process.env.GEMINI_API_KEY?.trim()) &&
        tryReserveAiCall()
      ) {
        try {
          const provider = getActiveAIProvider(config.model);
          const aiRes = await provider.generate({
            system: [
              buildJawirPersonalityPrompt("agent_summary"),
              `Peran dalam tim: ${spec.name}.`,
              `Instruksi: ${spec.instructions}`,
              `Keterbatasan: ${spec.limitations.join(" ")}`,
              "Sajikan hasil subtask secara ringkas dalam Bahasa Indonesia berdasarkan fakta terverifikasi.",
            ].join(" "),
            messages: [
              {
                role: "user",
                content: frameUntrustedData(
                  "collaboration_subtask_context",
                  JSON.stringify({
                    taskTitle: task.title,
                    collectedData,
                    upstreamHandoffs: upstreamHandoffs.map((h) => ({
                      from: h.fromAgentId,
                      summary: h.relevantOutput,
                      facts: h.verifiedFacts,
                    })),
                  }),
                  2200
                ),
              },
            ],
            tools: {},
            maxSteps: 1,
            maxOutputTokens: 280,
          });
          taskAiCalls = aiRes.attempts;
          if (aiRes.text.trim()) {
            finalTaskSummary = aiRes.text.trim();
          }
          await recordAiUsage({
            ownerId,
            provider: provider.id,
            model: provider.model,
            route: "multi_agent_collaboration",
            agentId: task.assignedAgentId,
            executionMode: "collaboration",
            inputTokens: aiRes.inputTokens,
            outputTokens: aiRes.outputTokens,
            totalTokens: aiRes.totalTokens,
            requestCount: aiRes.attempts,
            status: "ok",
          });
        } catch {
          // Keep deterministic summary cleanly
        }
      }

      await db
        .update(collaborationTasks)
        .set({
          status: "completed",
          aiCallsUsed: task.aiCallsUsed + taskAiCalls,
          outputSummary: finalTaskSummary,
          sanitizedOutput: { collectedData },
          sourceReferences: sourceRefs,
          completedAt: new Date(),
          updatedAt: new Date(),
        })
        .where(eq(collaborationTasks.id, task.id));

      // Store shared workspace artifact (14-day retention)
      await db.insert(collaborationArtifacts).values({
        ownerId,
        workflowId: wf.id,
        producingAgentId: task.assignedAgentId,
        accessScope: "workflow_members",
        title: task.title,
        content: finalTaskSummary,
        sourceReferences: sourceRefs,
        version: wf.planVersion,
        expiresAt: new Date(Date.now() + 14 * 86400_000),
      });

      // Emit validated handoff to immediate downstream dependent tasks
      const downstreamTasks = tasks.filter((dt) =>
        dt.dependsOnIndices.includes(task.orderIndex)
      );
      for (const dt of downstreamTasks) {
        const sanitized = validateAndSanitizeHandoff({
          fromAgentId: task.assignedAgentId,
          toAgentId: dt.assignedAgentId,
          relevantOutput: finalTaskSummary,
          verifiedFacts: collectedData.map((d) => String(d.summary)),
          assumptions: [],
          remainingQuestions: [],
          knownLimitations: spec.limitations,
          expectedNextAction: dt.objective,
          sourceReferences: sourceRefs,
        });
        if (sanitized.ok) {
          await db.insert(agentHandoffs).values({
            ownerId,
            workflowId: wf.id,
            fromTaskId: task.id,
            fromAgentId: sanitized.handoff.fromAgentId,
            toAgentId: sanitized.handoff.toAgentId,
            relevantOutput: sanitized.handoff.relevantOutput,
            verifiedFacts: sanitized.handoff.verifiedFacts,
            assumptions: sanitized.handoff.assumptions,
            remainingQuestions: sanitized.handoff.remainingQuestions,
            knownLimitations: sanitized.handoff.knownLimitations,
            expectedNextAction: sanitized.handoff.expectedNextAction,
            sourceReferences: sanitized.handoff.sourceReferences,
          });
        }
      }
    };

    // Execute ready tasks wave-by-wave (respecting dependencies & max 2 parallel)
    let safetyLoop = 0;
    while (safetyLoop < 10) {
      safetyLoop++;
      const currentTasks = await db
        .select()
        .from(collaborationTasks)
        .where(eq(collaborationTasks.workflowId, wf.id))
        .orderBy(collaborationTasks.orderIndex);

      const completedIndices = new Set(
        currentTasks.filter((t) => t.status === "completed").map((t) => t.orderIndex)
      );
      const failedOrBlockedIndices = new Set(
        currentTasks
          .filter((t) => t.status === "failed" || t.status === "blocked")
          .map((t) => t.orderIndex)
      );

      // Block downstream tasks whose upstream dependency failed/blocked
      for (const t of currentTasks) {
        if (
          t.status === "pending" &&
          t.dependsOnIndices.some((d) => failedOrBlockedIndices.has(d))
        ) {
          await db
            .update(collaborationTasks)
            .set({ status: "blocked", errorMessage: "Dependensi upstream gagal.", updatedAt: new Date() })
            .where(eq(collaborationTasks.id, t.id));
        }
      }

      const readyTasks = currentTasks.filter(
        (t) =>
          (t.status === "pending" || t.status === "paused") &&
          t.dependsOnIndices.every((d) => completedIndices.has(d))
      );

      if (readyTasks.length === 0) break;

      const batch =
        wf.executionMode === "parallel_bounded"
          ? readyTasks.slice(0, 2)
          : readyTasks.slice(0, 1);

      await Promise.all(batch.map((t) => runSingleSubtask(t)));
    }

    const finalTasks = await db
      .select()
      .from(collaborationTasks)
      .where(eq(collaborationTasks.workflowId, wf.id))
      .orderBy(collaborationTasks.orderIndex);

    const evaluation = aggregateAndEvaluateCollaboration({
      tasks: finalTasks.map((t) => ({
        orderIndex: t.orderIndex,
        assignedAgentId: t.assignedAgentId,
        agentName: getAgentSpec(t.assignedAgentId).name,
        title: t.title,
        status: t.status,
        outputSummary: t.outputSummary,
        sourceReferences: t.sourceReferences,
      })),
      successCriteria: wf.successCriteria,
    });

    await db
      .update(collaborationWorkflows)
      .set({
        status: evaluation.status,
        aiCallsUsed: sharedAiCallsUsed,
        stepsExecuted: totalStepsExecuted,
        aggregatedResult: evaluation.aggregatedResult,
        evaluationSummary: evaluation.evaluationSummary,
        conflictsDetected: evaluation.conflicts,
        completedAt: evaluation.status === "completed" ? new Date() : null,
        updatedAt: new Date(),
      })
      .where(eq(collaborationWorkflows.id, wf.id));

    if (wf.goalId) {
      await db.insert(goalDeliverables).values({
        ownerId,
        goalId: wf.goalId,
        deliverableType: "project_analysis",
        title: `Hasil Kolaborasi: ${wf.title}`,
        content: evaluation.aggregatedResult,
        sourceReferences: finalTasks.flatMap((t) => t.sourceReferences),
        generationMethod: sharedAiCallsUsed > 0 ? "ai_assisted" : "deterministic",
        version: wf.planVersion,
        reviewStatus: "pending_review",
      });
    }

    await createNotification({
      ownerId,
      category: "recommendation",
      title: `Kolaborasi Tim ${evaluation.status === "completed" ? "Selesai" : "Diperbarui"}`,
      message: `${wf.title} — ${evaluation.evaluationSummary}`,
      priority: "medium",
      sourceType: "collaboration",
      sourceId: wf.id,
      relatedUrl: "/assistant",
      deduplicationKey: `collab:done:${wf.id}:${evaluation.status}`,
    });

    await db.insert(activityLogs).values({
      ownerId,
      title: `Kolaborasi multi-agen (${evaluation.status}): ${wf.title}`,
      detail: `${totalStepsExecuted} langkah · ${sharedAiCallsUsed} panggilan AI`,
      category: "automation",
      engine: "Team Orchestrator",
      status: evaluation.status === "completed" ? "ok" : "warning",
      aiCallsUsed: sharedAiCallsUsed,
    });

    return { ok: true, status: evaluation.status, aiCallsUsed: sharedAiCallsUsed };
  } finally {
    await releaseJobLock(lock);
  }
}

export async function getCollaborationWorkspaceData(
  ownerId: string
): Promise<CollaborationWorkflowBundle[]> {
  const workflows = await db
    .select()
    .from(collaborationWorkflows)
    .where(eq(collaborationWorkflows.ownerId, ownerId))
    .orderBy(desc(collaborationWorkflows.createdAt))
    .limit(6);

  return Promise.all(
    workflows.map(async (workflow) => {
      const [members, tasks, handoffs, artifacts] = await Promise.all([
        db
          .select()
          .from(collaborationMembers)
          .where(eq(collaborationMembers.workflowId, workflow.id))
          .orderBy(collaborationMembers.orderIndex),
        db
          .select()
          .from(collaborationTasks)
          .where(eq(collaborationTasks.workflowId, workflow.id))
          .orderBy(collaborationTasks.orderIndex),
        db
          .select()
          .from(agentHandoffs)
          .where(eq(agentHandoffs.workflowId, workflow.id))
          .orderBy(agentHandoffs.createdAt),
        db
          .select()
          .from(collaborationArtifacts)
          .where(eq(collaborationArtifacts.workflowId, workflow.id))
          .orderBy(collaborationArtifacts.createdAt),
      ]);

      return { workflow, members, tasks, handoffs, artifacts };
    })
  );
}

export async function cleanupExpiredCollaborationStates(
  ownerId: string
): Promise<{ deletedArtifacts: number }> {
  const now = new Date();
  const deleted = await db
    .delete(collaborationArtifacts)
    .where(
      and(
        eq(collaborationArtifacts.ownerId, ownerId),
        lt(collaborationArtifacts.expiresAt, now)
      )
    )
    .returning({ id: collaborationArtifacts.id });
  return { deletedArtifacts: deleted.length };
}
