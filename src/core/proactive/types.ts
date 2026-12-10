import { createHash } from "node:crypto";

export const RECOMMENDATION_CATEGORIES = [
  "task_prioritization",
  "deadline_risk",
  "focus_window",
  "project_continuation",
  "project_review",
  "goal_progress",
  "memory_organization",
  "schedule_preparation",
  "integration_maintenance",
  "ai_budget_management",
] as const;

export type RecommendationCategory = (typeof RECOMMENDATION_CATEGORIES)[number];

export const RECOMMENDATION_CATEGORY_META: Record<
  RecommendationCategory,
  { label: string; description: string; isCriticalOperational?: boolean }
> = {
  task_prioritization: {
    label: "Prioritas Tugas",
    description: "Fokus pada tugas berdampak tinggi atau yang sudah terlambat.",
  },
  deadline_risk: {
    label: "Risiko Tenggat",
    description: "Tugas atau tujuan yang mendekati tanggal target namun masih terbuka.",
  },
  focus_window: {
    label: "Jendela Fokus",
    description: "Slot waktu kosong di kalender untuk kerja mendalam.",
  },
  project_continuation: {
    label: "Kelanjutan Proyek",
    description: "Proyek aktif dengan momentum terbaru atau langkah lanjutan.",
  },
  project_review: {
    label: "Evaluasi Proyek",
    description: "Proyek tidak aktif atau target lama yang perlu ditinjau.",
  },
  goal_progress: {
    label: "Progres Tujuan",
    description: "Pembaruan progres dan hambatan pada tujuan personal.",
  },
  memory_organization: {
    label: "Penataan Ingatan",
    description: "Catatan personal tanpa tag atau tautan proyek yang layak dirapikan.",
  },
  schedule_preparation: {
    label: "Persiapan Jadwal",
    description: "Beban agenda kalender mendatang dan persiapan terkait.",
  },
  integration_maintenance: {
    label: "Pemeliharaan Integrasi",
    description: "Token kedaluwarsa, galat sinkronisasi, atau data eksternal yang usang.",
    isCriticalOperational: true,
  },
  ai_budget_management: {
    label: "Pengelolaan Kuota AI",
    description: "Tekanan kuota harian Gemini atau pemberitahuan mode deterministik.",
    isCriticalOperational: true,
  },
};

export const ACTION_PROPOSAL_TYPES = [
  "review_project",
  "create_task",
  "update_task_priority",
  "organize_memory",
  "review_calendar_window",
  "open_external_resource",
] as const;

export type ActionProposalType = (typeof ACTION_PROPOSAL_TYPES)[number];

export type RecommendationPriority = "critical" | "high" | "medium" | "low";

export interface DetectedPatternCandidate {
  patternType: string;
  category: RecommendationCategory;
  title: string;
  description: string;
  evidence: {
    facts: string[];
    indicators: string[];
    sampleSize: number;
    minRequired: number;
  };
  confidence: "low" | "medium" | "high";
  sampleSize: number;
  insufficientData: boolean;
  deduplicationKey: string;
}

export interface ContextConnection {
  sourceType: "project" | "task" | "memory" | "calendar" | "github" | "insight" | "goal";
  sourceId: string;
  sourceTitle: string;
  targetType: "project" | "task" | "memory" | "calendar" | "github" | "insight" | "goal";
  targetId: string;
  targetTitle: string;
  reason: string;
  matchType: "explicit_link" | "shared_tag" | "keyword_overlap" | "temporal_proximity";
  strength: number; // 1..100
}

export interface RecommendationCandidate {
  category: RecommendationCategory;
  title: string;
  description: string;
  supportingEvidence: {
    facts: string[];
    indicators: string[];
    connections: string[];
  };
  sourceReferences: { source: string; label: string; syncedAt: string | null }[];
  dataFreshness: {
    provider: string;
    status: string;
    lastSyncAt: string | null;
    stale: boolean;
  }[];
  priority: RecommendationPriority;
  suggestedAction: {
    actionType: ActionProposalType;
    label: string;
    previewSummary: string;
    params: Record<string, unknown>;
  } | null;
  generationMethod: "deterministic" | "ai_assisted";
  expiresAt: Date | null;
  resolutionCondition: string;
  deduplicationKey: string;
}

export function isRecommendationCategory(
  value: string
): value is RecommendationCategory {
  return (RECOMMENDATION_CATEGORIES as readonly string[]).includes(value);
}

export function computeParamsHash(params: Record<string, unknown>): string {
  const normalized = JSON.stringify(params, Object.keys(params).sort());
  return createHash("sha256").update(normalized).digest("hex");
}

/**
 * Transparent deterministic ranking score (0..100):
 * - Priority / urgency weight (0..40)
 * - Evidence & connection strength (0..20)
 * - Data freshness bonus (0..15)
 * - Actionability bonus (0..15)
 * - Feedback adjustment (-20..+10)
 */
export function computeRecommendationRankScore(input: {
  priority: RecommendationPriority;
  factsCount: number;
  connectionsCount: number;
  hasStaleData: boolean;
  hasAction: boolean;
  usefulCount: number;
  notUsefulOrDismissedCount: number;
}): number {
  const priorityScore: Record<RecommendationPriority, number> = {
    critical: 40,
    high: 30,
    medium: 20,
    low: 10,
  };

  let score = priorityScore[input.priority];
  score += Math.min(20, input.factsCount * 5 + input.connectionsCount * 5);
  score += input.hasStaleData ? 5 : 15;
  score += input.hasAction ? 15 : 0;

  const feedbackDelta = Math.max(
    -20,
    Math.min(10, input.usefulCount * 4 - input.notUsefulOrDismissedCount * 5)
  );
  score += feedbackDelta;

  return Math.max(0, Math.min(100, score));
}
