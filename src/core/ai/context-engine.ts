import { and, asc, desc, eq } from "drizzle-orm";
import { db } from "@/db";
import { externalEvents, projects, tasks } from "@/db/schema";
import { retrieveAgentKnowledgeContext } from "@/core/ai/memory-engine";
import { getDueThreshold } from "@/lib/workspace/queries";

export interface BuiltAIContext {
  promptBlock: string;
  excludedSensitiveCount: number;
}

/**
 * Builds minimal, relevant personal context for Gemini to minimize token usage
 * and avoid sending unnecessary personal information.
 */
export async function buildRelevantContext(
  ownerId: string,
  query: string,
  timezone: string,
  agentId: string | null = null
): Promise<BuiltAIContext> {
  const [projectRows, openTaskRows, knowledgeResult, githubEvents] =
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
        .limit(6),
      db
        .select({
          id: tasks.id,
          title: tasks.title,
          projectId: tasks.projectId,
          isPriority: tasks.isPriority,
          dueAt: tasks.dueAt,
        })
        .from(tasks)
        .where(eq(tasks.ownerId, ownerId))
        .orderBy(asc(tasks.completed), desc(tasks.isPriority), asc(tasks.dueAt))
        .limit(10),
      retrieveAgentKnowledgeContext(ownerId, query, agentId, 6),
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
        .limit(6),
    ]);

  const projectMap = new Map(projectRows.map((p) => [p.id, p.name]));

  const projectsLine =
    projectRows.length === 0
      ? "None"
      : projectRows.map((p) => `${p.name} [${p.status}]`).join("; ");

  const tasksLines =
    openTaskRows.length === 0
      ? "None"
      : openTaskRows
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

  const githubLines =
    githubEvents.length === 0
      ? "None synced"
      : githubEvents
          .map(
            (e) =>
              `- [${e.eventType}] ${e.repoFullName ?? "repo"}: ${e.title} (${e.summary})`
          )
          .join("\n");

  const promptBlock = [
    `Owner timezone: ${timezone}`,
    `Active/Recent Projects: ${projectsLine}`,
    `Open Tasks:\n${tasksLines}`,
    `Relevant Knowledge & Non-Sensitive Memories (${knowledgeResult.excludedSensitiveCount} sensitive excluded, ${knowledgeResult.excludedPermissionCount} permission-restricted):\n${knowledgeLines}`,
    `Recent GitHub Activity (Read-only):\n${githubLines}`,
  ].join("\n\n");

  return {
    promptBlock,
    excludedSensitiveCount: knowledgeResult.excludedSensitiveCount,
  };
}
