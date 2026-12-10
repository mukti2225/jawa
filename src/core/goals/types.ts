import { z } from "zod";
import { AGENT_REGISTRY_SPECS, isAgentId, type AgentId } from "../agent/types.ts";

export const GOAL_STATUSES = [
  "draft",
  "active",
  "paused",
  "blocked",
  "awaiting_approval",
  "completed",
  "cancelled",
  "archived",
] as const;

export type GoalStatus = (typeof GOAL_STATUSES)[number];

export const GOAL_EXECUTION_POLICY_MODES = [
  "manual",
  "semi_automatic",
  "scheduled_proactive",
] as const;

export type GoalExecutionPolicyMode =
  (typeof GOAL_EXECUTION_POLICY_MODES)[number];

export const DELIVERABLE_TYPES = [
  "research_summary",
  "content_ideas",
  "copywriting_draft",
  "creative_brief",
  "storyboard",
  "development_plan",
  "project_analysis",
  "personal_schedule_proposal",
  "activity_report",
  "learning_plan",
] as const;

export type DeliverableType = (typeof DELIVERABLE_TYPES)[number];

export const GoalMilestoneInputSchema = z.object({
  orderIndex: z.number().int().min(0).max(5),
  title: z.string().min(3).max(140),
  description: z.string().max(400).default(""),
  successIndicator: z.string().min(3).max(200),
  dependsOnIndices: z.array(z.number().int().min(0)).max(5).default([]),
  priority: z.enum(["high", "medium", "low"]).default("medium"),
  weight: z.number().int().min(1).max(5).default(1),
});

export const GoalWorkItemInputSchema = z.object({
  orderIndex: z.number().int().min(0).max(7),
  milestoneIndex: z.number().int().min(0).max(5),
  title: z.string().min(3).max(140),
  objective: z.string().min(4).max(300),
  agentId: z.string(),
  requiredCapabilities: z.array(z.string()).min(1).max(6),
  allowedTools: z.array(z.string()).min(1).max(6),
  expectedOutput: z.string().min(3).max(200),
  deliverableType: z.enum(DELIVERABLE_TYPES),
  dependsOnIndices: z.array(z.number().int().min(0)).max(6).default([]),
  requiresApproval: z.boolean().default(false),
  maxSteps: z.number().int().min(1).max(5).default(5),
  estimatedAiBudget: z.number().int().min(0).max(4).default(1),
  stopConditions: z.array(z.string()).min(1).max(4),
});

export const GoalDecompositionSchema = z.object({
  primaryAgentId: z.string(),
  milestones: z.array(GoalMilestoneInputSchema).min(1).max(4),
  workItems: z.array(GoalWorkItemInputSchema).min(1).max(6),
});

export type GoalDecompositionPlan = z.infer<typeof GoalDecompositionSchema>;

/**
 * Detects circular dependencies in an index-referenced DAG using Kahn's/DFS cycle check.
 */
export function hasCircularDependencies(
  nodes: { index: number; dependsOn: number[] }[]
): boolean {
  const adj = new Map<number, number[]>();
  for (const n of nodes) {
    adj.set(n.index, n.dependsOn);
  }

  const state = new Map<number, 0 | 1 | 2>(); // 0 = unvisited, 1 = visiting, 2 = visited

  function dfs(idx: number): boolean {
    const cur = state.get(idx) ?? 0;
    if (cur === 1) return true; // cycle
    if (cur === 2) return false;
    state.set(idx, 1);
    for (const dep of adj.get(idx) ?? []) {
      if (dfs(dep)) return true;
    }
    state.set(idx, 2);
    return false;
  }

  for (const n of nodes) {
    if (dfs(n.index)) return true;
  }
  return false;
}

/**
 * Validates a decomposed goal plan: schema, single-agent consistency,
 * tool allowlist compliance, and acyclic dependencies.
 * Plans are proposals only — never authorization.
 */
export function validateGoalDecomposition(
  rawPlan: unknown
): { ok: true; plan: GoalDecompositionPlan } | { ok: false; error: string } {
  const parsed = GoalDecompositionSchema.safeParse(rawPlan);
  if (!parsed.success) {
    return {
      ok: false,
      error: parsed.error.issues[0]?.message ?? "Struktur rencana tujuan tidak valid.",
    };
  }

  const plan = parsed.data;
  if (!isAgentId(plan.primaryAgentId)) {
    return { ok: false, error: `Agen utama tidak dikenal: ${plan.primaryAgentId}` };
  }
  const agentSpec = AGENT_REGISTRY_SPECS[plan.primaryAgentId as AgentId];
  const allowedToolSet = new Set(agentSpec.allowedTools);

  const milestoneIndices = new Set(plan.milestones.map((m) => m.orderIndex));
  for (const m of plan.milestones) {
    for (const dep of m.dependsOnIndices) {
      if (!milestoneIndices.has(dep) || dep === m.orderIndex) {
        return {
          ok: false,
          error: `Dependensi milestone ${dep} pada milestone ${m.orderIndex} tidak valid.`,
        };
      }
    }
  }

  if (
    hasCircularDependencies(
      plan.milestones.map((m) => ({
        index: m.orderIndex,
        dependsOn: m.dependsOnIndices,
      }))
    )
  ) {
    return { ok: false, error: "Terdeteksi ketergantungan melingkar (circular dependency) pada milestone." };
  }

  const workItemIndices = new Set(plan.workItems.map((w) => w.orderIndex));
  for (const w of plan.workItems) {
    if (!milestoneIndices.has(w.milestoneIndex)) {
      return {
        ok: false,
        error: `Work item "${w.title}" merujuk milestone yang tidak ada.`,
      };
    }
    if (w.agentId !== plan.primaryAgentId) {
      return {
        ok: false,
        error: `Semua work item pada fase ini harus memakai agen utama (${plan.primaryAgentId}); kolaborasi multi-agen belum diaktifkan.`,
      };
    }
    for (const tool of w.allowedTools) {
      if (!allowedToolSet.has(tool)) {
        return {
          ok: false,
          error: `Alat ${tool} tidak diizinkan untuk ${agentSpec.name}.`,
        };
      }
    }
    for (const dep of w.dependsOnIndices) {
      if (!workItemIndices.has(dep) || dep === w.orderIndex) {
        return {
          ok: false,
          error: `Dependensi work item ${dep} pada "${w.title}" tidak valid.`,
        };
      }
    }
  }

  if (
    hasCircularDependencies(
      plan.workItems.map((w) => ({
        index: w.orderIndex,
        dependsOn: w.dependsOnIndices,
      }))
    )
  ) {
    return { ok: false, error: "Terdeteksi ketergantungan melingkar (circular dependency) pada work item." };
  }

  return { ok: true, plan };
}

export interface PolicyEligibilityInput {
  goalStatus: string;
  planApproved: boolean;
  mode: string;
  scheduledEnabled: boolean;
  expiresAt: Date | null;
  revokedAt: Date | null;
  frequencyMinutes: number;
  lastScheduledRunAt: Date | null;
  runsExecuted: number;
  maxRunCount: number;
  now: Date;
}

export function evaluateScheduledPolicyEligibility(
  input: PolicyEligibilityInput
): { eligible: boolean; reason: string } {
  if (input.goalStatus !== "active") {
    return { eligible: false, reason: `Status tujuan adalah ${input.goalStatus}.` };
  }
  if (!input.planApproved) {
    return { eligible: false, reason: "Rencana tujuan belum disetujui pemilik." };
  }
  if (input.mode !== "scheduled_proactive" || !input.scheduledEnabled) {
    return { eligible: false, reason: "Eksekusi terjadwal tidak diaktifkan." };
  }
  if (input.revokedAt) {
    return { eligible: false, reason: "Otorisasi terjadwal telah dicabut pemilik." };
  }
  if (input.expiresAt && input.expiresAt <= input.now) {
    return { eligible: false, reason: "Otorisasi terjadwal telah kedaluwarsa." };
  }
  if (input.runsExecuted >= input.maxRunCount) {
    return { eligible: false, reason: "Batas maksimum eksekusi tujuan tercapai." };
  }
  if (input.lastScheduledRunAt) {
    const nextAllowedMs =
      input.lastScheduledRunAt.getTime() + input.frequencyMinutes * 60_000;
    if (input.now.getTime() < nextAllowedMs) {
      return { eligible: false, reason: "Belum memasuki jendela frekuensi jadwal berikutnya." };
    }
  }
  return { eligible: true, reason: "Memenuhi seluruh syarat otorisasi terjadwal." };
}

export interface ProgressSnapshot {
  progressPercent: number;
  workCompletionPercent: number;
  completedMilestones: number;
  totalMilestones: number;
  completedWorkItems: number;
  totalWorkItems: number;
  deliverableCount: number;
  successCriteriaMet: boolean;
  blockedWorkItems: number;
}

/**
 * Deterministic goal progress & success criteria verification.
 * A goal is NEVER marked completed solely because agent steps ran;
 * milestones, deliverables, and success criteria must be verified.
 */
export function computeGoalProgressAndVerification(input: {
  milestones: { status: string; weight: number }[];
  workItems: { status: string }[];
  deliverablesCount: number;
  successCriteriaCount: number;
}): ProgressSnapshot {
  const totalMilestones = input.milestones.length;
  const completedMilestones = input.milestones.filter(
    (m) => m.status === "completed"
  ).length;

  const totalWorkItems = input.workItems.length;
  const completedWorkItems = input.workItems.filter(
    (w) => w.status === "completed"
  ).length;
  const blockedWorkItems = input.workItems.filter(
    (w) => w.status === "blocked" || w.status === "failed"
  ).length;

  const totalWeight = input.milestones.reduce((acc, m) => acc + Math.max(1, m.weight), 0);
  const doneWeight = input.milestones
    .filter((m) => m.status === "completed")
    .reduce((acc, m) => acc + Math.max(1, m.weight), 0);

  const milestonePercent =
    totalWeight > 0 ? Math.round((doneWeight / totalWeight) * 100) : 0;
  const workCompletionPercent =
    totalWorkItems > 0
      ? Math.round((completedWorkItems / totalWorkItems) * 100)
      : 0;

  const progressPercent =
    totalMilestones > 0 ? milestonePercent : workCompletionPercent;

  const successCriteriaMet =
    totalMilestones > 0 &&
    completedMilestones === totalMilestones &&
    totalWorkItems > 0 &&
    completedWorkItems === totalWorkItems &&
    blockedWorkItems === 0 &&
    (input.successCriteriaCount === 0 || input.deliverablesCount > 0);

  return {
    progressPercent,
    workCompletionPercent,
    completedMilestones,
    totalMilestones,
    completedWorkItems,
    totalWorkItems,
    deliverableCount: input.deliverablesCount,
    successCriteriaMet,
    blockedWorkItems,
  };
}
