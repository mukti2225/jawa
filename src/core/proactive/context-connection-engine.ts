import { and, desc, eq } from "drizzle-orm";
import { db } from "@/db";
import {
  externalEvents,
  goalRelationships,
  goals,
  intelligenceInsights,
  memories,
  projects,
  tasks,
} from "@/db/schema";
import type { ContextConnection } from "./types.ts";

const STOPWORDS = new Set([
  "the",
  "and",
  "for",
  "with",
  "this",
  "that",
  "from",
  "into",
  "your",
  "task",
  "project",
  "review",
  "check",
  "update",
  "work",
  "plan",
  "daily",
]);

function extractKeywords(text: string): string[] {
  return Array.from(
    new Set(
      text
        .toLowerCase()
        .replace(/[^a-z0-9\s_-]/g, " ")
        .split(/\s+/)
        .filter((w) => w.length >= 4 && !STOPWORDS.has(w))
    )
  );
}

export interface ConnectionSnapshot {
  projects: { id: string; name: string; summary: string }[];
  tasks: {
    id: string;
    title: string;
    projectId: string | null;
    dueAt: Date | null;
    completed: boolean;
  }[];
  memories: {
    id: string;
    title: string;
    tags: string[];
    projectId: string | null;
    isSensitive: boolean;
  }[];
  goals: { id: string; title: string }[];
  goalLinks: { goalId: string; targetType: string; targetId: string }[];
  calendarEvents: { id: string; title: string; occurredAt: Date }[];
  githubEvents: {
    id: string;
    title: string;
    repoFullName: string | null;
    occurredAt: Date;
  }[];
  insights: { id: string; title: string; source: string }[];
}

/**
 * Pure deterministic context connection discovery.
 * Uses explicit IDs, shared tags, normalized keywords, and temporal proximity.
 * Never fabricates relationships; every connection includes an explainable reason.
 */
export function discoverContextConnectionsPure(
  input: ConnectionSnapshot
): ContextConnection[] {
  const connections: ContextConnection[] = [];
  const projectMap = new Map(input.projects.map((p) => [p.id, p]));
  const goalMap = new Map(input.goals.map((g) => [g.id, g]));

  // 1. Explicit Goal -> Project / Task links
  for (const link of input.goalLinks) {
    const goal = goalMap.get(link.goalId);
    if (!goal) continue;
    if (link.targetType === "project") {
      const proj = projectMap.get(link.targetId);
      if (proj) {
        connections.push({
          sourceType: "goal",
          sourceId: goal.id,
          sourceTitle: goal.title,
          targetType: "project",
          targetId: proj.id,
          targetTitle: proj.name,
          reason: `Explicitly linked project "${proj.name}" supports goal "${goal.title}".`,
          matchType: "explicit_link",
          strength: 95,
        });
      }
    }
  }

  // 2. Explicit Memory -> Project links
  for (const mem of input.memories) {
    if (mem.projectId) {
      const proj = projectMap.get(mem.projectId);
      if (proj) {
        connections.push({
          sourceType: "memory",
          sourceId: mem.id,
          sourceTitle: mem.title,
          targetType: "project",
          targetId: proj.id,
          targetTitle: proj.name,
          reason: `Memory "${mem.title}" is explicitly linked to project "${proj.name}".`,
          matchType: "explicit_link",
          strength: 90,
        });
      }
    }
  }

  // 3. Keyword overlap between Projects and GitHub / Calendar / Memories
  for (const proj of input.projects) {
    const projKeywords = extractKeywords(`${proj.name} ${proj.summary}`);
    if (projKeywords.length === 0) continue;

    for (const gh of input.githubEvents) {
      const ghKeywords = extractKeywords(
        `${gh.repoFullName ?? ""} ${gh.title}`
      );
      const shared = projKeywords.filter((k) => ghKeywords.includes(k));
      if (shared.length > 0) {
        connections.push({
          sourceType: "project",
          sourceId: proj.id,
          sourceTitle: proj.name,
          targetType: "github",
          targetId: gh.id,
          targetTitle: gh.title,
          reason: `Shared keyword(s) (${shared.join(", ")}) between project "${proj.name}" and GitHub activity "${gh.title}".`,
          matchType: "keyword_overlap",
          strength: Math.min(85, 55 + shared.length * 15),
        });
      }
    }

    for (const cal of input.calendarEvents) {
      const calKeywords = extractKeywords(cal.title);
      const shared = projKeywords.filter((k) => calKeywords.includes(k));
      if (shared.length > 0) {
        connections.push({
          sourceType: "project",
          sourceId: proj.id,
          sourceTitle: proj.name,
          targetType: "calendar",
          targetId: cal.id,
          targetTitle: cal.title,
          reason: `Shared keyword(s) (${shared.join(", ")}) between project "${proj.name}" and calendar event "${cal.title}".`,
          matchType: "keyword_overlap",
          strength: Math.min(85, 55 + shared.length * 15),
        });
      }
    }
  }

  // 4. Temporal proximity: open tasks due within 48h of upcoming calendar events
  for (const task of input.tasks) {
    if (task.completed || !task.dueAt) continue;
    for (const cal of input.calendarEvents) {
      const diffHours =
        Math.abs(cal.occurredAt.getTime() - task.dueAt.getTime()) / 3600_000;
      if (diffHours <= 24) {
        connections.push({
          sourceType: "task",
          sourceId: task.id,
          sourceTitle: task.title,
          targetType: "calendar",
          targetId: cal.id,
          targetTitle: cal.title,
          reason: `Task "${task.title}" is due within ${Math.round(diffHours)}h of calendar event "${cal.title}".`,
          matchType: "temporal_proximity",
          strength: 70,
        });
      }
    }
  }

  // 5. Shared tags across memories
  for (let i = 0; i < input.memories.length; i++) {
    const a = input.memories[i];
    if (a.tags.length === 0) continue;
    for (let j = i + 1; j < input.memories.length; j++) {
      const b = input.memories[j];
      const sharedTags = a.tags.filter((t) => b.tags.includes(t));
      if (sharedTags.length > 0) {
        connections.push({
          sourceType: "memory",
          sourceId: a.id,
          sourceTitle: a.title,
          targetType: "memory",
          targetId: b.id,
          targetTitle: b.title,
          reason: `Memories "${a.title}" and "${b.title}" share tag(s): ${sharedTags.join(", ")}.`,
          matchType: "shared_tag",
          strength: 65,
        });
      }
    }
  }

  return connections.sort((a, b) => b.strength - a.strength).slice(0, 25);
}

export async function discoverContextConnections(
  ownerId: string
): Promise<ContextConnection[]> {
  const [
    projectRows,
    taskRows,
    memoryRows,
    goalRows,
    linkRows,
    calRows,
    ghRows,
    insightRows,
  ] = await Promise.all([
    db.select().from(projects).where(eq(projects.ownerId, ownerId)).limit(25),
    db.select().from(tasks).where(eq(tasks.ownerId, ownerId)).limit(50),
    db.select().from(memories).where(eq(memories.ownerId, ownerId)).limit(40),
    db.select().from(goals).where(eq(goals.ownerId, ownerId)).limit(20),
    db
      .select()
      .from(goalRelationships)
      .where(eq(goalRelationships.ownerId, ownerId))
      .limit(50),
    db
      .select()
      .from(externalEvents)
      .where(
        and(
          eq(externalEvents.ownerId, ownerId),
          eq(externalEvents.provider, "google_calendar")
        )
      )
      .orderBy(desc(externalEvents.occurredAt))
      .limit(15),
    db
      .select()
      .from(externalEvents)
      .where(
        and(
          eq(externalEvents.ownerId, ownerId),
          eq(externalEvents.provider, "github")
        )
      )
      .orderBy(desc(externalEvents.occurredAt))
      .limit(15),
    db
      .select()
      .from(intelligenceInsights)
      .where(eq(intelligenceInsights.ownerId, ownerId))
      .limit(15),
  ]);

  return discoverContextConnectionsPure({
    projects: projectRows.map((p) => ({
      id: p.id,
      name: p.name,
      summary: p.summary,
    })),
    tasks: taskRows.map((t) => ({
      id: t.id,
      title: t.title,
      projectId: t.projectId,
      dueAt: t.dueAt,
      completed: t.completed,
    })),
    memories: memoryRows.map((m) => ({
      id: m.id,
      title: m.title,
      tags: m.tags,
      projectId: m.projectId,
      isSensitive: m.isSensitive,
    })),
    goals: goalRows.map((g) => ({ id: g.id, title: g.title })),
    goalLinks: linkRows.map((l) => ({
      goalId: l.goalId,
      targetType: l.targetType,
      targetId: l.targetId,
    })),
    calendarEvents: calRows.map((c) => ({
      id: c.id,
      title: c.title,
      occurredAt: c.occurredAt,
    })),
    githubEvents: ghRows.map((g) => ({
      id: g.id,
      title: g.title,
      repoFullName: g.repoFullName,
      occurredAt: g.occurredAt,
    })),
    insights: insightRows.map((i) => ({
      id: i.id,
      title: i.title,
      source: i.source,
    })),
  });
}
