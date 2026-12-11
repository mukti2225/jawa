import { and, asc, desc, eq, isNull } from "drizzle-orm";
import { db } from "@/db";
import { externalEvents, goals, memories, projects, tasks } from "@/db/schema";
import { retrieveAgentKnowledgeContext } from "@/core/ai/memory-engine";
import {
  deduplicateAndDetectContradictions,
  selectScopedContextItems,
  type ContextTrace,
} from "@/core/ai/intelligence-pure";
import { getDueThreshold } from "@/lib/workspace/queries";

export interface BuiltAIContext {
  promptBlock: string;
  excludedSensitiveCount: number;
  contextTrace: ContextTrace;
  scopedProjectNames: string[];
  allProjectNames: string[];
}

const contextCache = new Map<string, { at: number; value: BuiltAIContext }>();
const sessionStyleHints = new Map<string, string>();
const CONTEXT_CACHE_TTL_MS = 20_000;

export function invalidateOwnerContextCache(ownerId: string): void {
  for (const key of contextCache.keys()) {
    if (key.startsWith(`${ownerId}:`)) {
      contextCache.delete(key);
    }
  }
}

export function setOwnerSessionStyleHint(ownerId: string, hint: string): void {
  sessionStyleHints.set(ownerId, hint);
  invalidateOwnerContextCache(ownerId);
}

export function getOwnerSessionStyleHint(ownerId: string): string | null {
  return sessionStyleHints.get(ownerId) ?? null;
}

/**
 * Builds minimal, project-scoped personal context for Gemini to minimize token usage,
 * prevent cross-project bleed, and avoid sending unnecessary personal information.
 */
export async function buildRelevantContext(
  ownerId: string,
  query: string,
  timezone: string,
  agentId: string | null = null
): Promise<BuiltAIContext> {
  const cacheKey = `${ownerId}:${agentId ?? "default"}:${query.trim().toLowerCase().slice(0, 80)}`;
  const cached = contextCache.get(cacheKey);
  if (cached && Date.now() - cached.at < CONTEXT_CACHE_TTL_MS) {
    return cached.value;
  }

  const [projectRows, openTaskRows, knowledgeResult, prefDecisionRows, activeGoalRows, githubEvents] =
    await Promise.all([
      db
        .select({
          id: projects.id,
          name: projects.name,
          status: projects.status,
        })
        .from(projects)
        .where(eq(projects.ownerId, ownerId))
        .orderBy(desc(projects.updatedAt))
        .limit(8),
      db
        .select({
          id: tasks.id,
          title: tasks.title,
          projectId: tasks.projectId,
          isPriority: tasks.isPriority,
          dueAt: tasks.dueAt,
          completed: tasks.completed,
        })
        .from(tasks)
        .where(eq(tasks.ownerId, ownerId))
        .orderBy(asc(tasks.completed), desc(tasks.isPriority), asc(tasks.dueAt))
        .limit(16),
      retrieveAgentKnowledgeContext(ownerId, query, agentId, 6),
      db
        .select({
          id: memories.id,
          title: memories.title,
          content: memories.content,
          memoryType: memories.memoryType,
          verificationStatus: memories.verificationStatus,
          updatedAt: memories.updatedAt,
        })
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
        .limit(12),
      db
        .select({
          title: goals.title,
          status: goals.status,
          progressPercent: goals.progressPercent,
        })
        .from(goals)
        .where(and(eq(goals.ownerId, ownerId), eq(goals.status, "active")))
        .limit(4),
      db
        .select({
          repoFullName: externalEvents.repoFullName,
          eventType: externalEvents.eventType,
          title: externalEvents.title,
          summary: externalEvents.summary,
        })
        .from(externalEvents)
        .where(
          and(
            eq(externalEvents.ownerId, ownerId),
            eq(externalEvents.provider, "github")
          )
        )
        .orderBy(desc(externalEvents.occurredAt))
        .limit(4),
    ]);

  const scoped = selectScopedContextItems({
    query,
    projects: projectRows,
    tasks: openTaskRows,
    maxProjects: 4,
    maxTasks: 8,
  });

  const { deduplicated: dedupPrefDecisions, contradictions } =
    deduplicateAndDetectContradictions(
      prefDecisionRows
        .filter(
          (m) => m.memoryType === "preference" || m.memoryType === "decision"
        )
        .map((m) => ({
          id: m.id,
          title: m.title,
          content: m.content,
          memoryType: m.memoryType,
          verificationStatus: m.verificationStatus,
          updatedAtMs: m.updatedAt.getTime(),
        }))
    );

  const preferences = dedupPrefDecisions
    .filter((m) => m.memoryType === "preference")
    .slice(0, 3);
  const confirmedDecisions = dedupPrefDecisions
    .filter((m) => m.memoryType === "decision")
    .slice(0, 3);

  const projectMap = new Map(projectRows.map((p) => [p.id, p.name]));

  const projectsLine =
    scoped.selectedProjects.length === 0
      ? "None"
      : scoped.selectedProjects
          .map((p) => `${p.name} [${p.status}]`)
          .join("; ");

  const tasksLines =
    scoped.selectedTasks.length === 0
      ? "None"
      : scoped.selectedTasks
          .map((t) => {
            const due = getDueThreshold(t.dueAt);
            const proj = t.projectId ? projectMap.get(t.projectId) : null;
            return `- ${t.title} (id:${t.id}${proj ? `, project:${proj}` : ""}, due:${due.label}${t.isPriority ? ", priority" : ""})`;
          })
          .join("\n");

  const knowledgeLines =
    knowledgeResult.results.length === 0
      ? "None"
      : knowledgeResult.results
          .map(
            (r) =>
              `- [${r.candidate.kind}:${r.candidate.verificationStatus}] ${r.candidate.title}: ${r.candidate.content.slice(0, 180)}${r.candidate.content.length > 180 ? "..." : ""} (Sumber: ${r.candidate.sourceLabel})`
          )
          .join("\n");

  const prefLines =
    preferences.length === 0
      ? "None"
      : preferences
          .map((p) => `- ${p.title}: ${p.content.slice(0, 140)}`)
          .join("\n");

  const decisionLines =
    confirmedDecisions.length === 0
      ? "None"
      : confirmedDecisions
          .map((d) => `- ${d.title}: ${d.content.slice(0, 140)}`)
          .join("\n");

  const goalsLine =
    activeGoalRows.length === 0
      ? "None"
      : activeGoalRows
          .map((g) => `${g.title} (${g.progressPercent}%)`)
          .join("; ");

  const githubLines =
    githubEvents.length === 0
      ? "None synced"
      : githubEvents
          .map(
            (e) =>
              `- [${e.eventType}] ${e.repoFullName ?? "repo"}: ${e.title} (${e.summary})`
          )
          .join("\n");

  const styleHint = getOwnerSessionStyleHint(ownerId);

  const promptBlock = [
    `Owner timezone: ${timezone}`,
    styleHint ? `Session Response Adjustment: ${styleHint}` : "",
    `Active/Scoped Projects: ${projectsLine}`,
    `Active Goals: ${goalsLine}`,
    `Open Tasks:\n${tasksLines}`,
    `Owner Preferences:\n${prefLines}`,
    `Confirmed Decisions:\n${decisionLines}`,
    `Relevant Knowledge & Non-Sensitive Memories (${knowledgeResult.excludedSensitiveCount} sensitive excluded, ${knowledgeResult.excludedPermissionCount} permission-restricted):\n${knowledgeLines}`,
    `Recent GitHub Activity (Read-only):\n${githubLines}`,
  ]
    .filter(Boolean)
    .join("\n\n");

  const built: BuiltAIContext = {
    promptBlock,
    excludedSensitiveCount: knowledgeResult.excludedSensitiveCount,
    scopedProjectNames: scoped.matchedProjects.map((p) => p.name),
    allProjectNames: projectRows.map((p) => p.name),
    contextTrace: {
      scopedProjectNames: scoped.matchedProjects.map((p) => p.name),
      selectedProjectCount: scoped.selectedProjects.length,
      selectedTaskCount: scoped.selectedTasks.length,
      selectedMemoryCount: knowledgeResult.results.length,
      confirmedDecisionCount: confirmedDecisions.length,
      preferenceCount: preferences.length,
      excludedSensitiveCount: knowledgeResult.excludedSensitiveCount,
      excludedPermissionCount: knowledgeResult.excludedPermissionCount,
      contradictionCount: contradictions.length,
    },
  };

  contextCache.set(cacheKey, { at: Date.now(), value: built });
  return built;
}
