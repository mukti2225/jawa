import { Suspense } from "react";
import { desc, eq } from "drizzle-orm";
import { db } from "@/db";
import { observerEvents, ruleExecutionLogs } from "@/db/schema";
import { getRecentGitHubEvents } from "@/core/integrations/github-sync";
import { getRecentGmailMessages } from "@/core/integrations/gmail";
import { getRecentCalendarEvents } from "@/core/integrations/google-calendar";
import { getRecentDriveFiles } from "@/core/integrations/google-drive";
import { PageContainer } from "@/components/layout/page-container";
import { LoadingState } from "@/components/shared/loading-state";
import { ActivityView } from "@/components/activity/activity-view";
import { requireOwnerForPage } from "@/lib/auth/owner";
import {
  formatJakartaTimestamp,
  getActivityLogs,
  getProjectsWithTasks,
} from "@/lib/workspace/queries";

async function ActivityContent() {
  const owner = await requireOwnerForPage();
  const [
    logs,
    githubEvents,
    calendarEvents,
    gmailRows,
    driveRows,
    projectRows,
    observerRows,
    ruleRunRows,
  ] = await Promise.all([
    getActivityLogs(owner.userId),
    getRecentGitHubEvents(owner.userId, 20),
    getRecentCalendarEvents(owner.userId, 15),
    getRecentGmailMessages(owner.userId, 25),
    getRecentDriveFiles(owner.userId, 25),
    getProjectsWithTasks(owner.userId),
    db
      .select()
      .from(observerEvents)
      .where(eq(observerEvents.ownerId, owner.userId))
      .orderBy(desc(observerEvents.observedAt))
      .limit(20),
    db
      .select()
      .from(ruleExecutionLogs)
      .where(eq(ruleExecutionLogs.ownerId, owner.userId))
      .orderBy(desc(ruleExecutionLogs.executedAt))
      .limit(10),
  ]);

  return (
    <ActivityView
      events={logs.map((log) => ({
        id: log.id,
        title: log.title,
        detail: log.detail,
        timestamp: formatJakartaTimestamp(log.createdAt, owner.profile.timezone),
        category: log.category,
        engine: log.engine,
        aiCallsUsed: log.aiCallsUsed,
        status: log.status,
      }))}
      githubEvents={githubEvents.map((evt) => ({
        id: evt.id,
        eventType: evt.eventType,
        repoFullName: evt.repoFullName ?? "github",
        title: evt.title,
        summary: evt.summary,
        url: evt.url,
        timestamp: formatJakartaTimestamp(
          evt.occurredAt,
          owner.profile.timezone
        ),
      }))}
      calendarEvents={calendarEvents.map((evt) => ({
        id: evt.id,
        title: evt.title,
        summary: evt.summary,
        url: evt.url,
        timestamp: formatJakartaTimestamp(
          evt.occurredAt,
          owner.profile.timezone
        ),
      }))}
      gmailMessages={gmailRows.map((msg) => ({
        messageId: msg.messageId,
        sender: msg.sender,
        subject: msg.subject,
        snippet: msg.snippet,
        labels: msg.labels,
        isUnread: msg.isUnread,
        isImportant: msg.isImportant,
        isStarred: msg.isStarred,
        webUrl: msg.webUrl,
        timestamp: formatJakartaTimestamp(
          msg.receivedAt,
          owner.profile.timezone
        ),
      }))}
      driveFiles={driveRows.map((file) => ({
        id: file.id,
        name: file.name,
        mimeType: file.mimeType,
        webUrl: file.webUrl,
        projectId: file.projectId,
        timestamp: formatJakartaTimestamp(
          file.modifiedAt,
          owner.profile.timezone
        ),
      }))}
      projects={projectRows.map((p) => ({ id: p.id, name: p.name }))}
      observerEvents={observerRows.map((obs) => ({
        id: obs.id,
        source: obs.source,
        eventType: obs.eventType,
        title: obs.title,
        summary: obs.summary,
        timestamp: formatJakartaTimestamp(
          obs.observedAt,
          owner.profile.timezone
        ),
      }))}
      ruleExecutions={ruleRunRows.map((run) => ({
        id: run.id,
        trigger: run.trigger,
        rulesEvaluated: run.rulesEvaluated,
        eventsObserved: run.eventsObserved,
        insightsCreated: run.insightsCreated,
        insightsResolved: run.insightsResolved,
        aiCallsUsed: run.aiCallsUsed,
        status: run.status,
        durationMs: run.durationMs,
        timestamp: formatJakartaTimestamp(
          run.executedAt,
          owner.profile.timezone
        ),
      }))}
    />
  );
}

export default function ActivityPage() {
  return (
    <Suspense
      fallback={
        <PageContainer className="space-y-8">
          <LoadingState variant="list" rows={5} />
        </PageContainer>
      }
    >
      <ActivityContent />
    </Suspense>
  );
}
