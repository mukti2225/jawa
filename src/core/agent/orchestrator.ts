import { and, desc, eq, gte, sql } from "drizzle-orm";
import { db } from "@/db";
import {
  activityLogs,
  agentApprovals,
  agentExecutionEvents,
  agentPlans,
  agentRuns,
  agentSteps,
  tasks,
  type AgentApprovalRow,
  type AgentDefinitionRow,
  type AgentPlanRow,
  type AgentRunRow,
  type AgentStepRow,
  type ProfileRow,
} from "@/db/schema";
import {
  computeActionApprovalDigest,
  frameUntrustedData,
  verifyApprovalBinding,
} from "@/core/ai/agent-safety";
import { getActiveAIProvider } from "@/core/ai/gemini-provider";
import { buildJawirPersonalityPrompt } from "@/core/ai/personality";
import { getAIConfig } from "@/core/ai/provider";
import { getDailyAiUsage, recordAiUsage } from "@/core/ai/usage";
import { getLocalTimeParts } from "@/core/intelligence/types";
import { acquireJobLock, releaseJobLock } from "@/core/jobs/locks";
import { isValidUuid, normalizeRequiredText } from "@/lib/workspace/validation";
import { evaluateAgentRunSteps } from "./evaluator.ts";
import { classifyAgentObjective } from "./intent.ts";
import { buildDeterministicPlan, validateAgentPlan } from "./planner.ts";
import {
  ensureAllAgentDefinitions,
  ensureDefaultAgentDefinition,
  executeAuthorizedAgentTool,
} from "./registry.ts";
import { selectAgentForObjective } from "./router.ts";
import { computePlanHash, getAgentSpec } from "./types.ts";

async function recordRunEvent(
  ownerId: string,
  runId: string,
  eventType: string,
  summary: string
) {
  await db.insert(agentExecutionEvents).values({
    ownerId,
    runId,
    eventType,
    summary: summary.slice(0, 300),
  });
}

async function getAgentRunsToday(
  ownerId: string,
  timeZone: string
): Promise<number> {
  const localDate = getLocalTimeParts(new Date(), timeZone).dateKey;
  const startOfDay =
    timeZone === "Asia/Jakarta"
      ? new Date(`${localDate}T00:00:00+07:00`)
      : new Date(`${localDate}T00:00:00Z`);

  const [row] = await db
    .select({ count: sql<number>`count(*)::int` })
    .from(agentRuns)
    .where(
      and(eq(agentRuns.ownerId, ownerId), gte(agentRuns.createdAt, startOfDay))
    );

  return row?.count ?? 0;
}

export async function startAgentRun(input: {
  profile: ProfileRow;
  objective: string;
  manualAgentId?: string | null;
  idempotencyKey?: string;
}): Promise<
  | { ok: true; run: AgentRunRow }
  | { ok: false; error: string }
> {
  const ownerId = input.profile.id;
  const objective = input.objective.trim();
  const allDefs = await ensureAllAgentDefinitions(ownerId);
  const classification = classifyAgentObjective(objective);

  const routing = selectAgentForObjective({
    objective,
    classification,
    definitions: allDefs,
    manualAgentId: input.manualAgentId,
  });

  if (!routing.ok) {
    return { ok: false, error: routing.error };
  }

  const def =
    allDefs.find((d) => d.agentId === routing.agentId) ??
    (await ensureDefaultAgentDefinition(ownerId));
  const spec = getAgentSpec(routing.agentId);

  if (!def.enabled || def.emergencyPaused) {
    return {
      ok: false,
      error: def.emergencyPaused
        ? `${spec.name} sedang dijeda darurat di Pengaturan.`
        : `${spec.name} nonaktif. Aktifkan di Pengaturan -> Orkestrator Agen terlebih dahulu.`,
    };
  }

  // Global daily agent run limit is shared across all agents
  const globalDailyRunLimit = Math.min(def.dailyRunLimit, 3);
  const runsToday = await getAgentRunsToday(ownerId, input.profile.timezone);
  if (runsToday >= globalDailyRunLimit) {
    return {
      ok: false,
      error: `Batas eksekusi agen harian tercapai (${runsToday}/${globalDailyRunLimit}).`,
    };
  }

  const idempotencyKey =
    input.idempotencyKey ?? `agent:${Date.now()}:${objective.slice(0, 24)}`;

  const [existing] = await db
    .select()
    .from(agentRuns)
    .where(
      and(
        eq(agentRuns.ownerId, ownerId),
        eq(agentRuns.idempotencyKey, idempotencyKey)
      )
    )
    .limit(1);
  if (existing) {
    return { ok: true, run: existing };
  }

  const lockKey = `agent_run:${ownerId}`;
  const lock = await acquireJobLock(lockKey, ownerId, 25_000, new Date());
  if (!lock) {
    return {
      ok: false,
      error: "Eksekusi agen lain sedang berjalan. Mohon tunggu sebentar.",
    };
  }

  try {
    const rawPlan = buildDeterministicPlan({
      objective,
      classification,
      agentId: routing.agentId,
      allowedTools: def.allowedTools,
    });
    const planCheck = validateAgentPlan({
      plan: rawPlan,
      allowedTools: def.allowedTools,
      maxSteps: def.maxSteps,
    });

    if (!planCheck.ok) {
      return { ok: false, error: planCheck.error };
    }

    const plan = planCheck.plan;
    const planHash = computePlanHash(plan);
    const now = new Date();

    const [run] = await db
      .insert(agentRuns)
      .values({
        ownerId,
        agentId: def.agentId,
        agentVersion: def.version,
        objective,
        selectionMode: routing.selectionMode,
        selectionReason: routing.selectionReason,
        intentType: classification.intentType,
        status: "running",
        idempotencyKey,
        startedAt: now,
      })
      .returning();

    await db.insert(agentPlans).values({
      ownerId,
      runId: run.id,
      successCriteria: plan.successCriteria,
      requiredContext: plan.requiredContext,
      steps: plan.steps,
      stopConditions: plan.stopConditions,
      planHash,
    });

    await db.insert(agentSteps).values(
      plan.steps.map((s) => ({
        ownerId,
        runId: run.id,
        stepIndex: s.index,
        title: s.title,
        toolId: s.toolId,
        status: "pending",
      }))
    );

    await recordRunEvent(
      ownerId,
      run.id,
      "plan_validated",
      `Validated ${plan.steps.length}-step plan for ${classification.scenario}.`
    );

    let stepsExecuted = 0;
    let aiCallsUsed = 0;
    const collectedResults: Record<string, unknown>[] = [];

    for (const step of plan.steps) {
      // Check for external cancellation before each step
      const [freshRun] = await db
        .select({ status: agentRuns.status })
        .from(agentRuns)
        .where(eq(agentRuns.id, run.id))
        .limit(1);

      if (freshRun?.status === "cancelled") {
        await recordRunEvent(ownerId, run.id, "cancelled", "Run cancelled by owner.");
        const [cancelledRow] = await db
          .select()
          .from(agentRuns)
          .where(eq(agentRuns.id, run.id))
          .limit(1);
        return { ok: true, run: cancelledRow };
      }

      // If step requires owner approval, create parameter-bound approval and pause durably
      if (step.requiresApproval) {
        const paramsHash = computeActionApprovalDigest(step.params);
        const expiresAt = new Date(Date.now() + 24 * 3600_000);
        await db.insert(agentApprovals).values({
          ownerId,
          runId: run.id,
          stepIndex: step.index,
          actionType: step.toolId,
          targetResource: "tasks",
          previewSummary: `${step.title}: ${JSON.stringify(step.params)}`,
          reason: `Diminta oleh tujuan: "${objective}"`,
          expectedSideEffects: "Membuat atau memperbarui data tugas di Neon setelah disetujui.",
          params: step.params,
          paramsHash,
          planHash,
          status: "pending",
          expiresAt,
          idempotencyKey: `approval:${run.id}:${step.index}`,
        });

        await db
          .update(agentSteps)
          .set({ status: "awaiting_approval", updatedAt: new Date() })
          .where(
            and(
              eq(agentSteps.runId, run.id),
              eq(agentSteps.stepIndex, step.index)
            )
          );

        const [pausedRun] = await db
          .update(agentRuns)
          .set({
            status: "awaiting_approval",
            stepsExecuted,
            currentStepIndex: step.index,
            outcomeSummary: "Dijeda menunggu persetujuan eksplisit pemilik untuk perubahan yang diusulkan.",
            updatedAt: new Date(),
          })
          .where(eq(agentRuns.id, run.id))
          .returning();

        await recordRunEvent(
          ownerId,
          run.id,
          "awaiting_approval",
          `Paused at step ${step.index + 1} (${step.toolId}) for owner approval.`
        );

        return { ok: true, run: pausedRun };
      }

      const stepStart = Date.now();
      let succeeded = false;
      let attempts = 0;
      let lastErr = "";

      while (!succeeded && attempts <= def.maxRetries) {
        attempts++;
        try {
          const toolRes = await executeAuthorizedAgentTool({
            ownerId,
            toolId: step.toolId,
            params: step.params,
            allowedTools: def.allowedTools,
          });
          succeeded = true;
          stepsExecuted++;
          collectedResults.push({
            toolId: step.toolId,
            summary: toolRes.summary,
            data: toolRes.sanitizedData,
          });

          await db
            .update(agentSteps)
            .set({
              status: "completed",
              summary: toolRes.summary,
              sanitizedResultRef: toolRes.sanitizedData,
              attemptCount: attempts,
              durationMs: Date.now() - stepStart,
              updatedAt: new Date(),
            })
            .where(
              and(
                eq(agentSteps.runId, run.id),
                eq(agentSteps.stepIndex, step.index)
              )
            );
        } catch (err) {
          lastErr = err instanceof Error ? err.message : "Tool execution failed.";
        }
      }

      if (!succeeded) {
        await db
          .update(agentSteps)
          .set({
            status: "failed",
            errorMessage: lastErr,
            attemptCount: attempts,
            durationMs: Date.now() - stepStart,
            updatedAt: new Date(),
          })
          .where(
            and(
              eq(agentSteps.runId, run.id),
              eq(agentSteps.stepIndex, step.index)
            )
          );
      }
    }

    const stepRows = await db
      .select()
      .from(agentSteps)
      .where(eq(agentSteps.runId, run.id));

    const evalRes = evaluateAgentRunSteps(
      stepRows.map((s) => ({
        stepIndex: s.stepIndex,
        title: s.title,
        toolId: s.toolId,
        status: s.status,
        summary: s.summary,
      }))
    );

    let outcomeSummary = `${evalRes.completedSteps}/${evalRes.totalSteps} langkah selesai. ${evalRes.evidenceRefs.join(" | ")}`;

    // Optional bounded Gemini synthesis (max 1 call, respecting per-run & global daily limits)
    const config = getAIConfig(input.profile.aiDailyLimit);
    const quota = await getDailyAiUsage(
      ownerId,
      input.profile.timezone,
      config.dailyLimit
    );

    if (
      evalRes.completedSteps > 0 &&
      aiCallsUsed < def.perRunAiLimit &&
      quota.remaining > 0 &&
      Boolean(process.env.GEMINI_API_KEY?.trim())
    ) {
      try {
        const provider = getActiveAIProvider(config.model);
        const aiRes = await provider.generate({
          system: [
            buildJawirPersonalityPrompt("agent_summary"),
            `Peran agen aktif: ${spec.name} (${spec.agentId}).`,
            `Instruksi agen: ${spec.instructions}`,
            `Keterbatasan wajib: ${spec.limitations.join(" ")}`,
            "Rangkum hasil eksekusi yang terverifikasi secara ringkas untuk pemilik dalam Bahasa Indonesia (3-5 poin atau format terstruktur sesuai peran agen).",
            "Gunakan HANYA fakta yang tersedia. Jangan mengarang data, URL, statistik, atau mengklaim aksi yang tidak dijalankan.",
          ].join(" "),
          messages: [
            {
              role: "user",
              content: frameUntrustedData(
                "agent_execution_results",
                JSON.stringify({ objective, results: collectedResults }),
                2200
              ),
            },
          ],
          tools: {},
          maxSteps: 1,
          maxOutputTokens: 320,
        });

        aiCallsUsed += aiRes.attempts;
        if (aiRes.text.trim()) {
          outcomeSummary = aiRes.text.trim();
        }
        await recordAiUsage({
          ownerId,
          provider: provider.id,
          model: provider.model,
          route: "agent_orchestrator",
          agentId: def.agentId,
          executionMode: "manual",
          inputTokens: aiRes.inputTokens,
          outputTokens: aiRes.outputTokens,
          totalTokens: aiRes.totalTokens,
          requestCount: aiRes.attempts,
          status: "ok",
        });
      } catch {
        // Keep deterministic outcomeSummary cleanly
      }
    }

    const finalStatus = evalRes.satisfied
      ? "completed"
      : evalRes.completedSteps > 0
        ? "partially_completed"
        : "failed";

    const [completedRun] = await db
      .update(agentRuns)
      .set({
        status: finalStatus,
        aiCallsUsed,
        stepsExecuted,
        evaluationResult: evalRes,
        outcomeSummary,
        completedAt: new Date(),
        updatedAt: new Date(),
      })
      .where(eq(agentRuns.id, run.id))
      .returning();

    await recordRunEvent(
      ownerId,
      run.id,
      finalStatus,
      `Run finished with status ${finalStatus} (${aiCallsUsed} AI call).`
    );

    await db.insert(activityLogs).values({
      ownerId,
      title: `Eksekusi agen (${finalStatus}): ${objective.slice(0, 60)}`,
      detail: `${evalRes.completedSteps}/${evalRes.totalSteps} langkah · ${aiCallsUsed} panggilan AI`,
      category: "automation",
      engine: "Agent Orchestrator",
      status: finalStatus === "completed" ? "ok" : "warning",
      aiCallsUsed,
    });

    return { ok: true, run: completedRun };
  } finally {
    await releaseJobLock(lock);
  }
}

export async function resolveAgentApproval(input: {
  ownerId: string;
  approvalId: string;
  decision: "approved" | "rejected";
  expectedParamsHash: string;
}): Promise<
  | { ok: true; summary: string }
  | { ok: false; error: string }
> {
  if (!isValidUuid(input.approvalId)) {
    return { ok: false, error: "Invalid approval ID." };
  }

  const [approval] = await db
    .select()
    .from(agentApprovals)
    .where(
      and(
        eq(agentApprovals.id, input.approvalId),
        eq(agentApprovals.ownerId, input.ownerId)
      )
    )
    .limit(1);

  if (!approval) {
    return { ok: false, error: "Approval record not found." };
  }

  const now = new Date();
  const binding = verifyApprovalBinding({
    expectedParams: approval.params,
    providedDigest: input.expectedParamsHash,
    status: approval.status,
    expiresAt: approval.expiresAt,
    now,
  });

  if (!binding.ok) {
    return { ok: false, error: binding.reason };
  }

  if (input.decision === "rejected") {
    await db
      .update(agentApprovals)
      .set({ status: "rejected", resolvedAt: now, updatedAt: now })
      .where(eq(agentApprovals.id, approval.id));

    await db
      .update(agentSteps)
      .set({ status: "cancelled", summary: "Rejected by owner.", updatedAt: now })
      .where(
        and(
          eq(agentSteps.runId, approval.runId),
          eq(agentSteps.stepIndex, approval.stepIndex)
        )
      );

    await db
      .update(agentRuns)
      .set({
        status: "partially_completed",
        outcomeSummary: "Proposed mutation rejected by owner.",
        completedAt: now,
        updatedAt: now,
      })
      .where(eq(agentRuns.id, approval.runId));

    return { ok: true, summary: "Approval rejected; no mutation executed." };
  }

  // Execute approved internal mutation
  let resultSummary = "";
  if (approval.actionType === "propose_create_task") {
    const title = normalizeRequiredText(
      typeof approval.params.title === "string" ? approval.params.title : "",
      "Task title",
      140
    );
    const [created] = await db
      .insert(tasks)
      .values({
        ownerId: input.ownerId,
        title,
        isPriority: Boolean(approval.params.isPriority),
        completed: false,
      })
      .returning({ id: tasks.id, title: tasks.title });
    resultSummary = `Created task "${created.title}".`;
  } else if (approval.actionType === "propose_update_task_priority") {
    const taskId =
      typeof approval.params.taskId === "string" ? approval.params.taskId : "";
    if (!isValidUuid(taskId)) {
      return { ok: false, error: "Invalid taskId in approval params." };
    }
    const [updated] = await db
      .update(tasks)
      .set({ isPriority: true, updatedAt: now })
      .where(and(eq(tasks.id, taskId), eq(tasks.ownerId, input.ownerId)))
      .returning({ title: tasks.title });
    if (!updated) return { ok: false, error: "Target task not found." };
    resultSummary = `Marked task "${updated.title}" as priority.`;
  } else {
    return { ok: false, error: "Unsupported approval action type." };
  }

  await db
    .update(agentApprovals)
    .set({
      status: "executed",
      resolvedAt: now,
      executionResult: resultSummary,
      updatedAt: now,
    })
    .where(eq(agentApprovals.id, approval.id));

  await db
    .update(agentSteps)
    .set({ status: "completed", summary: resultSummary, updatedAt: now })
    .where(
      and(
        eq(agentSteps.runId, approval.runId),
        eq(agentSteps.stepIndex, approval.stepIndex)
      )
    );

  const stepRows = await db
    .select()
    .from(agentSteps)
    .where(eq(agentSteps.runId, approval.runId));

  const evalRes = evaluateAgentRunSteps(
    stepRows.map((s) => ({
      stepIndex: s.stepIndex,
      title: s.title,
      toolId: s.toolId,
      status: s.status,
      summary: s.summary,
    }))
  );

  await db
    .update(agentRuns)
    .set({
      status: "completed",
      stepsExecuted: evalRes.completedSteps,
      evaluationResult: evalRes,
      outcomeSummary: `Approved & executed: ${resultSummary}`,
      completedAt: now,
      updatedAt: now,
    })
    .where(eq(agentRuns.id, approval.runId));

  await recordRunEvent(
    input.ownerId,
    approval.runId,
    "approval_executed",
    resultSummary
  );

  await db.insert(activityLogs).values({
    ownerId: input.ownerId,
    title: `Agent approved action executed`,
    detail: resultSummary,
    category: "create",
    engine: "Agent Orchestrator",
    status: "ok",
    aiCallsUsed: 0,
  });

  return { ok: true, summary: resultSummary };
}

export async function cancelAgentRun(input: {
  ownerId: string;
  runId: string;
}): Promise<{ ok: true } | { ok: false; error: string }> {
  if (!isValidUuid(input.runId)) {
    return { ok: false, error: "Invalid run ID." };
  }
  const now = new Date();
  await db
    .update(agentRuns)
    .set({ status: "cancelled", completedAt: now, updatedAt: now })
    .where(
      and(eq(agentRuns.id, input.runId), eq(agentRuns.ownerId, input.ownerId))
    );
  await db
    .update(agentApprovals)
    .set({ status: "cancelled", resolvedAt: now, updatedAt: now })
    .where(
      and(
        eq(agentApprovals.runId, input.runId),
        eq(agentApprovals.ownerId, input.ownerId),
        eq(agentApprovals.status, "pending")
      )
    );
  await recordRunEvent(
    input.ownerId,
    input.runId,
    "cancelled",
    "Run cancelled by owner."
  );
  return { ok: true };
}

export async function getAgentWorkspaceData(ownerId: string): Promise<{
  definition: AgentDefinitionRow;
  definitions: AgentDefinitionRow[];
  runs: (AgentRunRow & {
    plan: AgentPlanRow | null;
    steps: AgentStepRow[];
    approvals: AgentApprovalRow[];
  })[];
}> {
  const definitions = await ensureAllAgentDefinitions(ownerId);
  const definition =
    definitions.find((d) => d.agentId === "jawir_general") ?? definitions[0];
  const runs = await db
    .select()
    .from(agentRuns)
    .where(eq(agentRuns.ownerId, ownerId))
    .orderBy(desc(agentRuns.createdAt))
    .limit(8);

  const enriched = await Promise.all(
    runs.map(async (run) => {
      const [plans, steps, approvals] = await Promise.all([
        db
          .select()
          .from(agentPlans)
          .where(eq(agentPlans.runId, run.id))
          .limit(1),
        db
          .select()
          .from(agentSteps)
          .where(eq(agentSteps.runId, run.id))
          .orderBy(agentSteps.stepIndex),
        db
          .select()
          .from(agentApprovals)
          .where(eq(agentApprovals.runId, run.id)),
      ]);
      return {
        ...run,
        plan: plans[0] ?? null,
        steps,
        approvals,
      };
    })
  );

  return { definition, definitions, runs: enriched };
}
