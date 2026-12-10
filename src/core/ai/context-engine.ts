import { and, asc, desc, eq } from "drizzle-orm";
import { db } from "@/db";
import { externalEvents, projects, tasks } from "@/db/schema";
import { retrieveRelevantMemories } from "@/core/ai/memory-engine";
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
  timezone: string
): Promise<BuiltAIContext> {
  const [projectRows, openTaskRows, memoryResult, githubEvents] =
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
      retrieveRelevantMemories(ownerId, query, 5),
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

  const memoryLines =
    memoryResult.items.length === 0
      ? "None"
      : memoryResult.items
          .map(
            (m) =>
              `- ${m.title}: ${m.content.slice(0, 180)}${m.content.length > 180 ? "..." : ""}`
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
    `Relevant Non-Sensitive Memories (${memoryResult.excludedSensitiveCount} sensitive excluded):\n${memoryLines}`,
    `Recent GitHub Activity (Read-only):\n${githubLines}`,
  ].join("\n\n");

  return {
    promptBlock,
    excludedSensitiveCount: memoryResult.excludedSensitiveCount,
  };
}
