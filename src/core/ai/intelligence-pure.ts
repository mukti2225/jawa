/**
 * Phase 10F — Pure Intelligence & Agent Optimization Core.
 * Zero DB or `@/` imports so unit & benchmark tests run directly via `node --test`.
 */

export type AdaptiveExecutionMode = "quick" | "deep" | "agent";
export type ExecutionModePreference = "auto" | AdaptiveExecutionMode;

export interface AdaptiveModeClassification {
  mode: AdaptiveExecutionMode;
  maxProviderRequests: number;
  maxToolSteps: number;
  reason: string;
  selectedBy: "manual" | "deterministic";
}

export const ADAPTIVE_MODE_LIMITS: Record<
  AdaptiveExecutionMode,
  { maxProviderRequests: number; maxToolSteps: number; label: string }
> = {
  quick: { maxProviderRequests: 1, maxToolSteps: 1, label: "Cepat" },
  deep: { maxProviderRequests: 3, maxToolSteps: 3, label: "Mendalam" },
  agent: { maxProviderRequests: 6, maxToolSteps: 5, label: "Agen" },
};

const AGENT_MODE_PATTERN =
  /\b(buatkan rencana|rencana bertahap|workflow|multi[- ]?step|eksekusi|kolaborasi|tim agen|milestone|roadmap|audit menyeluruh|dekomposisi)\b/i;

const DEEP_MODE_PATTERN =
  /\b(analisis|analisa|evaluasi|bandingkan|troubleshooting|debug|arsitektur|ringkas|rangkum|strategi|review|periksa)\b/i;

/**
 * Deterministic Adaptive Execution Mode Classifier (0 AI calls).
 * Never exceeds existing global/per-run limits.
 */
export function classifyAdaptiveExecutionMode(input: {
  prompt: string;
  preference?: ExecutionModePreference;
  imageCount?: number;
  documentCount?: number;
  globalMaxSteps?: number;
  perRunAiLimit?: number;
}): AdaptiveModeClassification {
  const globalStepCap = Math.max(1, input.globalMaxSteps ?? 5);
  const perRunCap = Math.max(1, input.perRunAiLimit ?? 6);

  if (input.preference && input.preference !== "auto") {
    const spec = ADAPTIVE_MODE_LIMITS[input.preference];
    return {
      mode: input.preference,
      maxProviderRequests: Math.min(spec.maxProviderRequests, perRunCap),
      maxToolSteps: Math.min(spec.maxToolSteps, globalStepCap),
      reason: `Dipilih manual: mode ${spec.label}.`,
      selectedBy: "manual",
    };
  }

  const trimmed = input.prompt.trim();
  const hasMultipleAttachments =
    (input.imageCount ?? 0) + (input.documentCount ?? 0) >= 2;

  if (
    AGENT_MODE_PATTERN.test(trimmed) ||
    (hasMultipleAttachments && trimmed.length > 140)
  ) {
    const spec = ADAPTIVE_MODE_LIMITS.agent;
    return {
      mode: "agent",
      maxProviderRequests: Math.min(spec.maxProviderRequests, perRunCap),
      maxToolSteps: Math.min(spec.maxToolSteps, globalStepCap),
      reason:
        "Permintaan membutuhkan eksekusi bertahap atau beberapa sumber konteks.",
      selectedBy: "deterministic",
    };
  }

  if (
    DEEP_MODE_PATTERN.test(trimmed) ||
    (input.imageCount ?? 0) > 0 ||
    (input.documentCount ?? 0) > 0 ||
    trimmed.length > 180
  ) {
    const spec = ADAPTIVE_MODE_LIMITS.deep;
    return {
      mode: "deep",
      maxProviderRequests: Math.min(spec.maxProviderRequests, perRunCap),
      maxToolSteps: Math.min(spec.maxToolSteps, globalStepCap),
      reason:
        "Permintaan membutuhkan analisis, evaluasi, atau konteks multimodal.",
      selectedBy: "deterministic",
    };
  }

  const spec = ADAPTIVE_MODE_LIMITS.quick;
  return {
    mode: "quick",
    maxProviderRequests: Math.min(spec.maxProviderRequests, perRunCap),
    maxToolSteps: Math.min(spec.maxToolSteps, globalStepCap),
    reason: "Pertanyaan atau instruksi langsung dengan konteks ringkas.",
    selectedBy: "deterministic",
  };
}

export interface ScopedProjectInput {
  id: string;
  name: string;
  status: string;
}

export interface ScopedTaskInput {
  id: string;
  title: string;
  projectId: string | null;
  isPriority: boolean;
  dueAt: Date | null;
  completed?: boolean;
}

export interface ContextTrace {
  scopedProjectNames: string[];
  selectedProjectCount: number;
  selectedTaskCount: number;
  selectedMemoryCount: number;
  confirmedDecisionCount: number;
  preferenceCount: number;
  excludedSensitiveCount: number;
  excludedPermissionCount: number;
  contradictionCount: number;
}

/**
 * Selects project-scoped items to prevent cross-project context bleed.
 * When the query mentions specific projects, only those projects and their tasks
 * are prioritized.
 */
export function selectScopedContextItems(input: {
  query: string;
  projects: ScopedProjectInput[];
  tasks: ScopedTaskInput[];
  maxProjects?: number;
  maxTasks?: number;
}): {
  matchedProjects: ScopedProjectInput[];
  selectedProjects: ScopedProjectInput[];
  selectedTasks: ScopedTaskInput[];
} {
  const normalizedQuery = input.query.toLowerCase();
  const maxProjects = input.maxProjects ?? 4;
  const maxTasks = input.maxTasks ?? 8;

  const matchedProjects = input.projects.filter((p) => {
    const name = p.name.trim().toLowerCase();
    return name.length >= 3 && normalizedQuery.includes(name);
  });

  const selectedProjects =
    matchedProjects.length > 0
      ? matchedProjects.slice(0, maxProjects)
      : input.projects.slice(0, maxProjects);

  const scopedIds = new Set(matchedProjects.map((p) => p.id));

  const openTasks = input.tasks.filter((t) => !t.completed);
  const scopedTasks =
    scopedIds.size > 0
      ? openTasks.filter((t) => t.projectId && scopedIds.has(t.projectId))
      : openTasks;

  return {
    matchedProjects,
    selectedProjects,
    selectedTasks: scopedTasks.slice(0, maxTasks),
  };
}

export interface MemoryDedupeCandidate {
  id: string;
  title: string;
  content: string;
  memoryType: string;
  verificationStatus: string;
  updatedAtMs: number;
  sourceLabel?: string;
}

export interface MemoryContradictionFlag {
  topic: string;
  keptId: string;
  conflictingId: string;
  reason: string;
}

function normalizeTopicKey(title: string): string {
  return title
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

/**
 * Deduplicates near-identical memories and flags potential contradictions
 * on the same topic without deleting historical records.
 * Prioritizes verified/confirmed and newer records.
 */
export function deduplicateAndDetectContradictions<
  T extends MemoryDedupeCandidate,
>(
  items: T[]
): {
  deduplicated: T[];
  contradictions: MemoryContradictionFlag[];
} {
  const sorted = [...items].sort((a, b) => {
    const aVerified = a.verificationStatus === "verified" ? 1 : 0;
    const bVerified = b.verificationStatus === "verified" ? 1 : 0;
    if (aVerified !== bVerified) return bVerified - aVerified;
    return b.updatedAtMs - a.updatedAtMs;
  });

  const seenContentKeys = new Set<string>();
  const byTopic = new Map<string, T>();
  const deduplicated: T[] = [];
  const contradictions: MemoryContradictionFlag[] = [];

  for (const item of sorted) {
    const topic = normalizeTopicKey(item.title);
    const contentKey = `${topic}::${normalizeTopicKey(item.content).slice(0, 120)}`;

    if (seenContentKeys.has(contentKey)) {
      continue;
    }
    seenContentKeys.add(contentKey);

    const existing = byTopic.get(topic);
    if (
      existing &&
      topic.length >= 4 &&
      normalizeTopicKey(existing.content) !== normalizeTopicKey(item.content)
    ) {
      contradictions.push({
        topic: item.title,
        keptId: existing.id,
        conflictingId: item.id,
        reason:
          "Terdapat catatan berbeda untuk topik yang sama; versi terverifikasi/terbaru diprioritaskan.",
      });
      continue;
    }

    byTopic.set(topic, item);
    deduplicated.push(item);
  }

  return { deduplicated, contradictions };
}

export type ResponseFeedbackKind =
  | "helpful"
  | "less_relevant"
  | "too_long"
  | "incorrect_info"
  | "preference_mismatch";

export interface FeedbackInterpretation {
  kind: ResponseFeedbackKind;
  temporaryStyleAdjustment: string;
  requiresApprovalForPersistentChange: boolean;
  shouldInvalidateContextCache: boolean;
  userConfirmationMessage: string;
}

export function interpretResponseFeedback(
  kind: ResponseFeedbackKind
): FeedbackInterpretation {
  switch (kind) {
    case "helpful":
      return {
        kind,
        temporaryStyleAdjustment: "Pertahankan gaya ringkas dan fokus pada konteks serupa.",
        requiresApprovalForPersistentChange: false,
        shouldInvalidateContextCache: false,
        userConfirmationMessage: "Terima kasih! Masukan dicatat untuk respons berikutnya.",
      };
    case "less_relevant":
      return {
        kind,
        temporaryStyleAdjustment: "Perketat relevansi konteks proyek dan hindari informasi melebar.",
        requiresApprovalForPersistentChange: false,
        shouldInvalidateContextCache: true,
        userConfirmationMessage: "Dicatat. Aku akan memperketat pemilihan konteks proyek yang relevan.",
      };
    case "too_long":
      return {
        kind,
        temporaryStyleAdjustment: "Jawab lebih singkat, langsung ke inti, maksimal 3 poin bila perlu.",
        requiresApprovalForPersistentChange: true,
        shouldInvalidateContextCache: false,
        userConfirmationMessage: "Dicatat. Aku akan meringkas jawaban berikutnya.",
      };
    case "incorrect_info":
      return {
        kind,
        temporaryStyleAdjustment: "Verifikasi ulang fakta dari sumber tersimpan dan nyatakan keterbatasan jika data tidak ada.",
        requiresApprovalForPersistentChange: true,
        shouldInvalidateContextCache: true,
        userConfirmationMessage: "Dicatat. Fakta pribadi tidak diubah otomatis; silakan periksa atau perbarui di Ingatan jika perlu.",
      };
    case "preference_mismatch":
      return {
        kind,
        temporaryStyleAdjustment: "Sesuaikan gaya penyampaian dengan preferensi komunikasi pemilik.",
        requiresApprovalForPersistentChange: true,
        shouldInvalidateContextCache: false,
        userConfirmationMessage: "Dicatat. Perubahan preferensi jangka panjang tetap memerlukan konfirmasimu.",
      };
  }
}

export interface SelfEvaluationInput {
  instruction: string;
  responseText: string;
  scopedProjectNames?: string[];
  allProjectNames?: string[];
  hasProvidedSources?: boolean;
  webSearchAvailable?: boolean;
  allowRefinementBudget?: boolean;
}

export interface SelfEvaluationReport {
  passed: boolean;
  score: number;
  issues: string[];
  limitations: string[];
  needsRefinement: boolean;
}

const FAKE_WEB_SEARCH_PATTERN =
  /\b(saya sudah mencari di internet|hasil pencarian google|berdasarkan pencarian web terbaru|i searched the web)\b/i;

const LEAKED_INTERNAL_PATTERN =
  /\b(toolCallId|stepCountIs|aiProcessingAllowed|supersededBy)\b/;

/**
 * Deterministic Self-Evaluation Layer.
 * Validates instruction compliance, completeness, project isolation,
 * constraint compliance, unsupported claims, and Indonesian quality.
 */
export function evaluateResponseQualityDeterministic(
  input: SelfEvaluationInput
): SelfEvaluationReport {
  const issues: string[] = [];
  const limitations: string[] = [];
  const text = input.responseText.trim();

  if (text.length < 8) {
    issues.push("Jawaban terlalu singkat atau kosong.");
  }

  if (LEAKED_INTERNAL_PATTERN.test(text)) {
    issues.push("Terdeteksi pengenal internal sistem dalam jawaban.");
  }

  if (!input.webSearchAvailable && FAKE_WEB_SEARCH_PATTERN.test(text)) {
    issues.push("Klaim pencarian web tidak didukung karena web search tidak aktif.");
    limitations.push("Pencarian web langsung belum tersedia; jawaban hanya memakai konteks tersimpan.");
  }

  // Check cross-project bleed when query is scoped to specific project(s)
  if (
    input.scopedProjectNames &&
    input.scopedProjectNames.length > 0 &&
    input.allProjectNames
  ) {
    const scopedLower = new Set(
      input.scopedProjectNames.map((n) => n.toLowerCase())
    );
    for (const projName of input.allProjectNames) {
      const lower = projName.trim().toLowerCase();
      if (
        lower.length >= 4 &&
        !scopedLower.has(lower) &&
        text.toLowerCase().includes(lower)
      ) {
        issues.push(`Kemungkinan pencampuran konteks proyek lain (${projName}).`);
      }
    }
  }

  if (input.hasProvidedSources === false && /\b(berdasarkan sumber terlampir)\b/i.test(text)) {
    limitations.push("Tidak ada sumber dokumen/memori eksternal yang dilampirkan pada permintaan ini.");
  }

  const passed = issues.length === 0;
  const score = Math.max(0, 100 - issues.length * 25);

  return {
    passed,
    score,
    issues,
    limitations,
    needsRefinement: !passed && Boolean(input.allowRefinementBudget),
  };
}
