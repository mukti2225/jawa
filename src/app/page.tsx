import { Suspense } from "react";
import { PageContainer } from "@/components/layout/page-container";
import { LoadingState } from "@/components/shared/loading-state";
import { HomeView } from "@/components/home/home-view";
import { requireOwnerForPage } from "@/lib/auth/owner";
import { formatJakartaTime } from "@/lib/i18n/format";
import {
  formatJakartaTimestamp,
  getDueThreshold,
  getHomeDashboardData,
} from "@/lib/workspace/queries";

async function HomeContent() {
  const owner = await requireOwnerForPage();
  const data = await getHomeDashboardData(owner.profile);

  return (
    <HomeView
      ownerName={data.profile.displayName}
      timezone={data.profile.timezone}
      dateLabel={data.dateLabel}
      greeting={data.greeting}
      briefing={data.briefing}
      recentMemoriesCount={data.recentMemoriesCount}
      projects={data.projects}
      googleCalendarConnected={data.googleCalendarConnected}
      todayProgress={data.todayProgress}
      carryoverTasksCount={data.carryoverTasksCount}
      todayTasks={data.todayTasks.map((t) => ({
        id: t.id,
        title: t.title,
        completed: t.completed,
        status: t.status,
        isPriority: t.isPriority,
        projectName: t.projectName,
        dueLabel: t.dueAt ? getDueThreshold(t.dueAt).label : null,
      }))}
      attentionItems={data.attentionItems}
      priorityTasks={data.priorityTasks.map((task) => ({
        id: task.id,
        title: task.title,
        projectName: task.projectName,
        dueLabel: getDueThreshold(task.dueAt).label,
        completed: task.completed,
        isPriority: task.isPriority,
      }))}
      recentActivities={data.recentActivities.map((log) => ({
        id: log.id,
        title: log.title,
        detail: log.detail,
        timestamp: formatJakartaTimestamp(log.createdAt, data.profile.timezone),
        engine: log.engine,
        aiCallsUsed: log.aiCallsUsed,
        status: log.status,
      }))}
      recentGitHubEvents={data.recentGitHubEvents.map((evt) => ({
        id: evt.id,
        eventType: evt.eventType,
        repoFullName: evt.repoFullName ?? "github",
        title: evt.title,
        summary: evt.summary,
        url: evt.url,
        timestamp: formatJakartaTimestamp(evt.occurredAt, data.profile.timezone),
      }))}
      unreadEmailCount={data.unreadEmailCount}
      importantEmails={data.importantEmails.map((msg) => ({
        messageId: msg.messageId,
        sender: msg.sender,
        subject: msg.subject,
        isUnread: msg.isUnread,
        isImportant: msg.isImportant,
        isStarred: msg.isStarred,
        webUrl: msg.webUrl,
        timestamp: formatJakartaTimestamp(
          msg.receivedAt,
          data.profile.timezone
        ),
      }))}
      recentDriveFiles={data.recentDriveFiles.map((file) => ({
        id: file.id,
        name: file.name,
        mimeType: file.mimeType,
        webUrl: file.webUrl,
        timestamp: formatJakartaTimestamp(
          file.modifiedAt,
          data.profile.timezone
        ),
      }))}
      todayCalendarEvents={data.todayCalendarEvents.map((evt) => ({
        id: evt.id,
        title: evt.title,
        timeLabel: typeof evt.payload?.start === "string" && /^\d{4}-\d{2}-\d{2}$/u.test(evt.payload.start)
          ? null
          : formatJakartaTime(evt.occurredAt),
      }))}
      insights={data.activeInsights.map((ins) => ({
        id: ins.id,
        source: ins.source,
        ruleId: ins.ruleId,
        title: ins.title,
        description: ins.description,
        priority: ins.priority,
        status: ins.status,
        relatedUrl: ins.relatedUrl,
        timestamp: formatJakartaTimestamp(
          ins.updatedAt,
          data.profile.timezone
        ),
      }))}
      lastCheckAt={
        data.lastRuleExecution
          ? formatJakartaTimestamp(
              data.lastRuleExecution.executedAt,
              data.profile.timezone
            )
          : null
      }
      persistedBriefings={data.briefings.map((b) => ({
        id: b.id,
        briefingType: b.briefingType,
        reportingPeriod: b.reportingPeriod,
        headline: b.headline,
        deterministicSummary: b.deterministicSummary,
        aiSummary: b.aiSummary,
        mode: b.mode,
        aiCallsUsed: b.aiUsageMeta?.aiCallsUsed ?? 0,
        generatedAt: formatJakartaTimestamp(b.generatedAt, data.profile.timezone),
        sourceReferences: Array.isArray(b.sourceReferences)
          ? b.sourceReferences
          : [],
        dataFreshness: Array.isArray(b.dataFreshness)
          ? b.dataFreshness
          : [],
      }))}
      recommendations={data.proactiveRecommendations.map((r) => ({
        id: r.id,
        category: r.category,
        title: r.title,
        description: r.description,
        priority: r.priority,
        rankScore: r.rankScore,
        generationMethod: r.generationMethod,
        supportingEvidence: r.supportingEvidence,
        sourceReferences: Array.isArray(r.sourceReferences)
          ? r.sourceReferences
          : [],
        dataFreshness: Array.isArray(r.dataFreshness) ? r.dataFreshness : [],
        updatedAt: formatJakartaTimestamp(r.updatedAt, data.profile.timezone),
      }))}
      pendingProposals={data.pendingProposals.map((p) => ({
        id: p.id,
        actionType: p.actionType,
        title: p.title,
        previewSummary: p.previewSummary,
        paramsHash: p.paramsHash,
        createdAt: formatJakartaTimestamp(p.createdAt, data.profile.timezone),
      }))}
      activeGoals={data.activeGoals.map((g) => ({
        id: g.id,
        title: g.title,
        progressPercent: g.progressPercent,
        targetDate: g.targetDate
          ? formatJakartaTimestamp(g.targetDate, data.profile.timezone)
          : null,
      }))}
    />
  );
}

export default function HomePage() {
  return (
    <Suspense
      fallback={
        <PageContainer size="wide" className="space-y-8">
          <LoadingState variant="briefing" />
          <LoadingState variant="list" rows={4} />
        </PageContainer>
      }
    >
      <HomeContent />
    </Suspense>
  );
}
