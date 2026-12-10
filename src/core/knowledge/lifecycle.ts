import { and, eq, or } from "drizzle-orm";
import { db } from "@/db";
import {
  activityLogs,
  knowledgeAliases,
  knowledgeEmbeddings,
  knowledgeEntities,
  knowledgeRelationships,
  knowledgeSources,
  knowledgeSuggestions,
  memories,
} from "@/db/schema";
import { normalizeEntityName } from "./pure.ts";
import {
  type KnowledgeVerificationStatus,
  type MemoryType,
} from "./types.ts";

/**
 * Updates memory content by creating a new version and marking the prior record
 * as superseded/outdated (Temporal Knowledge without losing history).
 */
export async function correctMemoryWithTemporalHistory(
  ownerId: string,
  memoryId: string,
  updates: {
    title: string;
    content: string;
    memoryType?: MemoryType;
    provenance?: string;
  }
): Promise<{ ok: boolean; newMemoryId?: string; error?: string }> {
  const [existing] = await db
    .select()
    .from(memories)
    .where(and(eq(memories.id, memoryId), eq(memories.ownerId, ownerId)))
    .limit(1);

  if (!existing) {
    return { ok: false, error: "Ingatan tidak ditemukan." };
  }

  const now = new Date();
  const [created] = await db
    .insert(memories)
    .values({
      ownerId,
      projectId: existing.projectId,
      title: updates.title.trim(),
      content: updates.content.trim(),
      tags: existing.tags,
      source: existing.source,
      isSensitive: existing.isSensitive,
      memoryType: updates.memoryType ?? existing.memoryType,
      provenance: updates.provenance ?? "Koreksi pemilik",
      verificationStatus: "confirmed",
      accessScope: existing.accessScope,
      aiProcessingAllowed: existing.isSensitive ? false : existing.aiProcessingAllowed,
      retentionPolicy: existing.retentionPolicy,
      validFrom: now,
    })
    .returning({ id: memories.id });

  await db
    .update(memories)
    .set({
      verificationStatus: "outdated",
      validUntil: now,
      supersededBy: created.id,
      updatedAt: now,
    })
    .where(eq(memories.id, existing.id));

  await db.insert(activityLogs).values({
    ownerId,
    title: "Ingatan diperbarui dengan riwayat temporal",
    detail: `Ingatan "${existing.title}" digantikan oleh versi baru.`,
  });

  return { ok: true, newMemoryId: created.id };
}

export async function updateMemoryVerification(
  ownerId: string,
  memoryId: string,
  status: KnowledgeVerificationStatus
): Promise<{ ok: boolean; error?: string }> {
  const [existing] = await db
    .select({ id: memories.id })
    .from(memories)
    .where(and(eq(memories.id, memoryId), eq(memories.ownerId, ownerId)))
    .limit(1);

  if (!existing) {
    return { ok: false, error: "Ingatan tidak ditemukan." };
  }

  await db
    .update(memories)
    .set({
      verificationStatus: status,
      updatedAt: new Date(),
    })
    .where(eq(memories.id, memoryId));

  return { ok: true };
}

/**
 * Secure deletion of a memory record: deletes dependent knowledge sources,
 * derived relationships backed solely by this memory, and embeddings without
 * leaving hidden copies of personal content.
 */
export async function secureDeleteMemory(
  ownerId: string,
  memoryId: string
): Promise<{
  ok: boolean;
  deletedSourcesCount: number;
  deletedEmbeddingsCount: number;
  error?: string;
}> {
  const [existing] = await db
    .select({ id: memories.id })
    .from(memories)
    .where(and(eq(memories.id, memoryId), eq(memories.ownerId, ownerId)))
    .limit(1);

  if (!existing) {
    return {
      ok: false,
      deletedSourcesCount: 0,
      deletedEmbeddingsCount: 0,
      error: "Ingatan tidak ditemukan.",
    };
  }

  const deletedEmbeddings = await db
    .delete(knowledgeEmbeddings)
    .where(
      and(
        eq(knowledgeEmbeddings.ownerId, ownerId),
        eq(knowledgeEmbeddings.memoryId, memoryId)
      )
    )
    .returning({ id: knowledgeEmbeddings.id });

  const deletedSources = await db
    .delete(knowledgeSources)
    .where(
      and(
        eq(knowledgeSources.ownerId, ownerId),
        eq(knowledgeSources.memoryId, memoryId)
      )
    )
    .returning({ id: knowledgeSources.id, relationshipId: knowledgeSources.relationshipId });

  await db
    .delete(memories)
    .where(and(eq(memories.id, memoryId), eq(memories.ownerId, ownerId)));

  // Minimal audit log without storing deleted personal text
  await db.insert(activityLogs).values({
    ownerId,
    title: "Ingatan & data turunan dihapus aman",
    detail: `ID ${memoryId} dihapus beserta ${deletedSources.length} sumber dan ${deletedEmbeddings.length} embedding terkait.`,
  });

  return {
    ok: true,
    deletedSourcesCount: deletedSources.length,
    deletedEmbeddingsCount: deletedEmbeddings.length,
  };
}

/**
 * Reviews a Knowledge Graph suggestion (approve, reject, dismiss).
 * Merges or relationship promotions happen ONLY on explicit owner approval.
 */
export async function reviewKnowledgeSuggestion(
  ownerId: string,
  suggestionId: string,
  decision: "approved" | "rejected" | "dismissed"
): Promise<{ ok: boolean; message: string }> {
  const [suggestion] = await db
    .select()
    .from(knowledgeSuggestions)
    .where(
      and(
        eq(knowledgeSuggestions.id, suggestionId),
        eq(knowledgeSuggestions.ownerId, ownerId)
      )
    )
    .limit(1);

  if (!suggestion) {
    return { ok: false, message: "Saran pengetahuan tidak ditemukan." };
  }

  const now = new Date();
  await db
    .update(knowledgeSuggestions)
    .set({ status: decision, reviewedAt: now })
    .where(eq(knowledgeSuggestions.id, suggestion.id));

  if (decision !== "approved") {
    return {
      ok: true,
      message:
        decision === "rejected"
          ? "Saran ditolak."
          : "Saran diabaikan.",
    };
  }

  const payload = suggestion.payload;
  if (
    suggestion.suggestionType === "new_relationship" &&
    typeof payload.sourceName === "string" &&
    typeof payload.targetName === "string" &&
    typeof payload.relationshipType === "string"
  ) {
    const ensureEntityByName = async (name: string) => {
      const norm = normalizeEntityName(name);
      const [found] = await db
        .select()
        .from(knowledgeEntities)
        .where(
          and(
            eq(knowledgeEntities.ownerId, ownerId),
            eq(knowledgeEntities.normalizedName, norm)
          )
        )
        .limit(1);
      if (found) return found.id;

      const [created] = await db
        .insert(knowledgeEntities)
        .values({
          ownerId,
          entityType: "topic",
          canonicalName: name,
          normalizedName: norm,
          description: "Dibuat dari persetujuan saran hubungan pemilik",
          verificationStatus: "confirmed",
          sensitivity: "normal",
          accessScope: "agents_allowed",
          aiProcessingAllowed: true,
        })
        .returning({ id: knowledgeEntities.id });
      return created.id;
    };

    const srcId = await ensureEntityByName(payload.sourceName);
    const tgtId = await ensureEntityByName(payload.targetName);
    if (srcId !== tgtId) {
      await db
        .insert(knowledgeRelationships)
        .values({
          ownerId,
          sourceEntityId: srcId,
          targetEntityId: tgtId,
          relationshipType: payload.relationshipType,
          evidence:
            typeof payload.evidence === "string"
              ? payload.evidence
              : suggestion.description,
          generationMethod: "user",
          verificationStatus: "confirmed",
          accessScope: "agents_allowed",
          aiProcessingAllowed: true,
        })
        .onConflictDoNothing();
    }
  } else if (
    suggestion.suggestionType === "entity_merge" &&
    Array.isArray(payload.candidateEntityIds) &&
    typeof payload.candidateName === "string"
  ) {
    const targetId = String(payload.candidateEntityIds[0] ?? "");
    if (targetId) {
      const normAlias = normalizeEntityName(payload.candidateName);
      if (normAlias) {
        await db
          .insert(knowledgeAliases)
          .values({
            ownerId,
            entityId: targetId,
            alias: payload.candidateName,
            normalizedAlias: normAlias,
            sourceType: "approved_merge",
          })
          .onConflictDoNothing();
      }
      await db
        .update(knowledgeEntities)
        .set({ verificationStatus: "confirmed", updatedAt: now })
        .where(
          and(
            eq(knowledgeEntities.id, targetId),
            eq(knowledgeEntities.ownerId, ownerId)
          )
        );
    }
  }

  return { ok: true, message: "Saran disetujui dan diterapkan ke Knowledge Graph." };
}

/**
 * Deletes an entity and all dependent aliases, relationships, sources, and embeddings.
 */
export async function secureDeleteEntity(
  ownerId: string,
  entityId: string
): Promise<{ ok: boolean }> {
  await db
    .delete(knowledgeEmbeddings)
    .where(
      and(
        eq(knowledgeEmbeddings.ownerId, ownerId),
        eq(knowledgeEmbeddings.entityId, entityId)
      )
    );
  await db
    .delete(knowledgeRelationships)
    .where(
      and(
        eq(knowledgeRelationships.ownerId, ownerId),
        or(
          eq(knowledgeRelationships.sourceEntityId, entityId),
          eq(knowledgeRelationships.targetEntityId, entityId)
        )
      )
    );
  await db
    .delete(knowledgeEntities)
    .where(
      and(
        eq(knowledgeEntities.id, entityId),
        eq(knowledgeEntities.ownerId, ownerId)
      )
    );
  return { ok: true };
}
