import { and, desc, eq, isNull } from "drizzle-orm";
import { z } from "zod";
import { db } from "@/db";
import {
  goals,
  knowledgeAliases,
  knowledgeEntities,
  knowledgeRelationships,
  knowledgeSources,
  knowledgeSuggestions,
  memories,
  profiles,
  projects,
  tasks,
} from "@/db/schema";
import { checkAtomicAiBudget, runWithAiConcurrencyQueue } from "@/core/ai/budget-manager";
import { GeminiProvider } from "@/core/ai/gemini-provider";
import { getAIConfig } from "@/core/ai/provider";
import { recordAiUsage } from "@/core/ai/usage";
import {
  extractDeterministicEntitiesFromText,
  normalizeEntityName,
  resolveEntityCandidate,
} from "./pure.ts";
import {
  ENTITY_TYPES,
  RELATIONSHIP_TYPES,
  type KnowledgeEntityType,
  type KnowledgeRelationshipType,
} from "./types.ts";

export interface KnowledgeSyncResult {
  entitiesCreated: number;
  entitiesReused: number;
  relationshipsCreated: number;
  suggestionsCreated: number;
}

async function upsertResourceEntity(
  ownerId: string,
  params: {
    entityType: KnowledgeEntityType;
    canonicalName: string;
    description: string;
    linkedResourceType: string;
    linkedResourceId: string;
    sensitivity?: "normal" | "sensitive";
    aiProcessingAllowed?: boolean;
    sourceTitle: string;
  }
): Promise<{ entityId: string; created: boolean }> {
  const [existing] = await db
    .select()
    .from(knowledgeEntities)
    .where(
      and(
        eq(knowledgeEntities.ownerId, ownerId),
        eq(knowledgeEntities.linkedResourceType, params.linkedResourceType),
        eq(knowledgeEntities.linkedResourceId, params.linkedResourceId)
      )
    )
    .limit(1);

  const normalizedName = normalizeEntityName(params.canonicalName) || params.linkedResourceId;

  if (existing) {
    if (
      existing.canonicalName !== params.canonicalName ||
      existing.description !== params.description
    ) {
      await db
        .update(knowledgeEntities)
        .set({
          canonicalName: params.canonicalName,
          normalizedName,
          description: params.description,
          updatedAt: new Date(),
        })
        .where(eq(knowledgeEntities.id, existing.id));
    }
    return { entityId: existing.id, created: false };
  }

  const [inserted] = await db
    .insert(knowledgeEntities)
    .values({
      ownerId,
      entityType: params.entityType,
      canonicalName: params.canonicalName,
      normalizedName,
      description: params.description.slice(0, 400),
      linkedResourceType: params.linkedResourceType,
      linkedResourceId: params.linkedResourceId,
      verificationStatus: "source_backed",
      sensitivity: params.sensitivity ?? "normal",
      accessScope: params.sensitivity === "sensitive" ? "owner" : "agents_allowed",
      aiProcessingAllowed: params.aiProcessingAllowed ?? true,
    })
    .returning({ id: knowledgeEntities.id });

  await db.insert(knowledgeSources).values({
    ownerId,
    entityId: inserted.id,
    sourceType: params.linkedResourceType,
    sourceId: params.linkedResourceId,
    sourceTitle: params.sourceTitle,
    excerpt: params.description.slice(0, 180),
  });

  return { entityId: inserted.id, created: true };
}

async function upsertDeterministicRelationship(
  ownerId: string,
  params: {
    sourceEntityId: string;
    targetEntityId: string;
    relationshipType: KnowledgeRelationshipType;
    evidence: string;
    sourceType: string;
    sourceId: string;
    sourceTitle: string;
  }
): Promise<boolean> {
  if (params.sourceEntityId === params.targetEntityId) return false;

  const [existing] = await db
    .select({ id: knowledgeRelationships.id })
    .from(knowledgeRelationships)
    .where(
      and(
        eq(knowledgeRelationships.ownerId, ownerId),
        eq(knowledgeRelationships.sourceEntityId, params.sourceEntityId),
        eq(knowledgeRelationships.targetEntityId, params.targetEntityId),
        eq(knowledgeRelationships.relationshipType, params.relationshipType)
      )
    )
    .limit(1);

  if (existing) return false;

  const [rel] = await db
    .insert(knowledgeRelationships)
    .values({
      ownerId,
      sourceEntityId: params.sourceEntityId,
      targetEntityId: params.targetEntityId,
      relationshipType: params.relationshipType,
      evidence: params.evidence,
      generationMethod: "deterministic",
      verificationStatus: "source_backed",
      accessScope: "agents_allowed",
      aiProcessingAllowed: true,
    })
    .returning({ id: knowledgeRelationships.id });

  await db.insert(knowledgeSources).values({
    ownerId,
    relationshipId: rel.id,
    sourceType: params.sourceType,
    sourceId: params.sourceId,
    sourceTitle: params.sourceTitle,
    excerpt: params.evidence.slice(0, 180),
  });

  return true;
}

/**
 * Synchronizes entities and deterministic FK/tag relationships from existing
 * projects, tasks, goals, and memories. Zero Gemini calls consumed.
 */
export async function syncDeterministicKnowledgeGraph(
  ownerId: string
): Promise<KnowledgeSyncResult> {
  const [projectRows, taskRows, goalRows, memoryRows, existingEntities, existingAliases] =
    await Promise.all([
      db.select().from(projects).where(eq(projects.ownerId, ownerId)).limit(40),
      db.select().from(tasks).where(eq(tasks.ownerId, ownerId)).limit(60),
      db.select().from(goals).where(eq(goals.ownerId, ownerId)).limit(30),
      db
        .select()
        .from(memories)
        .where(and(eq(memories.ownerId, ownerId), isNull(memories.supersededBy)))
        .orderBy(desc(memories.updatedAt))
        .limit(60),
      db
        .select()
        .from(knowledgeEntities)
        .where(and(eq(knowledgeEntities.ownerId, ownerId), isNull(knowledgeEntities.mergedIntoId))),
      db.select().from(knowledgeAliases).where(eq(knowledgeAliases.ownerId, ownerId)),
    ]);

  let entitiesCreated = 0;
  let entitiesReused = 0;
  let relationshipsCreated = 0;
  let suggestionsCreated = 0;

  const projectEntityMap = new Map<string, string>();
  for (const proj of projectRows) {
    const res = await upsertResourceEntity(ownerId, {
      entityType: "project",
      canonicalName: proj.name,
      description: proj.summary || `Proyek (${proj.status})`,
      linkedResourceType: "project",
      linkedResourceId: proj.id,
      sourceTitle: `Proyek: ${proj.name}`,
    });
    projectEntityMap.set(proj.id, res.entityId);
    if (res.created) entitiesCreated += 1;
    else entitiesReused += 1;
  }

  for (const task of taskRows) {
    const res = await upsertResourceEntity(ownerId, {
      entityType: "task",
      canonicalName: task.title,
      description: task.completed ? "Tugas selesai" : "Tugas aktif",
      linkedResourceType: "task",
      linkedResourceId: task.id,
      sourceTitle: `Tugas: ${task.title}`,
    });
    if (res.created) entitiesCreated += 1;
    else entitiesReused += 1;

    if (task.projectId && projectEntityMap.has(task.projectId)) {
      const createdRel = await upsertDeterministicRelationship(ownerId, {
        sourceEntityId: res.entityId,
        targetEntityId: projectEntityMap.get(task.projectId)!,
        relationshipType: "belongs_to",
        evidence: "Relasi foreign key task.project_id",
        sourceType: "task",
        sourceId: task.id,
        sourceTitle: task.title,
      });
      if (createdRel) relationshipsCreated += 1;
    }
  }

  for (const goal of goalRows) {
    const res = await upsertResourceEntity(ownerId, {
      entityType: "goal",
      canonicalName: goal.title,
      description: goal.description || `Tujuan (${goal.status})`,
      linkedResourceType: "goal",
      linkedResourceId: goal.id,
      sourceTitle: `Tujuan: ${goal.title}`,
    });
    if (res.created) entitiesCreated += 1;
    else entitiesReused += 1;
  }

  const aliasMap = new Map<string, string[]>();
  for (const a of existingAliases) {
    const list = aliasMap.get(a.entityId) ?? [];
    list.push(a.alias);
    aliasMap.set(a.entityId, list);
  }

  const matchPool = existingEntities.map((e) => ({
    id: e.id,
    entityType: e.entityType as KnowledgeEntityType,
    canonicalName: e.canonicalName,
    normalizedName: e.normalizedName,
    linkedResourceId: e.linkedResourceId,
    aliases: aliasMap.get(e.id) ?? [],
  }));

  for (const mem of memoryRows) {
    const extracted = extractDeterministicEntitiesFromText(
      mem.title,
      mem.content,
      mem.tags
    );

    const linkedEntityIds: string[] = [];

    for (const candidate of extracted) {
      const resolution = resolveEntityCandidate(candidate, matchPool);
      if (resolution.kind === "exact_name" || resolution.kind === "exact_resource") {
        linkedEntityIds.push(resolution.matchedId);
        entitiesReused += 1;
      } else if (resolution.kind === "ambiguous_review") {
        await db.insert(knowledgeSuggestions).values({
          ownerId,
          suggestionType: "entity_merge",
          title: `Tinjau entitas serupa: ${candidate.canonicalName}`,
          description: resolution.reason,
          payload: {
            candidateName: candidate.canonicalName,
            entityType: candidate.entityType,
            candidateEntityIds: resolution.candidateIds,
            memoryId: mem.id,
          },
          sourceAgentId: "memory_agent",
          confidenceNote: "Deteksi ambiguitas deterministik",
          status: "pending",
        });
        suggestionsCreated += 1;
      } else {
        const norm = normalizeEntityName(candidate.canonicalName);
        if (!norm) continue;
        const [created] = await db
          .insert(knowledgeEntities)
          .values({
            ownerId,
            entityType: candidate.entityType,
            canonicalName: candidate.canonicalName,
            normalizedName: norm,
            description: candidate.reason,
            verificationStatus: "source_backed",
            sensitivity: mem.isSensitive ? "sensitive" : "normal",
            accessScope: mem.isSensitive ? "owner" : mem.accessScope,
            aiProcessingAllowed: mem.isSensitive ? false : mem.aiProcessingAllowed,
          })
          .returning();

        await db.insert(knowledgeSources).values({
          ownerId,
          entityId: created.id,
          memoryId: mem.id,
          sourceType: "memory",
          sourceId: mem.id,
          sourceTitle: mem.title,
          excerpt: mem.isSensitive ? "[Ingatan sensitif]" : mem.content.slice(0, 160),
        });

        matchPool.push({
          id: created.id,
          entityType: created.entityType as KnowledgeEntityType,
          canonicalName: created.canonicalName,
          normalizedName: created.normalizedName,
          linkedResourceId: created.linkedResourceId,
          aliases: [],
        });
        linkedEntityIds.push(created.id);
        entitiesCreated += 1;
      }
    }

    if (mem.projectId && projectEntityMap.has(mem.projectId)) {
      const projEntityId = projectEntityMap.get(mem.projectId)!;
      for (const entId of linkedEntityIds) {
        const createdRel = await upsertDeterministicRelationship(ownerId, {
          sourceEntityId: entId,
          targetEntityId: projEntityId,
          relationshipType: "related_to",
          evidence: `Terhubung melalui ingatan "${mem.title}" pada proyek`,
          sourceType: "memory",
          sourceId: mem.id,
          sourceTitle: mem.title,
        });
        if (createdRel) relationshipsCreated += 1;
      }
    }
  }

  return {
    entitiesCreated,
    entitiesReused,
    relationshipsCreated,
    suggestionsCreated,
  };
}

const GeminiExtractionSchema = z.object({
  entities: z
    .array(
      z.object({
        name: z.string().min(2).max(80),
        entityType: z.enum(ENTITY_TYPES),
        description: z.string().max(200),
      })
    )
    .max(5),
  relationships: z
    .array(
      z.object({
        sourceName: z.string().min(2).max(80),
        targetName: z.string().min(2).max(80),
        relationshipType: z.enum(RELATIONSHIP_TYPES),
        evidence: z.string().max(180),
      })
    )
    .max(5),
});

/**
 * Optional Gemini-assisted entity/relationship suggestion for a single non-sensitive memory.
 * Strictly gated by aiProcessingAllowed, AI Budget Manager, and Zod validation.
 * Never auto-confirms AI output; saves results as pending suggestions.
 */
export async function suggestKnowledgeFromMemoryWithGemini(
  ownerId: string,
  memoryId: string
): Promise<{ ok: boolean; suggestionsAdded: number; message: string }> {
  const [mem] = await db
    .select()
    .from(memories)
    .where(and(eq(memories.id, memoryId), eq(memories.ownerId, ownerId)))
    .limit(1);

  if (!mem) {
    return { ok: false, suggestionsAdded: 0, message: "Ingatan tidak ditemukan." };
  }
  if (mem.isSensitive || !mem.aiProcessingAllowed) {
    return {
      ok: false,
      suggestionsAdded: 0,
      message: "Ingatan sensitif atau dibatasi tidak boleh dikirim ke AI eksternal.",
    };
  }

  const [profile] = await db
    .select()
    .from(profiles)
    .where(eq(profiles.id, ownerId))
    .limit(1);

  if (!profile) {
    return { ok: false, suggestionsAdded: 0, message: "Profil pemilik tidak ditemukan." };
  }

  const config = getAIConfig(profile.aiDailyLimit);
  const provider = new GeminiProvider(config.model);
  if (!provider.isConfigured()) {
    return { ok: false, suggestionsAdded: 0, message: "Provider Gemini belum dikonfigurasi." };
  }

  const budget = await checkAtomicAiBudget({
    profile,
    callerMode: "manual",
  });
  if (!budget.allowed) {
    return { ok: false, suggestionsAdded: 0, message: budget.reason };
  }

  const response = await runWithAiConcurrencyQueue(config.maxConcurrentRequests, () =>
    provider.generate({
      system:
        "Ekstrak maksimal 5 entitas dan 5 hubungan yang terbukti langsung dalam teks berikut. Jawab HANYA JSON valid dengan format {\"entities\":[{\"name\":\"...\",\"entityType\":\"...\",\"description\":\"...\"}],\"relationships\":[{\"sourceName\":\"...\",\"targetName\":\"...\",\"relationshipType\":\"...\",\"evidence\":\"...\"}]}. Jangan mengarang informasi.",
      messages: [
        {
          role: "user",
          content: `Judul: ${mem.title}\nIsi: ${mem.content.slice(0, 800)}`,
        },
      ],
      tools: {},
      maxSteps: 1,
      maxOutputTokens: 500,
    })
  );

  await recordAiUsage({
    ownerId,
    provider: "gemini",
    route: "knowledge_extraction",
    model: config.model,
    status: "ok",
    inputTokens: response.inputTokens,
    outputTokens: response.outputTokens,
    totalTokens: response.totalTokens,
    requestCount: response.attempts,
    agentId: "memory_agent",
    executionMode: "manual",
  });

  const jsonMatch = response.text.match(/\{[\s\S]*\}/);
  if (!jsonMatch) {
    return { ok: false, suggestionsAdded: 0, message: "Keluaran AI tidak berbentuk JSON valid." };
  }

  let parsedJson: unknown;
  try {
    parsedJson = JSON.parse(jsonMatch[0]);
  } catch {
    return { ok: false, suggestionsAdded: 0, message: "Gagal mem-parsing JSON saran pengetahuan." };
  }

  const parsed = GeminiExtractionSchema.safeParse(parsedJson);
  if (!parsed.success) {
    return { ok: false, suggestionsAdded: 0, message: "Struktur saran AI gagal validasi skema." };
  }

  let suggestionsAdded = 0;
  for (const rel of parsed.data.relationships) {
    await db.insert(knowledgeSuggestions).values({
      ownerId,
      suggestionType: "new_relationship",
      title: `${rel.sourceName} → ${rel.targetName}`,
      description: rel.evidence,
      payload: {
        ...rel,
        memoryId: mem.id,
      },
      sourceAgentId: "memory_agent",
      confidenceNote: `Saran Gemini (${config.model}) — perlu konfirmasi pemilik`,
      status: "pending",
    });
    suggestionsAdded += 1;
  }

  return {
    ok: true,
    suggestionsAdded,
    message: `${suggestionsAdded} saran hubungan ditambahkan untuk ditinjau.`,
  };
}
