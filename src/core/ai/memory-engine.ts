import { and, desc, eq, isNull } from "drizzle-orm";
import { db } from "@/db";
import { memories, type MemoryRow } from "@/db/schema";
import {
  retrieveHybridKnowledge,
  type HybridRetrievalOutput,
} from "@/core/knowledge/retrieval";
import { isTemporallyActive } from "@/core/knowledge/pure";
import type { KnowledgeVerificationStatus } from "@/core/knowledge/types";

export interface MemorySearchResult {
  items: MemoryRow[];
  excludedSensitiveCount: number;
}

function extractKeywords(query: string): string[] {
  return Array.from(
    new Set(
      query
        .toLowerCase()
        .replace(/[^a-z0-9\s-]/g, " ")
        .split(/\s+/)
        .filter((word) => word.length >= 3)
    )
  ).slice(0, 8);
}

/**
 * Retrieves relevant non-sensitive, active, AI-permitted memories for AI context.
 * Memories marked `isSensitive = true`, `aiProcessingAllowed = false`, or `outdated`/`superseded`
 * are strictly excluded from external AI processing.
 */
export async function retrieveRelevantMemories(
  ownerId: string,
  query: string,
  limitCount = 5
): Promise<MemorySearchResult> {
  const [nonSensitive, sensitiveRows] = await Promise.all([
    db
      .select()
      .from(memories)
      .where(
        and(
          eq(memories.ownerId, ownerId),
          eq(memories.isSensitive, false),
          eq(memories.aiProcessingAllowed, true),
          isNull(memories.supersededBy)
        )
      )
      .orderBy(desc(memories.updatedAt))
      .limit(40),
    db
      .select({ id: memories.id })
      .from(memories)
      .where(and(eq(memories.ownerId, ownerId), eq(memories.isSensitive, true))),
  ]);

  const now = new Date();
  const active = nonSensitive.filter(
    (m) =>
      m.accessScope === "agents_allowed" &&
      isTemporallyActive(
        {
          validFrom: m.validFrom,
          validUntil: m.validUntil,
          supersededBy: m.supersededBy,
          verificationStatus: m.verificationStatus as KnowledgeVerificationStatus,
        },
        now
      )
  );

  const keywords = extractKeywords(query);
  if (keywords.length === 0) {
    return {
      items: active.slice(0, limitCount),
      excludedSensitiveCount: sensitiveRows.length,
    };
  }

  const scored = active
    .map((item) => {
      const haystack = `${item.title} ${item.content} ${item.tags.join(" ")}`.toLowerCase();
      let score = 0;
      for (const kw of keywords) {
        if (haystack.includes(kw)) score += 1;
      }
      return { item, score };
    })
    .sort((a, b) => b.score - a.score);

  const matched = scored.filter((entry) => entry.score > 0);
  const selected =
    matched.length > 0
      ? matched.slice(0, limitCount).map((e) => e.item)
      : active.slice(0, Math.min(3, limitCount));

  return {
    items: selected,
    excludedSensitiveCount: sensitiveRows.length,
  };
}

/**
 * Per-agent hybrid Knowledge Graph & memory retrieval with least-privilege isolation.
 */
export async function retrieveAgentKnowledgeContext(
  ownerId: string,
  query: string,
  agentId: string | null = null,
  limit = 6
): Promise<HybridRetrievalOutput> {
  return retrieveHybridKnowledge(ownerId, query, {
    agentId,
    forExternalAi: true,
    limit,
  });
}
