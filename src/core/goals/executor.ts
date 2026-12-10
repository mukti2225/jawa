import { and, desc, eq, gte } from "drizzle-orm";
import { db } from "@/db";
import {
  activityLogs,
  agentRuns,
  goalDeliverables,
  goalExecutionCheckpoints,
  goalExecutionPolicies,
  goalMilestones,
  goalPlanVersions,
  goalRelationships,
  goals,
  goalWorkItems,
  type GoalDeliverableRow,
  type GoalExecutionPolicyRow,
  type GoalMilestoneRow,
  type GoalRow,
  type GoalWorkItemRow,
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
import {
  buildAdaptiveReplanNote,
  decomposeGoalDeterministically,
} from "./decomposer.ts";
import {
  computeGoalProgressAndVerification,
  evaluateScheduledPolicyEligibility,
  type GoalExecutionPolicyMode,
} from "./types.ts";

export interface GoalFullBundle {
  goal: GoalRow;
  milestones: GoalMilestoneRow[];
  workItems: GoalWorkItemRow[];
  policy: GoalExecutionPolicyRow | null;
  deliverables: GoalDeliverableRow[];
  checkpointsCount: number;
}

export async function createGoalWithDecomposedPlan(input: {
  ownerId: string;
  title: string;
  description?: string;
  contextReason?: string;
  priority?: "high" | "medium" | "low";
  targetDate?: Date | null;
  projectId?: string | null;
  preferredAgentId?: string | null;
  successCriteria?: string[];
}): Promise<{ goal: GoalRow; milestonesCount: number; workItemsCount: number }> {
  const plan = decomposeGoalDeterministically({
    title: input.title,
    description: input.description,
    preferredAgentId: input.preferredAgentId,
  });

  const [goal] = await db
    .insert(goals)
    .values({
      ownerId: input.ownerId,
      title: input.title.trim(),
      description: (input.description ?? "").trim(),
      contextReason: (input.contextReason ?? "").trim(),
      priority: input.priority ?? "medium",
      successCriteria:
        input.successCriteria && input.successCriteria.length > 0
          ? input.successCriteria
          : plan.milestones.map((m) => m.successIndicator),
      selectedAgentId: plan.primaryAgentId,
      executionPolicyMode: "manual",
      planApproved: false,
      planVersion: 1,
      targetDate: input.targetDate ?? null,
      status: "awaiting_approval",
      progressPercent: 0,
    })
    .returning();

  if (input.projectId) {
    await db
      .insert(goalRelationships)
      .values({
        ownerId: input.ownerId,
        goalId: goal.id,
        targetType: "project",
        targetId: input.projectId,
      })
      .onConflictDoNothing();
  }

  const insertedMilestones = await db
    .insert(goalMilestones)
    .values(
      plan.milestones.map((m) => ({
        ownerId: input.ownerId,
        goalId: goal.id,
        orderIndex: m.orderIndex,
        title: m.title,
        description: m.description,
        successIndicator: m.successIndicator,
        dependsOnIndices: m.dependsOnIndices,
        priority: m.priority,
        weight: m.weight,
        status: "pending",
      }))
    )
    .returning();

  const milestoneIdByIndex = new Map<number, string>(
    insertedMilestones.map((m) => [m.orderIndex, m.id])
  );

  const insertedWorkItems = await db
    .insert(goalWorkItems)
    .values(
      plan.workItems.map((w) => ({
        ownerId: input.ownerId,
        goalId: goal.id,
        milestoneId:
          milestoneIdByIndex.get(w.milestoneIndex) ?? insertedMilestones[0].id,
        orderIndex: w.orderIndex,
        title: w.title,
        objective: w.objective,
        agentId: w.agentId,
        requiredCapabilities: w.requiredCapabilities,
        allowedTools: w.allowedTools,
        expectedOutput: w.expectedOutput,
        deliverableType: w.deliverableType,
        dependsOnIndices: w.dependsOnIndices,
        requiresApproval: w.requiresApproval,
        maxSteps: w.maxSteps,
        estimatedAiBudget: w.estimatedAiBudget,
        stopConditions: w.stopConditions,
        idempotencyKey: `goal:${goal.id}:v1:wi:${w.orderIndex}`,
        status: "pending",
      }))
    )
    .returning();

  await db.insert(goalPlanVersions).values({
    ownerId: input.ownerId,
    goalId: goal.id,
    version: 1,
    changeSummary: "Rencana awal tujuan dibuat secara deterministik.",
    planSnapshot: plan as unknown as Record<string, unknown>,
    approvedByOwner: false,
  });

  await db.insert(goalExecutionPolicies).values({
    ownerId: input.ownerId,
    goalId: goal.id,
    mode: "manual",
    scheduledEnabled: false,
    allowedCapabilities:
      getAgentSpec(plan.primaryAgentId).allowedCapabilities,
    frequencyMinutes: 1440,
    aiBudgetPerRun: 3,
    maxRunCount: 5,
  });

  await db.insert(activityLogs).values({
    ownerId: input.ownerId,
    title: `Tujuan dibuat: ${goal.title}`,
    detail: `${insertedMilestones.length} milestone · ${insertedWorkItems.length} work item · menunggu persetujuan rencana`,
    category: "create",
    engine: "Goal Engine",
    status: "ok",
    aiCallsUsed: 0,
  });

  return {
    goal,
    milestonesCount: insertedMilestones.length,
    workItemsCount: insertedWorkItems.length,
  };
}

export async function approveGoalPlan(input: {
  ownerId: string;
  goalId: string;
  approved: boolean;
}): Promise<{ ok: true; status: string } | { ok: false; error: string }> {
  const [goal] = await db
    .select()
    .from(goals)
    .where(and(eq(goals.id, input.goalId), eq(goals.ownerId, input.ownerId)))
    .limit(1);

  if (!goal) return { ok: false, error: "Tujuan tidak ditemukan." };

  const now = new Date();
  const nextStatus = input.approved ? "active" : "draft";

  await db
    .update(goals)
    .set({
      planApproved: input.approved,
      status: nextStatus,
      updatedAt: now,
    })
    .where(eq(goals.id, goal.id));

  await db
    .update(goalPlanVersions)
    .set({
      approvedByOwner: input.approved,
      approvedAt: input.approved ? now : null,
    })
    .where(
      and(
        eq(goalPlanVersions.goalId, goal.id),
        eq(goalPlanVersions.version, goal.planVersion)
      )
    );

  await db.insert(activityLogs).values({
    ownerId: input.ownerId,
    title: input.approved
      ? `Rencana tujuan disetujui: ${goal.title}`
      : `Rencana tujuan ditolak: ${goal.title}`,
    detail: `Versi rencana v${goal.planVersion}`,
    category: "update",
    engine: "Goal Engine",
    status: "ok",
    aiCallsUsed: 0,
  });

  return { ok: true, status: nextStatus };
}

export async function configureGoalExecutionPolicy(input: {
  ownerId: string;
  goalId: string;
  mode: GoalExecutionPolicyMode;
  scheduledEnabled: boolean;
  expiresInDays?: number;
  frequencyMinutes?: number;
  aiBudgetPerRun?: number;
  maxRunCount?: number;
}): Promise<{ ok: true } | { ok: false; error: string }> {
  const [goal] = await db
    .select()
    .from(goals)
    .where(and(eq(goals.id, input.goalId), eq(goals.ownerId, input.ownerId)))
    .limit(1);
  if (!goal) return { ok: false, error: "Tujuan tidak ditemukan." };

  const now = new Date();
  const isScheduled =
    input.mode === "scheduled_proactive" && input.scheduledEnabled;
  const expiresAt = isScheduled
    ? new Date(now.getTime() + Math.max(1, input.expiresInDays ?? 7) * 86400_000)
    : null;

  await db
    .update(goals)
    .set({ executionPolicyMode: input.mode, updatedAt: now })
    .where(eq(goals.id, goal.id));

  await db
    .update(goalExecutionPolicies)
    .set({
      mode: input.mode,
      scheduledEnabled: isScheduled,
      expiresAt,
      frequencyMinutes: Math.max(60, input.frequencyMinutes ?? 1440),
      aiBudgetPerRun: Math.min(3, Math.max(0, input.aiBudgetPerRun ?? 3)),
      maxRunCount: Math.min(20, Math.max(1, input.maxRunCount ?? 5)),
      revokedAt: null,
      updatedAt: now,
    })
    .where(eq(goalExecutionPolicies.goalId, goal.id));

  return { ok: true };
}

export async function revokeScheduledGoalAuthorization(input: {
  ownerId: string;
  goalId: string;
}): Promise<{ ok: true } | { ok: false; error: string }> {
  const now = new Date();
  const [goal] = await db
    .select()
    .from(goals)
    .where(and(eq(goals.id, input.goalId), eq(goals.ownerId, input.ownerId)))
    .limit(1);
  if (!goal) return { ok: false, error: "Tujuan tidak ditemukan." };

  await db
    .update(goals)
    .set({ executionPolicyMode: "manual", updatedAt: now })
    .where(eq(goals.id, goal.id));

  await db
    .update(goalExecutionPolicies)
    .set({
      mode: "manual",
      scheduledEnabled: false,
      revokedAt: now,
      updatedAt: now,
    })
    .where(eq(goalExecutionPolicies.goalId, goal.id));

  return { ok: true };
}

export async function updateGoalLifecycleStatus(input: {
  ownerId: string;
  goalId: string;
  status: "active" | "paused" | "cancelled" | "archived";
}): Promise<{ ok: true } | { ok: false; error: string }> {
  const now = new Date();
  await db
    .update(goals)
    .set({ status: input.status, updatedAt: now })
    .where(and(eq(goals.id, input.goalId), eq(goals.ownerId, input.ownerId)));

  if (input.status === "cancelled") {
    await db
      .update(goalExecutionPolicies)
      .set({ scheduledEnabled: false, revokedAt: now, updatedAt: now })
      .where(eq(goalExecutionPolicies.goalId, input.goalId));
    await db
      .update(goalExecutionCheckpoints)
      .set({ status: "cancelled", updatedAt: now })
      .where(eq(goalExecutionCheckpoints.goalId, input.goalId));
  }

  return { ok: true };
}

export async function removeGoalWorkItem(input: {
  ownerId: string;
  goalId: string;
  workItemId: string;
}): Promise<{ ok: true } | { ok: false; error: string }> {
  const [goal] = await db
    .select()
    .from(goals)
    .where(and(eq(goals.id, input.goalId), eq(goals.ownerId, input.ownerId)))
    .limit(1);
  if (!goal) return { ok: false, error: "Tujuan tidak ditemukan." };

  await db
    .delete(goalWorkItems)
    .where(
      and(
        eq(goalWorkItems.id, input.workItemId),
        eq(goalWorkItems.goalId, input.goalId),
        eq(goalWorkItems.ownerId, input.ownerId)
      )
    );

  const replan = buildAdaptiveReplanNote({
    reason: "Pemilik menghapus satu langkah pekerjaan dari rencana.",
    currentVersion: goal.planVersion,
  });

  await db
    .update(goals)
    .set({ planVersion: replan.nextVersion, updatedAt: new Date() })
    .where(eq(goals.id, goal.id));

  await db.insert(goalPlanVersions).values({
    ownerId: input.ownerId,
    goalId: goal.id,
    version: replan.nextVersion,
    changeSummary: replan.changeSummary,
    planSnapshot: { removedWorkItemId: input.workItemId },
    approvedByOwner: goal.planApproved,
  });

  return { ok: true };
}

async function getAgentRunsCountToday(
  ownerId: string,
  timeZone: string
): Promise<{ total: number; scheduledGoalRuns: number }> {
  const localDate = getLocalTimeParts(new Date(), timeZone).dateKey;
  const startOfDay =
    timeZone === "Asia/Jakarta"
      ? new Date(`${localDate}T00:00:00+07:00`)
      : new Date(`${localDate}T00:00:00Z`);

  const rows = await db
    .select({ selectionMode: agentRuns.selectionMode })
    .from(agentRuns)
    .where(
      and(eq(agentRuns.ownerId, ownerId), gte(agentRuns.createdAt, startOfDay))
    );

  return {
    total: rows.length,
    scheduledGoalRuns: rows.filter((r) => r.selectionMode === "scheduled_goal")
      .length,
  };
}

/**
 * Durable, checkpointed Goal Work Item executor.
 * Can execute manually or via authorized scheduled job without repeating completed steps.
 */
export async function executeNextGoalWorkItem(input: {
  profile: ProfileRow;
  goalId: string;
  trigger: "manual" | "scheduled";
}): Promise<
  | {
      ok: true;
      workItemTitle: string;
      deliverableId: string | null;
      goalProgressPercent: number;
      aiCallsUsed: number;
    }
  | { ok: false; error: string }
> {
  const ownerId = input.profile.id;
  const now = new Date();

  const [goal] = await db
    .select()
    .from(goals)
    .where(and(eq(goals.id, input.goalId), eq(goals.ownerId, ownerId)))
    .limit(1);

  if (!goal) return { ok: false, error: "Tujuan tidak ditemukan." };
  if (goal.status !== "active") {
    return {
      ok: false,
      error: `Tujuan berstatus "${goal.status}". Aktifkan tujuan terlebih dahulu.`,
    };
  }
  if (!goal.planApproved) {
    return {
      ok: false,
      error: "Rencana tujuan belum disetujui. Tinjau dan setujui rencana terlebih dahulu.",
    };
  }

  const [policy] = await db
    .select()
    .from(goalExecutionPolicies)
    .where(eq(goalExecutionPolicies.goalId, goal.id))
    .limit(1);

  if (input.trigger === "scheduled") {
    if (!policy) {
      return { ok: false, error: "Kebijakan eksekusi tujuan belum tersedia." };
    }
    const elig = evaluateScheduledPolicyEligibility({
      goalStatus: goal.status,
      planApproved: goal.planApproved,
      mode: policy.mode,
      scheduledEnabled: policy.scheduledEnabled,
      expiresAt: policy.expiresAt,
      revokedAt: policy.revokedAt,
      frequencyMinutes: policy.frequencyMinutes,
      lastScheduledRunAt: policy.lastScheduledRunAt,
      runsExecuted: policy.runsExecuted,
      maxRunCount: policy.maxRunCount,
      now,
    });
    if (!elig.eligible) {
      return { ok: false, error: elig.reason };
    }
  }

  // Enforce global daily agent run budget (max 3 total/day, max 1 scheduled/day)
  const runCounts = await getAgentRunsCountToday(ownerId, input.profile.timezone);
  if (runCounts.total >= 3) {
    await createNotification({
      ownerId,
      category: "ai_warning",
      title: "Batas Eksekusi Agen Tercapai",
      message: `Batas harian 3 eksekusi agen untuk tujuan "${goal.title}" telah tercapai.`,
      priority: "medium",
      sourceType: "goal",
      sourceId: goal.id,
      relatedUrl: "/recommendations",
      deduplicationKey: `goal:budget:${goal.id}:${getLocalTimeParts(now, input.profile.timezone).dateKey}`,
    });
    return {
      ok: false,
      error: "Batas total eksekusi agen harian (3/hari) telah tercapai.",
    };
  }
  if (input.trigger === "scheduled" && runCounts.scheduledGoalRuns >= 1) {
    return {
      ok: false,
      error: "Batas eksekusi tujuan terjadwal harian (1/hari) telah tercapai.",
    };
  }

  const allDefs = await ensureAllAgentDefinitions(ownerId);
  const agentDef = allDefs.find((d) => d.agentId === goal.selectedAgentId);
  if (!agentDef || !agentDef.enabled || agentDef.emergencyPaused) {
    const spec = getAgentSpec(goal.selectedAgentId);
    return {
      ok: false,
      error: agentDef?.emergencyPaused
        ? `${spec.name} sedang dijeda darurat.`
        : `${spec.name} belum diaktifkan di Pengaturan -> Orkestrator Agen.`,
    };
  }

  const lock = await acquireJobLock(`goal_exec:${goal.id}`, ownerId, 25_000, now);
  if (!lock) {
    return {
      ok: false,
      error: "Eksekusi tujuan ini sedang berjalan di proses lain.",
    };
  }

  try {
    const [milestones, workItems] = await Promise.all([
      db
        .select()
        .from(goalMilestones)
        .where(eq(goalMilestones.goalId, goal.id))
        .orderBy(goalMilestones.orderIndex),
      db
        .select()
        .from(goalWorkItems)
        .where(eq(goalWorkItems.goalId, goal.id))
        .orderBy(goalWorkItems.orderIndex),
    ]);

    const completedIndices = new Set(
      workItems.filter((w) => w.status === "completed").map((w) => w.orderIndex)
    );

    const nextWorkItem = workItems.find(
      (w) =>
        (w.status === "pending" || w.status === "paused" || w.status === "ready") &&
        w.dependsOnIndices.every((dep) => completedIndices.has(dep))
    );

    if (!nextWorkItem) {
      return {
        ok: false,
        error: "Tidak ada work item yang siap dijalankan.",
      };
    }

    if (nextWorkItem.requiresApproval) {
      await db
        .update(goalWorkItems)
        .set({ status: "awaiting_approval", updatedAt: new Date() })
        .where(eq(goalWorkItems.id, nextWorkItem.id));

      await createNotification({
        ownerId,
        category: "recommendation",
        title: "Pekerjaan Tujuan Menunggu Persetujuan",
        message: `Langkah "${nextWorkItem.title}" pada tujuan "${goal.title}" memerlukan persetujuanmu.`,
        priority: "high",
        sourceType: "goal",
        sourceId: goal.id,
        relatedUrl: "/recommendations",
        deduplicationKey: `goal:approval:${nextWorkItem.id}`,
      });

      return {
        ok: false,
        error: `Work item "${nextWorkItem.title}" memerlukan persetujuan eksplisit sebelum dijalankan.`,
      };
    }

    // Load or initialize durable checkpoint so completed steps are never repeated
    const [existingCheckpoint] = await db
      .select()
      .from(goalExecutionCheckpoints)
      .where(eq(goalExecutionCheckpoints.workItemId, nextWorkItem.id))
      .limit(1);

    const startStepIndex = existingCheckpoint
      ? existingCheckpoint.nextStepIndex
      : 0;
    const collectedResults: Record<string, unknown>[] = existingCheckpoint
      ? [...existingCheckpoint.collectedResults]
      : [];

    const [runRow] = await db
      .insert(agentRuns)
      .values({
        ownerId,
        agentId: agentDef.agentId,
        agentVersion: agentDef.version,
        objective: nextWorkItem.objective,
        selectionMode:
          input.trigger === "scheduled" ? "scheduled_goal" : "manual_goal",
        selectionReason: `Eksekusi tujuan "${goal.title}" (${input.trigger})`,
        intentType: "multi_step_objective",
        status: "running",
        idempotencyKey: `goal_wi_run:${nextWorkItem.id}:${Date.now()}`,
        startedAt: now,
      })
      .returning();

    await db
      .update(goalWorkItems)
      .set({ status: "running", lastRunId: runRow.id, updatedAt: now })
      .where(eq(goalWorkItems.id, nextWorkItem.id));

    const toolsToRun = nextWorkItem.allowedTools.slice(0, nextWorkItem.maxSteps);
    let lastCompletedStep = existingCheckpoint?.lastCompletedStepIndex ?? -1;

    for (let i = startStepIndex; i < toolsToRun.length; i++) {
      const toolId = toolsToRun[i];
      const toolRes = await executeAuthorizedAgentTool({
        ownerId,
        toolId,
        params: { query: nextWorkItem.objective },
        allowedTools: agentDef.allowedTools,
      });

      collectedResults.push({
        stepIndex: i,
        toolId,
        summary: toolRes.summary,
        data: toolRes.sanitizedData,
      });
      lastCompletedStep = i;

      // Persist durable checkpoint after every step
      await db
        .insert(goalExecutionCheckpoints)
        .values({
          ownerId,
          goalId: goal.id,
          workItemId: nextWorkItem.id,
          agentRunId: runRow.id,
          lastCompletedStepIndex: lastCompletedStep,
          nextStepIndex: i + 1,
          collectedResults,
          status: i + 1 >= toolsToRun.length ? "completed" : "active",
          leaseOwner: ownerId,
          leaseExpiresAt: new Date(Date.now() + 25_000),
        })
        .onConflictDoUpdate({
          target: [goalExecutionCheckpoints.workItemId],
          set: {
            agentRunId: runRow.id,
            lastCompletedStepIndex: lastCompletedStep,
            nextStepIndex: i + 1,
            collectedResults,
            status: i + 1 >= toolsToRun.length ? "completed" : "active",
            updatedAt: new Date(),
          },
        });
    }

    // Build deterministic deliverable first; optionally enrich with Gemini within budget
    let deliverableContent = collectedResults
      .map(
        (r) =>
          `• [${String(r.toolId)}] ${String(r.summary)}\n  Data: ${JSON.stringify(r.data)}`
      )
      .join("\n\n");
    let generationMethod: "deterministic" | "ai_assisted" = "deterministic";
    let aiCallsUsed = 0;

    const config = getAIConfig(input.profile.aiDailyLimit);
    const quota = await getDailyAiUsage(
      ownerId,
      input.profile.timezone,
      config.dailyLimit
    );
    const maxAiForRun =
      input.trigger === "scheduled"
        ? Math.min(3, policy?.aiBudgetPerRun ?? 3)
        : Math.min(4, agentDef.perRunAiLimit);
    // Reserve at least 2 requests/day for interactive manual use when running scheduled
    const reserveRemaining = input.trigger === "scheduled" ? 2 : 0;

    if (
      maxAiForRun > 0 &&
      quota.remaining > reserveRemaining &&
      Boolean(process.env.GEMINI_API_KEY?.trim())
    ) {
      try {
        const spec = getAgentSpec(agentDef.agentId);
        const provider = getActiveAIProvider(config.model);
        const aiRes = await provider.generate({
          system: [
            buildJawirPersonalityPrompt("agent_summary"),
            `Agen: ${spec.name}.`,
            `Instruksi: ${spec.instructions}`,
            `Keterbatasan: ${spec.limitations.join(" ")}`,
            `Susun deliverable bertipe "${nextWorkItem.deliverableType}" dalam Bahasa Indonesia terstruktur berdasarkan fakta di bawah ini. Jangan mengarang fakta, URL, atau mengklaim pembuatan media/publikasi.`,
          ].join(" "),
          messages: [
            {
              role: "user",
              content: frameUntrustedData(
                "goal_work_item_context",
                JSON.stringify({
                  goalTitle: goal.title,
                  workItem: nextWorkItem.title,
                  collectedResults,
                }),
                2400
              ),
            },
          ],
          tools: {},
          maxSteps: 1,
          maxOutputTokens: 380,
        });

        aiCallsUsed = aiRes.attempts;
        if (aiRes.text.trim()) {
          deliverableContent = aiRes.text.trim();
          generationMethod = "ai_assisted";
        }

        await recordAiUsage({
          ownerId,
          provider: provider.id,
          model: provider.model,
          route: "goal_execution",
          agentId: agentDef.agentId,
          executionMode: input.trigger === "scheduled" ? "scheduled" : "manual",
          inputTokens: aiRes.inputTokens,
          outputTokens: aiRes.outputTokens,
          totalTokens: aiRes.totalTokens,
          requestCount: aiRes.attempts,
          status: "ok",
        });
      } catch {
        // Keep deterministic deliverable cleanly
      }
    }

    const [deliverable] = await db
      .insert(goalDeliverables)
      .values({
        ownerId,
        goalId: goal.id,
        milestoneId: nextWorkItem.milestoneId,
        workItemId: nextWorkItem.id,
        deliverableType: nextWorkItem.deliverableType,
        title: `${nextWorkItem.title} — ${goal.title}`,
        content: deliverableContent,
        sourceReferences: collectedResults.map((r) => ({
          source: String(r.toolId),
          label: String(r.summary),
          syncedAt: new Date().toISOString(),
        })),
        generationMethod,
        version: goal.planVersion,
        reviewStatus: "pending_review",
      })
      .returning();

    await db
      .update(goalWorkItems)
      .set({ status: "completed", updatedAt: new Date() })
      .where(eq(goalWorkItems.id, nextWorkItem.id));

    await db
      .update(agentRuns)
      .set({
        status: "completed",
        aiCallsUsed,
        stepsExecuted: toolsToRun.length,
        outcomeSummary: `Work item "${nextWorkItem.title}" selesai dan deliverable tersimpan.`,
        completedAt: new Date(),
        updatedAt: new Date(),
      })
      .where(eq(agentRuns.id, runRow.id));

    if (input.trigger === "scheduled" && policy) {
      await db
        .update(goalExecutionPolicies)
        .set({
          runsExecuted: policy.runsExecuted + 1,
          lastScheduledRunAt: new Date(),
          updatedAt: new Date(),
        })
        .where(eq(goalExecutionPolicies.id, policy.id));
    }

    // Re-evaluate milestone & goal progress deterministically
    const updatedWorkItems = await db
      .select()
      .from(goalWorkItems)
      .where(eq(goalWorkItems.goalId, goal.id));

    for (const ms of milestones) {
      const msItems = updatedWorkItems.filter((w) => w.milestoneId === ms.id);
      const allDone =
        msItems.length > 0 && msItems.every((w) => w.status === "completed");
      if (allDone && ms.status !== "completed") {
        await db
          .update(goalMilestones)
          .set({
            status: "completed",
            completionEvidence: `${msItems.length}/${msItems.length} work item terverifikasi selesai.`,
            updatedAt: new Date(),
          })
          .where(eq(goalMilestones.id, ms.id));

        await createNotification({
          ownerId,
          category: "recommendation",
          title: `Milestone Selesai: ${ms.title}`,
          message: `Milestone pada tujuan "${goal.title}" telah selesai dan siap ditinjau.`,
          priority: "medium",
          sourceType: "goal",
          sourceId: goal.id,
          relatedUrl: "/recommendations",
          deduplicationKey: `goal:milestone:${ms.id}`,
        });
      }
    }

    const [updatedMilestones, allDeliverables] = await Promise.all([
      db
        .select()
        .from(goalMilestones)
        .where(eq(goalMilestones.goalId, goal.id)),
      db
        .select({ id: goalDeliverables.id })
        .from(goalDeliverables)
        .where(eq(goalDeliverables.goalId, goal.id)),
    ]);

    const progress = computeGoalProgressAndVerification({
      milestones: updatedMilestones,
      workItems: updatedWorkItems,
      deliverablesCount: allDeliverables.length,
      successCriteriaCount: goal.successCriteria.length,
    });

    const nextGoalStatus = progress.successCriteriaMet ? "completed" : "active";
    await db
      .update(goals)
      .set({
        progressPercent: progress.progressPercent,
        status: nextGoalStatus,
        completedAt: progress.successCriteriaMet ? new Date() : null,
        lastEvaluatedAt: new Date(),
        updatedAt: new Date(),
      })
      .where(eq(goals.id, goal.id));

    if (progress.successCriteriaMet) {
      await createNotification({
        ownerId,
        category: "recommendation",
        title: `Tujuan Tercapai: ${goal.title}`,
        message: `Seluruh milestone dan kriteria keberhasilan untuk "${goal.title}" telah terpenuhi.`,
        priority: "high",
        sourceType: "goal",
        sourceId: goal.id,
        relatedUrl: "/recommendations",
        deduplicationKey: `goal:completed:${goal.id}`,
      });
    } else {
      await createNotification({
        ownerId,
        category: "recommendation",
        title: `Deliverable Siap Ditinjau`,
        message: `Hasil pekerjaan "${nextWorkItem.title}" untuk tujuan "${goal.title}" sudah tersedia.`,
        priority: "low",
        sourceType: "goal",
        sourceId: goal.id,
        relatedUrl: "/recommendations",
        deduplicationKey: `goal:deliverable:${deliverable.id}`,
      });
    }

    await db.insert(activityLogs).values({
      ownerId,
      title: `Eksekusi tujuan: ${nextWorkItem.title}`,
      detail: `Tujuan: ${goal.title} · Progres ${progress.progressPercent}% · ${aiCallsUsed} AI`,
      category: "automation",
      engine: "Goal Executor",
      status: "ok",
      aiCallsUsed,
    });

    return {
      ok: true,
      workItemTitle: nextWorkItem.title,
      deliverableId: deliverable.id,
      goalProgressPercent: progress.progressPercent,
      aiCallsUsed,
    };
  } finally {
    await releaseJobLock(lock);
  }
}

export async function getGoalsWorkspaceBundles(
  ownerId: string
): Promise<GoalFullBundle[]> {
  const goalRows = await db
    .select()
    .from(goals)
    .where(eq(goals.ownerId, ownerId))
    .orderBy(desc(goals.updatedAt));

  return Promise.all(
    goalRows.map(async (goal) => {
      const [milestones, workItems, policies, deliverables, checkpoints] =
        await Promise.all([
          db
            .select()
            .from(goalMilestones)
            .where(eq(goalMilestones.goalId, goal.id))
            .orderBy(goalMilestones.orderIndex),
          db
            .select()
            .from(goalWorkItems)
            .where(eq(goalWorkItems.goalId, goal.id))
            .orderBy(goalWorkItems.orderIndex),
          db
            .select()
            .from(goalExecutionPolicies)
            .where(eq(goalExecutionPolicies.goalId, goal.id))
            .limit(1),
          db
            .select()
            .from(goalDeliverables)
            .where(eq(goalDeliverables.goalId, goal.id))
            .orderBy(desc(goalDeliverables.createdAt)),
          db
            .select({ id: goalExecutionCheckpoints.id })
            .from(goalExecutionCheckpoints)
            .where(eq(goalExecutionCheckpoints.goalId, goal.id)),
        ]);

      return {
        goal,
        milestones,
        workItems,
        policy: policies[0] ?? null,
        deliverables,
        checkpointsCount: checkpoints.length,
      };
    })
  );
}

/**
 * Deterministic Goal Review summary (0 AI calls) for Daily Intelligence & scheduled review.
 */
export async function generateDeterministicGoalReview(
  ownerId: string
): Promise<{ activeCount: number; summary: string }> {
  const bundles = await getGoalsWorkspaceBundles(ownerId);
  const active = bundles.filter((b) => b.goal.status === "active");
  if (active.length === 0) {
    return { activeCount: 0, summary: "Tidak ada tujuan aktif saat ini." };
  }

  const lines = active.slice(0, 5).map((b) => {
    const doneMs = b.milestones.filter((m) => m.status === "completed").length;
    const pendingWi = b.workItems.filter((w) => w.status === "pending").length;
    return `• ${b.goal.title}: ${b.goal.progressPercent}% (${doneMs}/${b.milestones.length} milestone, ${pendingWi} pekerjaan tertunda, ${b.deliverables.length} deliverable)`;
  });

  return {
    activeCount: active.length,
    summary: lines.join("\n"),
  };
}
