import { and, desc, eq, isNull } from "drizzle-orm";
import { db } from "@/db";
import {
  knowledgeAliases,
  knowledgeEntities,
  knowledgeRelationships,
  knowledgeSources,
  knowledgeSuggestions,
  memories,
} from "@/db/schema";
import {
  MAX_GRAPH_NODES_PER_QUERY,
  MAX_GRAPH_RENDER_NODES,
  MAX_GRAPH_TRAVERSAL_DEPTH,
  isAgentAllowedForKnowledgeCandidate,
  isTemporallyActive,
  rankHybridKnowledgeResults,
  sanitizeUntrustedKnowledgeText,
} from "./pure.ts";
import {
  type HybridRetrievalCandidate,
  type KnowledgeEntityType,
  type KnowledgeRelationshipType,
  type KnowledgeVerificationStatus,
  type MemoryType,
  type RankedKnowledgeResult,
} from "./types.ts";

export interface HybridRetrievalOptions {
  agentId?: string | null;
  forExternalAi?: boolean;
  limit?: number;
  memoryTypeFilter?: MemoryType | null;
  includeOutdated?: boolean;
}

export interface HybridRetrievalOutput {
  results: RankedKnowledgeResult[];
  excludedSensitiveCount: number;
  excludedPermissionCount: number;
  sourcesUsed: Array<{ id: string; label: string; kind: "memory" | "entity" }>;
}

/**
 * Hybrid Retrieval Engine combining keyword/full-text matching, exact entity/alias matching,
 * bounded graph traversal (depth <= 2), verification status, and recency.
 */
export async function retrieveHybridKnowledge(
  ownerId: string,
  query: string,
  options: HybridRetrievalOptions = {}
): Promise<HybridRetrievalOutput> {
  const forExternalAi = options.forExternalAi ?? true;
  const limit = Math.min(options.limit ?? 8, MAX_GRAPH_NODES_PER_QUERY);
  const now = new Date();

  const [memoryRows, entityRows, aliasRows, relationshipRows] = await Promise.all([
    db
      .select()
      .from(memories)
      .where(eq(memories.ownerId, ownerId))
      .orderBy(desc(memories.updatedAt))
      .limit(80),
    db
      .select()
      .from(knowledgeEntities)
      .where(and(eq(knowledgeEntities.ownerId, ownerId), isNull(knowledgeEntities.mergedIntoId)))
      .orderBy(desc(knowledgeEntities.updatedAt))
      .limit(80),
    db.select().from(knowledgeAliases).where(eq(knowledgeAliases.ownerId, ownerId)),
    db
      .select()
      .from(knowledgeRelationships)
      .where(eq(knowledgeRelationships.ownerId, ownerId))
      .limit(160),
  ]);

  const aliasesByEntity = new Map<string, string[]>();
  for (const a of aliasRows) {
    const arr = aliasesByEntity.get(a.entityId) ?? [];
    arr.push(a.alias);
    aliasesByEntity.set(a.entityId, arr);
  }

  let excludedSensitiveCount = 0;
  let excludedPermissionCount = 0;
  const candidates: HybridRetrievalCandidate[] = [];

  for (const m of memoryRows) {
    if (options.memoryTypeFilter && m.memoryType !== options.memoryTypeFilter) continue;
    if (
      !options.includeOutdated &&
      !isTemporallyActive(
        {
          validFrom: m.validFrom,
          validUntil: m.validUntil,
          supersededBy: m.supersededBy,
          verificationStatus: m.verificationStatus as KnowledgeVerificationStatus,
        },
        now
      )
    ) {
      continue;
    }
    if (m.isSensitive) {
      if (forExternalAi) {
        excludedSensitiveCount += 1;
        continue;
      }
    }

    const allowed = isAgentAllowedForKnowledgeCandidate(
      options.agentId,
      {
        memoryType: m.memoryType as MemoryType,
        sensitivity: m.isSensitive ? "sensitive" : "normal",
        accessScope: m.accessScope,
        aiProcessingAllowed: m.aiProcessingAllowed,
      },
      forExternalAi
    );
    if (!allowed) {
      excludedPermissionCount += 1;
      continue;
    }

    candidates.push({
      id: m.id,
      kind: "memory",
      title: m.title,
      content: forExternalAi ? sanitizeUntrustedKnowledgeText(m.content, 240) : m.content,
      memoryType: m.memoryType as MemoryType,
      tags: m.tags,
      verificationStatus: m.verificationStatus as KnowledgeVerificationStatus,
      sensitivity: m.isSensitive ? "sensitive" : "normal",
      accessScope: m.accessScope as "owner" | "agents_allowed" | "restricted",
      aiProcessingAllowed: m.aiProcessingAllowed,
      sourceLabel: `${m.source} (${m.provenance})`,
      updatedAt: m.updatedAt,
      validFrom: m.validFrom,
      validUntil: m.validUntil,
      supersededBy: m.supersededBy,
      graphDistance: 0,
    });
  }

  const entityMap = new Map(entityRows.map((e) => [e.id, e]));
  const entityCandidates: HybridRetrievalCandidate[] = [];

  for (const e of entityRows) {
    if (e.sensitivity === "sensitive" && forExternalAi) {
      excludedSensitiveCount += 1;
      continue;
    }
    const allowed = isAgentAllowedForKnowledgeCandidate(
      options.agentId,
      {
        entityType: e.entityType as KnowledgeEntityType,
        sensitivity: e.sensitivity as "normal" | "sensitive",
        accessScope: e.accessScope,
        aiProcessingAllowed: e.aiProcessingAllowed,
      },
      forExternalAi
    );
    if (!allowed) {
      excludedPermissionCount += 1;
      continue;
    }

    entityCandidates.push({
      id: e.id,
      kind: "entity",
      title: e.canonicalName,
      content: forExternalAi
        ? sanitizeUntrustedKnowledgeText(e.description, 200)
        : e.description,
      entityType: e.entityType as KnowledgeEntityType,
      tags: [],
      aliases: aliasesByEntity.get(e.id) ?? [],
      verificationStatus: e.verificationStatus as KnowledgeVerificationStatus,
      sensitivity: e.sensitivity as "normal" | "sensitive",
      accessScope: e.accessScope as "owner" | "agents_allowed" | "restricted",
      aiProcessingAllowed: e.aiProcessingAllowed,
      sourceLabel: e.linkedResourceType
        ? `Entitas ${e.linkedResourceType}`
        : "Knowledge Graph",
      updatedAt: e.updatedAt,
      graphDistance: 0,
    });
  }

  // Initial ranking to locate seed entities for bounded graph traversal (depth <= 2)
  const initialEntityRank = rankHybridKnowledgeResults(entityCandidates, query, now, 5);
  const visitedDistances = new Map<string, number>();
  const queue: Array<{ id: string; depth: number }> = [];

  for (const hit of initialEntityRank) {
    if (hit.score >= 2.0) {
      visitedDistances.set(hit.candidate.id, 0);
      queue.push({ id: hit.candidate.id, depth: 0 });
    }
  }

  const activeRels = relationshipRows.filter((r) =>
    isTemporallyActive(
      {
        validFrom: r.validFrom,
        validUntil: r.validUntil,
        supersededBy: r.supersededBy,
        verificationStatus: r.verificationStatus as KnowledgeVerificationStatus,
      },
      now
    )
  );

  while (queue.length > 0 && visitedDistances.size < MAX_GRAPH_NODES_PER_QUERY) {
    const current = queue.shift()!;
    if (current.depth >= MAX_GRAPH_TRAVERSAL_DEPTH) continue;

    for (const rel of activeRels) {
      const neighborId =
        rel.sourceEntityId === current.id
          ? rel.targetEntityId
          : rel.targetEntityId === current.id
            ? rel.sourceEntityId
            : null;
      if (!neighborId || visitedDistances.has(neighborId)) continue;
      const neighbor = entityMap.get(neighborId);
      if (!neighbor) continue;

      const allowed = isAgentAllowedForKnowledgeCandidate(
        options.agentId,
        {
          entityType: neighbor.entityType as KnowledgeEntityType,
          sensitivity: neighbor.sensitivity as "normal" | "sensitive",
          accessScope: neighbor.accessScope,
          aiProcessingAllowed: neighbor.aiProcessingAllowed,
        },
        forExternalAi
      );
      if (!allowed) continue;

      const nextDepth = current.depth + 1;
      visitedDistances.set(neighborId, nextDepth);
      queue.push({ id: neighborId, depth: nextDepth });
    }
  }

  for (const ec of entityCandidates) {
    const dist = visitedDistances.get(ec.id);
    if (dist !== undefined) {
      ec.graphDistance = dist;
    }
    candidates.push(ec);
  }

  const ranked = rankHybridKnowledgeResults(candidates, query, now, limit);
  const sourcesUsed = ranked.map((r) => ({
    id: r.candidate.id,
    label: `${r.candidate.title} [${r.candidate.sourceLabel}]`,
    kind: r.candidate.kind,
  }));

  return {
    results: ranked,
    excludedSensitiveCount,
    excludedPermissionCount,
    sourcesUsed,
  };
}

export interface KnowledgeGraphNodeView {
  id: string;
  label: string;
  entityType: KnowledgeEntityType;
  description: string;
  verificationStatus: KnowledgeVerificationStatus;
  sensitivity: "normal" | "sensitive";
  aliases: string[];
  sourceSummary: string;
  updatedAtIso: string;
}

export interface KnowledgeGraphEdgeView {
  id: string;
  sourceId: string;
  targetId: string;
  relationshipType: KnowledgeRelationshipType;
  evidence: string;
  verificationStatus: KnowledgeVerificationStatus;
  generationMethod: string;
}

export interface KnowledgeSuggestionView {
  id: string;
  suggestionType: string;
  title: string;
  description: string;
  confidenceNote: string;
  sourceAgentId: string | null;
  status: string;
}

export async function getKnowledgeWorkspaceSnapshot(ownerId: string): Promise<{
  nodes: KnowledgeGraphNodeView[];
  edges: KnowledgeGraphEdgeView[];
  suggestions: KnowledgeSuggestionView[];
}> {
  const [entityRows, aliasRows, relRows, sourceRows, suggestionRows] =
    await Promise.all([
      db
        .select()
        .from(knowledgeEntities)
        .where(
          and(
            eq(knowledgeEntities.ownerId, ownerId),
            isNull(knowledgeEntities.mergedIntoId)
          )
        )
        .orderBy(desc(knowledgeEntities.updatedAt))
        .limit(MAX_GRAPH_RENDER_NODES),
      db.select().from(knowledgeAliases).where(eq(knowledgeAliases.ownerId, ownerId)),
      db
        .select()
        .from(knowledgeRelationships)
        .where(
          and(
            eq(knowledgeRelationships.ownerId, ownerId),
            isNull(knowledgeRelationships.supersededBy)
          )
        )
        .limit(80),
      db
        .select()
        .from(knowledgeSources)
        .where(eq(knowledgeSources.ownerId, ownerId))
        .limit(120),
      db
        .select()
        .from(knowledgeSuggestions)
        .where(
          and(
            eq(knowledgeSuggestions.ownerId, ownerId),
            eq(knowledgeSuggestions.status, "pending")
          )
        )
        .orderBy(desc(knowledgeSuggestions.createdAt))
        .limit(20),
    ]);

  const aliasMap = new Map<string, string[]>();
  for (const a of aliasRows) {
    const arr = aliasMap.get(a.entityId) ?? [];
    arr.push(a.alias);
    aliasMap.set(a.entityId, arr);
  }

  const sourceMap = new Map<string, string>();
  for (const s of sourceRows) {
    if (s.entityId && !sourceMap.has(s.entityId)) {
      sourceMap.set(s.entityId, s.sourceTitle);
    }
  }

  const nodeIdSet = new Set(entityRows.map((e) => e.id));

  const nodes: KnowledgeGraphNodeView[] = entityRows.map((e) => ({
    id: e.id,
    label: e.canonicalName,
    entityType: e.entityType as KnowledgeEntityType,
    description: e.description,
    verificationStatus: e.verificationStatus as KnowledgeVerificationStatus,
    sensitivity: e.sensitivity as "normal" | "sensitive",
    aliases: aliasMap.get(e.id) ?? [],
    sourceSummary: sourceMap.get(e.id) ?? e.linkedResourceType ?? "Knowledge Graph",
    updatedAtIso: e.updatedAt.toISOString(),
  }));

  const edges: KnowledgeGraphEdgeView[] = relRows
    .filter((r) => nodeIdSet.has(r.sourceEntityId) && nodeIdSet.has(r.targetEntityId))
    .map((r) => ({
      id: r.id,
      sourceId: r.sourceEntityId,
      targetId: r.targetEntityId,
      relationshipType: r.relationshipType as KnowledgeRelationshipType,
      evidence: r.evidence,
      verificationStatus: r.verificationStatus as KnowledgeVerificationStatus,
      generationMethod: r.generationMethod,
    }));

  const suggestions: KnowledgeSuggestionView[] = suggestionRows.map((s) => ({
    id: s.id,
    suggestionType: s.suggestionType,
    title: s.title,
    description: s.description,
    confidenceNote: s.confidenceNote,
    sourceAgentId: s.sourceAgentId,
    status: s.status,
  }));

  return { nodes, edges, suggestions };
}
