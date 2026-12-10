import { and, count, desc, eq } from "drizzle-orm";
import { db } from "@/db";
import {
  activityLogs,
  driveFiles,
  externalEvents,
  gmailMessages,
  integrations,
  memories,
  observerEvents,
  projects,
  tasks,
} from "@/db/schema";
import { getDailyAiUsage } from "@/core/ai/usage";
import type {
  NormalizedObserverEvent,
  ObservedSnapshot,
  ObserverRunResult,
} from "@/core/observer/types";

/**
 * Collects a bounded, read-only snapshot of all authorized workspace & synced
 * external data from Neon PostgreSQL, normalizes notable observations, and
 * records deduplicated observer_events (0 Gemini calls).
 */
export async function runObserver(
  ownerId: string,
  timezone: string,
  aiDailyLimit: number,
  now = new Date()
): Promise<ObserverRunResult> {
  const [
    projectRows,
    taskRows,
    memoryCountRow,
    activityRows,
    calendarRows,
    githubRows,
    gmailRows,
    driveRows,
    integrationRows,
    aiQuota,
  ] = await Promise.all([
    db
      .select()
      .from(projects)
      .where(eq(projects.ownerId, ownerId))
      .orderBy(desc(projects.updatedAt))
      .limit(50),
    db
      .select()
      .from(tasks)
      .where(eq(tasks.ownerId, ownerId))
      .orderBy(desc(tasks.updatedAt))
      .limit(100),
    db
      .select({ total: count() })
      .from(memories)
      .where(eq(memories.ownerId, ownerId)),
    db
      .select()
      .from(activityLogs)
      .where(eq(activityLogs.ownerId, ownerId))
      .orderBy(desc(activityLogs.createdAt))
      .limit(25),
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
      .limit(30),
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
      .limit(30),
    db
      .select()
      .from(gmailMessages)
      .where(eq(gmailMessages.ownerId, ownerId))
      .orderBy(desc(gmailMessages.receivedAt))
      .limit(30),
    db
      .select()
      .from(driveFiles)
      .where(eq(driveFiles.ownerId, ownerId))
      .orderBy(desc(driveFiles.modifiedAt))
      .limit(30),
    db
      .select()
      .from(integrations)
      .where(eq(integrations.ownerId, ownerId)),
    getDailyAiUsage(ownerId, timezone, aiDailyLimit),
  ]);

  const snapshot: ObservedSnapshot = {
    ownerId,
    timezone,
    now,
    projects: projectRows,
    tasks: taskRows,
    memoriesCount: memoryCountRow[0]?.total ?? 0,
    recentActivityLogs: activityRows,
    calendarEvents: calendarRows,
    githubEvents: githubRows,
    gmailMessages: gmailRows,
    driveFiles: driveRows,
    integrations: integrationRows,
    aiQuota: {
      usedToday: aiQuota.usedToday,
      dailyLimit: aiQuota.dailyLimit,
      exhausted: aiQuota.exhausted,
    },
  };

  const normalized: NormalizedObserverEvent[] = [];

  // Normalize open task deadline signals
  for (const task of taskRows) {
    if (task.completed) continue;
    if (task.dueAt) {
      normalized.push({
        source: "tasks",
        eventType: task.dueAt.getTime() < now.getTime() ? "task_overdue" : "task_due",
        resourceType: "task",
        resourceId: task.id,
        dedupKey: `obs:task:${task.id}:${task.dueAt.toISOString()}`,
        title: task.title,
        summary: `Due at ${task.dueAt.toISOString()}`,
        payload: { isPriority: task.isPriority, projectId: task.projectId },
        occurredAt: task.dueAt,
      });
    }
  }

  // Normalize recent GitHub, Calendar, Gmail, Drive, and Integration status observations
  for (const evt of githubRows.slice(0, 10)) {
    normalized.push({
      source: "github",
      eventType: `github_${evt.eventType}`,
      resourceType: "external_event",
      resourceId: evt.id,
      dedupKey: `obs:github:${evt.externalId}`,
      title: evt.title,
      summary: evt.summary,
      payload: { repo: evt.repoFullName },
      occurredAt: evt.occurredAt,
    });
  }

  for (const evt of calendarRows.slice(0, 10)) {
    normalized.push({
      source: "google_calendar",
      eventType: "calendar_event",
      resourceType: "external_event",
      resourceId: evt.id,
      dedupKey: `obs:calendar:${evt.externalId}`,
      title: evt.title,
      summary: evt.summary,
      payload: {},
      occurredAt: evt.occurredAt,
    });
  }

  for (const msg of gmailRows.slice(0, 10)) {
    if (msg.isImportant || msg.isStarred) {
      normalized.push({
        source: "gmail",
        eventType: msg.isUnread ? "gmail_important_unread" : "gmail_starred",
        resourceType: "gmail_message",
        resourceId: msg.messageId,
        dedupKey: `obs:gmail:${msg.messageId}:${msg.isUnread ? "u" : "r"}`,
        title: msg.subject,
        summary: `From ${msg.sender}`,
        payload: { isUnread: msg.isUnread, isImportant: msg.isImportant, isStarred: msg.isStarred },
        occurredAt: msg.receivedAt,
      });
    }
  }

  for (const file of driveRows.slice(0, 10)) {
    normalized.push({
      source: "google_drive",
      eventType: "drive_modified",
      resourceType: "drive_file",
      resourceId: file.fileId,
      dedupKey: `obs:drive:${file.fileId}:${file.modifiedAt.toISOString()}`,
      title: file.name,
      summary: file.mimeType,
      payload: { projectId: file.projectId },
      occurredAt: file.modifiedAt,
    });
  }

  for (const integ of integrationRows) {
    if (integ.status === "error") {
      normalized.push({
        source: "system",
        eventType: "integration_error",
        resourceType: "integration",
        resourceId: integ.provider,
        dedupKey: `obs:integ:${integ.provider}:error:${integ.updatedAt.toISOString()}`,
        title: `${integ.provider} integration error`,
        summary: integ.lastError || "Synchronization failed",
        payload: { provider: integ.provider },
        occurredAt: integ.updatedAt,
      });
    }
  }

  let eventsRecorded = 0;
  if (normalized.length > 0) {
    const inserted = await db
      .insert(observerEvents)
      .values(
        normalized.map((e) => ({
          ownerId,
          source: e.source,
          eventType: e.eventType,
          resourceType: e.resourceType,
          resourceId: e.resourceId,
          dedupKey: e.dedupKey,
          title: e.title.slice(0, 200),
          summary: e.summary.slice(0, 300),
          payload: e.payload,
          occurredAt: e.occurredAt,
        }))
      )
      .onConflictDoNothing({
        target: [observerEvents.ownerId, observerEvents.dedupKey],
      })
      .returning({ id: observerEvents.id });

    eventsRecorded = inserted.length;
  }

  return {
    snapshot,
    eventsDetected: normalized.length,
    eventsRecorded,
  };
}
