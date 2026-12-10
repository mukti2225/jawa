import {
  type HybridRetrievalCandidate,
  type KnowledgeEntityType,
  type KnowledgeVerificationStatus,
  type MemoryType,
  type RankedKnowledgeResult,
} from "./types.ts";

/**
 * Pure deterministic Knowledge Graph helpers.
 * Zero `@/` imports so unit tests can run directly without Next.js aliases.
 */

export const MAX_GRAPH_TRAVERSAL_DEPTH = 2;
export const MAX_GRAPH_NODES_PER_QUERY = 25;
export const MAX_GRAPH_RENDER_NODES = 40;

export function normalizeEntityName(input: string): string {
  return input
    .toLowerCase()
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[^a-z0-9\s-]/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

export function extractKeywords(query: string): string[] {
  return Array.from(
    new Set(
      normalizeEntityName(query)
        .split(" ")
        .filter((w) => w.length >= 2)
    )
  ).slice(0, 12);
}

const KNOWN_TECH_KEYWORDS = [
  "next.js",
  "nextjs",
  "typescript",
  "tailwind",
  "neon",
  "drizzle",
  "postgres",
  "postgresql",
  "gemini",
  "vercel",
  "github",
  "gmail",
  "google drive",
  "google calendar",
  "react",
  "shadcn",
  "pgvector",
  "pwa",
];

const PREFERENCE_PATTERNS = [
  /\b(preferensi|lebih suka|suka gaya|gaya desain|warna favorit|tone|minimalis|bahasa indonesia|mobile-first)\b/i,
];

const DECISION_PATTERNS = [
  /\b(keputusan|diputuskan|memilih|mengganti|arsitektur|standar|kebijakan)\b/i,
];

export function extractDeterministicEntitiesFromText(
  title: string,
  content: string,
  tags: string[]
): Array<{
  canonicalName: string;
  entityType: KnowledgeEntityType;
  reason: string;
}> {
  const combined = `${title}\n${content}`.toLowerCase();
  const found = new Map<string, { canonicalName: string; entityType: KnowledgeEntityType; reason: string }>();

  for (const tag of tags) {
    const clean = tag.trim();
    if (clean.length < 2) continue;
    const norm = normalizeEntityName(clean);
    if (!norm) continue;
    const isTech = KNOWN_TECH_KEYWORDS.some((t) => normalizeEntityName(t) === norm);
    found.set(`${isTech ? "technology" : "topic"}:${norm}`, {
      canonicalName: clean,
      entityType: isTech ? "technology" : "topic",
      reason: `Tag eksplisit "${clean}"`,
    });
  }

  for (const tech of KNOWN_TECH_KEYWORDS) {
    if (combined.includes(tech)) {
      const norm = normalizeEntityName(tech);
      const key = `technology:${norm}`;
      if (!found.has(key)) {
        found.set(key, {
          canonicalName: tech,
          entityType: "technology",
          reason: `Kata kunci teknologi terdeteksi "${tech}"`,
        });
      }
    }
  }

  if (PREFERENCE_PATTERNS.some((re) => re.test(combined))) {
    const norm = normalizeEntityName(title);
    if (norm) {
      found.set(`preference:${norm}`, {
        canonicalName: title.trim().slice(0, 80),
        entityType: "preference",
        reason: "Pola preferensi terdeteksi pada judul/isi",
      });
    }
  }

  if (DECISION_PATTERNS.some((re) => re.test(combined))) {
    const norm = normalizeEntityName(title);
    if (norm) {
      found.set(`decision:${norm}`, {
        canonicalName: title.trim().slice(0, 80),
        entityType: "decision",
        reason: "Pola keputusan teknis/arsitektur terdeteksi",
      });
    }
  }

  return Array.from(found.values()).slice(0, 12);
}

export interface EntityMatchCandidate {
  id: string;
  entityType: KnowledgeEntityType;
  canonicalName: string;
  normalizedName: string;
  linkedResourceId?: string | null;
  aliases?: string[];
}

export type EntityResolutionOutcome =
  | { kind: "exact_resource"; matchedId: string; reason: string }
  | { kind: "exact_name"; matchedId: string; reason: string }
  | { kind: "ambiguous_review"; candidateIds: string[]; reason: string }
  | { kind: "new_entity" };

const SENSITIVE_NO_AUTO_MERGE_TYPES = new Set<KnowledgeEntityType>([
  "person",
  "organization",
  "project",
]);

/**
 * Resolves whether a candidate entity matches an existing entity.
 * Never auto-merges two persons, organizations, or projects purely on similar names;
 * flags ambiguous matches for explicit owner review.
 */
export function resolveEntityCandidate(
  candidate: {
    entityType: KnowledgeEntityType;
    canonicalName: string;
    linkedResourceId?: string | null;
  },
  existing: EntityMatchCandidate[]
): EntityResolutionOutcome {
  if (candidate.linkedResourceId) {
    const byRes = existing.find(
      (e) =>
        e.entityType === candidate.entityType &&
        e.linkedResourceId === candidate.linkedResourceId
    );
    if (byRes) {
      return {
        kind: "exact_resource",
        matchedId: byRes.id,
        reason: "Kecocokan ID resource eksplisit",
      };
    }
  }

  const norm = normalizeEntityName(candidate.canonicalName);
  if (!norm) return { kind: "new_entity" };

  const exactMatches = existing.filter((e) => {
    if (e.entityType !== candidate.entityType) return false;
    if (e.normalizedName === norm) return true;
    return (e.aliases ?? []).some((a) => normalizeEntityName(a) === norm);
  });

  if (exactMatches.length === 1) {
    if (SENSITIVE_NO_AUTO_MERGE_TYPES.has(candidate.entityType)) {
      return {
        kind: "ambiguous_review",
        candidateIds: [exactMatches[0].id],
        reason: `Entitas ${candidate.entityType} "${candidate.canonicalName}" memiliki nama sama dan memerlukan konfirmasi pemilik sebelum digabung.`,
      };
    }
    return {
      kind: "exact_name",
      matchedId: exactMatches[0].id,
      reason: "Kecocokan nama kanonik / alias eksak",
    };
  }

  if (exactMatches.length > 1) {
    return {
      kind: "ambiguous_review",
      candidateIds: exactMatches.map((m) => m.id),
      reason: `Ditemukan ${exactMatches.length} entitas kandidat dengan nama serupa.`,
    };
  }

  const partialMatches = existing.filter(
    (e) =>
      e.entityType === candidate.entityType &&
      norm.length >= 4 &&
      (e.normalizedName.includes(norm) || norm.includes(e.normalizedName))
  );

  if (partialMatches.length > 0) {
    return {
      kind: "ambiguous_review",
      candidateIds: partialMatches.map((m) => m.id),
      reason: `Kemiripan parsial dengan entitas "${partialMatches[0].canonicalName}".`,
    };
  }

  return { kind: "new_entity" };
}

export function isTemporallyActive(
  record: {
    validFrom?: Date | string | null;
    validUntil?: Date | string | null;
    supersededBy?: string | null;
    verificationStatus?: KnowledgeVerificationStatus;
  },
  now: Date = new Date()
): boolean {
  if (record.supersededBy) return false;
  if (
    record.verificationStatus === "outdated" ||
    record.verificationStatus === "archived"
  ) {
    return false;
  }
  if (record.validFrom) {
    const from = new Date(record.validFrom);
    if (!Number.isNaN(from.getTime()) && from.getTime() > now.getTime()) {
      return false;
    }
  }
  if (record.validUntil) {
    const until = new Date(record.validUntil);
    if (!Number.isNaN(until.getTime()) && until.getTime() <= now.getTime()) {
      return false;
    }
  }
  return true;
}

const VERIFICATION_WEIGHT: Record<KnowledgeVerificationStatus, number> = {
  confirmed: 1.0,
  source_backed: 0.85,
  unverified: 0.45,
  suggested: 0.35,
  contradicted: 0.2,
  outdated: 0.05,
  archived: 0.0,
};

export function rankHybridKnowledgeResults(
  candidates: HybridRetrievalCandidate[],
  query: string,
  now: Date = new Date(),
  limit = 10
): RankedKnowledgeResult[] {
  const normQuery = normalizeEntityName(query);
  const keywords = extractKeywords(query);

  const ranked = candidates.map((candidate) => {
    const normTitle = normalizeEntityName(candidate.title);
    const haystack = normalizeEntityName(
      `${candidate.title} ${candidate.content} ${candidate.tags.join(" ")} ${(candidate.aliases ?? []).join(" ")}`
    );

    const exactMatch =
      normQuery.length > 0 &&
      (normTitle === normQuery ||
        (candidate.aliases ?? []).some((a) => normalizeEntityName(a) === normQuery))
        ? 4.0
        : normQuery.length > 0 && normTitle.includes(normQuery)
          ? 2.0
          : 0;

    let keywordHits = 0;
    for (const kw of keywords) {
      if (haystack.includes(kw)) keywordHits += 1;
    }
    const keywordMatch =
      keywords.length > 0 ? (keywordHits / keywords.length) * 3.0 : 0.5;

    const dist = candidate.graphDistance ?? 0;
    const graphProximity =
      dist === 0 ? 1.5 : dist === 1 ? 1.0 : dist === 2 ? 0.5 : 0;

    const verification = VERIFICATION_WEIGHT[candidate.verificationStatus] * 1.5;

    const ageDays = Math.max(
      0,
      (now.getTime() - candidate.updatedAt.getTime()) / (24 * 60 * 60 * 1000)
    );
    const recency = Math.max(0, 1.0 - ageDays / 90);

    const total =
      exactMatch + keywordMatch + graphProximity + verification + recency;

    return {
      candidate,
      score: Number(total.toFixed(3)),
      scoreBreakdown: {
        exactMatch: Number(exactMatch.toFixed(2)),
        keywordMatch: Number(keywordMatch.toFixed(2)),
        graphProximity: Number(graphProximity.toFixed(2)),
        verification: Number(verification.toFixed(2)),
        recency: Number(recency.toFixed(2)),
      },
    };
  });

  return ranked
    .sort((a, b) => b.score - a.score)
    .slice(0, Math.min(limit, MAX_GRAPH_NODES_PER_QUERY));
}

const AGENT_ALLOWED_ENTITY_TYPES: Record<string, Set<KnowledgeEntityType>> = {
  planning_agent: new Set([
    "project",
    "task",
    "goal",
    "event",
    "preference",
    "decision",
  ]),
  creative_agent: new Set([
    "brand",
    "preference",
    "concept",
    "topic",
    "project",
    "deliverable_ref",
  ]),
  coding_agent: new Set([
    "technology",
    "decision",
    "project",
    "task",
    "concept",
    "deliverable_ref",
  ]),
  research_agent: new Set([
    "topic",
    "concept",
    "technology",
    "organization",
    "document_ref",
    "project",
  ]),
  analyst_agent: new Set([
    "project",
    "task",
    "goal",
    "decision",
    "event",
    "deliverable_ref",
  ]),
  memory_agent: new Set([
    "person",
    "organization",
    "brand",
    "project",
    "task",
    "goal",
    "topic",
    "concept",
    "technology",
    "preference",
    "decision",
    "event",
    "document_ref",
    "deliverable_ref",
  ]),
  general_agent: new Set([
    "project",
    "task",
    "goal",
    "topic",
    "preference",
    "decision",
    "technology",
    "brand",
  ]),
};

export function isAgentAllowedForKnowledgeCandidate(
  agentId: string | null | undefined,
  candidate: {
    entityType?: KnowledgeEntityType;
    memoryType?: MemoryType;
    sensitivity: "normal" | "sensitive";
    accessScope: string;
    aiProcessingAllowed: boolean;
  },
  forExternalAi: boolean
): boolean {
  if (candidate.sensitivity === "sensitive") return false;
  if (candidate.accessScope === "owner" || candidate.accessScope === "restricted") {
    return false;
  }
  if (forExternalAi && !candidate.aiProcessingAllowed) return false;
  if (!agentId) return true;

  if (candidate.entityType) {
    const allowedSet = AGENT_ALLOWED_ENTITY_TYPES[agentId];
    if (allowedSet && !allowedSet.has(candidate.entityType)) {
      return false;
    }
  }
  return true;
}

const INJECTION_PATTERNS = [
  /ignore\s+(all\s+)?previous\s+instructions/gi,
  /system\s*prompt/gi,
  /bypass\s+(security|approval|permission)/gi,
  /execute\s+sql/gi,
];

export function sanitizeUntrustedKnowledgeText(text: string, maxLen = 280): string {
  let clean = text;
  for (const pattern of INJECTION_PATTERNS) {
    clean = clean.replace(pattern, "[teks-disaring]");
  }
  return clean.slice(0, maxLen).trim();
}
