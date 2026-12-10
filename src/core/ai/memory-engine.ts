import { and, desc, eq } from "drizzle-orm";
import { db } from "@/db";
import { memories, type MemoryRow } from "@/db/schema";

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
 * Retrieves relevant non-sensitive memories for AI context.
 * Memories marked `isSensitive = true` are strictly excluded from external AI processing.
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
      .where(and(eq(memories.ownerId, ownerId), eq(memories.isSensitive, false)))
      .orderBy(desc(memories.createdAt))
      .limit(30),
    db
      .select({ id: memories.id })
      .from(memories)
      .where(and(eq(memories.ownerId, ownerId), eq(memories.isSensitive, true))),
  ]);

  const keywords = extractKeywords(query);
  if (keywords.length === 0) {
    return {
      items: nonSensitive.slice(0, limitCount),
      excludedSensitiveCount: sensitiveRows.length,
    };
  }

  const scored = nonSensitive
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
      : nonSensitive.slice(0, Math.min(3, limitCount));

  return {
    items: selected,
    excludedSensitiveCount: sensitiveRows.length,
  };
}
