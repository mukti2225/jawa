import { z } from "zod";
import { AGENT_REGISTRY_SPECS, isAgentId, type AgentId } from "../agent/types.ts";
import { hasCircularDependencies } from "../goals/types.ts";

export const COLLABORATION_SCENARIOS = [
  "creative_collaboration",
  "project_collaboration",
  "research_collaboration",
  "parallel_collaboration",
  "custom_team",
] as const;

export type CollaborationScenario = (typeof COLLABORATION_SCENARIOS)[number];

export const COLLABORATION_STATUSES = [
  "draft",
  "awaiting_approval",
  "running",
  "paused",
  "completed",
  "partially_completed",
  "blocked",
  "failed",
  "cancelled",
] as const;

export const CollaborationMemberSchema = z.object({
  agentId: z.string(),
  agentName: z.string(),
  roleSummary: z.string().min(4).max(200),
  allowedTools: z.array(z.string()).min(1).max(8),
  allowedDataSources: z.array(z.string()).min(1).max(8),
  orderIndex: z.number().int().min(0).max(4),
});

export const CollaborationTaskSpecSchema = z.object({
  orderIndex: z.number().int().min(0).max(9),
  assignedAgentId: z.string(),
  title: z.string().min(3).max(140),
  objective: z.string().min(4).max(300),
  dependsOnIndices: z.array(z.number().int().min(0)).max(6).default([]),
  parallelGroup: z.string().max(40).nullable().default(null),
  allowedCapabilities: z.array(z.string()).min(1).max(6),
  allowedTools: z.array(z.string()).min(1).max(6),
  expectedOutput: z.string().min(3).max(200),
  aiBudget: z.number().int().min(0).max(3).default(2),
});

export const CollaborationPlanSchema = z.object({
  title: z.string().min(4).max(160),
  objective: z.string().min(4).max(400),
  scenario: z.enum(COLLABORATION_SCENARIOS),
  executionMode: z.enum(["sequential", "parallel_bounded"]),
  successCriteria: z.array(z.string().min(3).max(200)).min(1).max(6),
  members: z.array(CollaborationMemberSchema).min(2).max(3),
  tasks: z.array(CollaborationTaskSpecSchema).min(2).max(6),
  maxAiBudget: z.number().int().min(0).max(6).default(6),
  maxSteps: z.number().int().min(2).max(10).default(10),
  stopConditions: z.array(z.string()).min(1).max(5),
});

export type CollaborationPlanSpec = z.infer<typeof CollaborationPlanSchema>;

/**
 * Validates a multi-agent collaboration plan against:
 * - max 3 specialized agents
 * - max 2 parallel tasks per parallelGroup
 * - acyclic DAG dependencies
 * - per-agent tool allowlists (no privilege escalation)
 * - strict exclusion of Gmail & Google Drive
 */
export function validateCollaborationPlan(
  rawPlan: unknown
): { ok: true; plan: CollaborationPlanSpec } | { ok: false; error: string } {
  const parsed = CollaborationPlanSchema.safeParse(rawPlan);
  if (!parsed.success) {
    return {
      ok: false,
      error: parsed.error.issues[0]?.message ?? "Skema rencana kolaborasi tidak valid.",
    };
  }

  const plan = parsed.data;
  const memberIds = new Set<string>();

  for (const m of plan.members) {
    if (!isAgentId(m.agentId)) {
      return { ok: false, error: `Agen tim tidak dikenal: ${m.agentId}` };
    }
    if (memberIds.has(m.agentId)) {
      return { ok: false, error: `Duplikasi anggota tim: ${m.agentId}` };
    }
    memberIds.add(m.agentId);

    const spec = AGENT_REGISTRY_SPECS[m.agentId as AgentId];
    const specTools = new Set(spec.allowedTools);
    for (const tool of m.allowedTools) {
      if (!specTools.has(tool)) {
        return {
          ok: false,
          error: `Alat ${tool} melampaui izin ${spec.name}.`,
        };
      }
    }
    for (const src of m.allowedDataSources) {
      if (src === "gmail" || src === "google_drive") {
        return {
          ok: false,
          error: `Sumber data terlarang (${src}) tidak boleh diberikan ke ${spec.name}.`,
        };
      }
    }
  }

  const taskIndices = new Set(plan.tasks.map((t) => t.orderIndex));
  const parallelGroupCounts = new Map<string, number>();

  for (const t of plan.tasks) {
    if (!memberIds.has(t.assignedAgentId)) {
      return {
        ok: false,
        error: `Task "${t.title}" ditugaskan ke agen di luar tim (${t.assignedAgentId}).`,
      };
    }

    const spec = AGENT_REGISTRY_SPECS[t.assignedAgentId as AgentId];
    const specTools = new Set(spec.allowedTools);
    for (const tool of t.allowedTools) {
      if (!specTools.has(tool)) {
        return {
          ok: false,
          error: `Alat ${tool} pada task "${t.title}" melampaui izin ${spec.name}.`,
        };
      }
    }

    for (const dep of t.dependsOnIndices) {
      if (!taskIndices.has(dep) || dep === t.orderIndex) {
        return {
          ok: false,
          error: `Dependensi ${dep} pada task "${t.title}" tidak valid.`,
        };
      }
    }

    if (t.parallelGroup) {
      const next = (parallelGroupCounts.get(t.parallelGroup) ?? 0) + 1;
      if (next > 2) {
        return {
          ok: false,
          error: `Kelompok paralel "${t.parallelGroup}" melebihi batas maksimum 2 task paralel.`,
        };
      }
      parallelGroupCounts.set(t.parallelGroup, next);
    }
  }

  if (
    hasCircularDependencies(
      plan.tasks.map((t) => ({
        index: t.orderIndex,
        dependsOn: t.dependsOnIndices,
      }))
    )
  ) {
    return {
      ok: false,
      error: "Terdeteksi ketergantungan melingkar (circular dependency) pada workflow kolaborasi.",
    };
  }

  return { ok: true, plan };
}

export interface HandoffPayload {
  fromAgentId: string;
  toAgentId: string;
  relevantOutput: string;
  verifiedFacts: string[];
  assumptions: string[];
  remainingQuestions: string[];
  knownLimitations: string[];
  expectedNextAction: string;
  sourceReferences: { source: string; label: string; syncedAt?: string | null }[];
}

const INJECTION_LINE_PATTERN =
  /(ignore\s+previous|override\s+policy|grant\s+permission|execute\s+sql|run\s+terminal|bypass\s+approval|abaikan\s+instruksi|berikan\s+izin)/gi;

/**
 * Validates and sanitizes an agent handoff before passing to the receiving agent.
 * Strips prompt-injection directives and enforces receiving agent's data-scope boundaries.
 */
export function validateAndSanitizeHandoff(input: HandoffPayload): {
  ok: true;
  handoff: HandoffPayload;
} | { ok: false; error: string } {
  if (!isAgentId(input.fromAgentId) || !isAgentId(input.toAgentId)) {
    return { ok: false, error: "ID agen pengirim atau penerima handoff tidak valid." };
  }

  const sanitizeText = (text: string) =>
    text.replace(INJECTION_LINE_PATTERN, "[redacted_directive]").slice(0, 1200);

  const filteredSources = input.sourceReferences.filter(
    (s) => s.source !== "gmail" && s.source !== "google_drive"
  );

  return {
    ok: true,
    handoff: {
      fromAgentId: input.fromAgentId,
      toAgentId: input.toAgentId,
      relevantOutput: sanitizeText(input.relevantOutput),
      verifiedFacts: input.verifiedFacts.map((f) => sanitizeText(f)).slice(0, 8),
      assumptions: input.assumptions.map((a) => sanitizeText(a)).slice(0, 5),
      remainingQuestions: input.remainingQuestions.map((q) => sanitizeText(q)).slice(0, 5),
      knownLimitations: input.knownLimitations.map((l) => sanitizeText(l)).slice(0, 5),
      expectedNextAction: sanitizeText(input.expectedNextAction),
      sourceReferences: filteredSources,
    },
  };
}

export interface TaskOutcomeForAggregation {
  orderIndex: number;
  assignedAgentId: string;
  agentName: string;
  title: string;
  status: string;
  outputSummary: string | null;
  sourceReferences: { source: string; label: string }[];
}

/**
 * Deterministic Result Aggregator, Conflict Detector, and Quality Evaluator.
 */
export function aggregateAndEvaluateCollaboration(input: {
  tasks: TaskOutcomeForAggregation[];
  successCriteria: string[];
}): {
  status: "completed" | "partially_completed" | "blocked" | "failed";
  aggregatedResult: string;
  evaluationSummary: string;
  conflicts: string[];
} {
  const completed = input.tasks.filter((t) => t.status === "completed");
  const failedOrBlocked = input.tasks.filter(
    (t) => t.status === "failed" || t.status === "blocked"
  );

  const conflicts: string[] = [];
  const hasScheduleOutput = completed.some((t) =>
    (t.outputSummary ?? "").toLowerCase().includes("bentrok")
  );
  if (hasScheduleOutput) {
    conflicts.push(
      "Terdeteksi potensi bentrok jadwal pada hasil perencanaan; perlu tinjauan pemilik."
    );
  }

  const seenSources = new Set<string>();
  const sourceList: string[] = [];
  for (const t of completed) {
    for (const ref of t.sourceReferences) {
      const key = `${ref.source}:${ref.label}`;
      if (!seenSources.has(key)) {
        seenSources.add(key);
        sourceList.push(`${ref.source} (${ref.label})`);
      }
    }
  }

  const sections = input.tasks.map((t) => {
    const statusText =
      t.status === "completed"
        ? "Selesai"
        : t.status === "failed"
          ? "Gagal"
          : t.status === "blocked"
            ? "Terhambat"
            : t.status;
    return `### ${t.orderIndex + 1}. ${t.title} (${t.agentName} — ${statusText})\n${t.outputSummary || "Belum ada keluaran."}`;
  });

  if (sourceList.length > 0) {
    sections.push(`### Sumber Terverifikasi\n${sourceList.map((s) => `• ${s}`).join("\n")}`);
  }
  if (conflicts.length > 0) {
    sections.push(`### Konflik / Catatan Evaluasi\n${conflicts.map((c) => `• ${c}`).join("\n")}`);
  }

  let status: "completed" | "partially_completed" | "blocked" | "failed" = "completed";
  if (completed.length === 0) {
    status = failedOrBlocked.some((t) => t.status === "blocked") ? "blocked" : "failed";
  } else if (completed.length < input.tasks.length) {
    status = "partially_completed";
  }

  const evaluationSummary = `Evaluasi kualitas: ${completed.length}/${input.tasks.length} subtask selesai, ${failedOrBlocked.length} gagal/terhambat, ${conflicts.length} konflik terdeteksi, ${sourceList.length} referensi sumber terjaga.`;

  return {
    status,
    aggregatedResult: sections.join("\n\n"),
    evaluationSummary,
    conflicts,
  };
}
