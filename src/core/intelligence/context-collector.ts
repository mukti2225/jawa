import { createHash } from "node:crypto";
import { and, desc, eq } from "drizzle-orm";
import { db } from "@/db";
import {
  activityLogs,
  driveFiles,
  externalEvents,
  gmailMessages,
  integrations,
  intelligenceInsights,
  memories,
  projects,
  tasks,
  type ProfileRow,
} from "@/db/schema";
import {
  getLocalTimeParts,
  getReportingPeriod,
  type BriefingType,
  type SourceFreshnessItem,
  type SourceReferenceItem,
  type StructuredBriefingContext,
} from "@/core/intelligence/types";
import { formatJakartaTimestamp, getDueThreshold } from "@/lib/workspace/queries";
import { buildDailyPlan } from "@/core/planner/daily-planner-pure";
import { computeProductivityAnalytics } from "@/core/analytics/productivity-pure";
import { shiftJakartaDateKey } from "@/core/tasks/daily-tasks-pure";

function getGreetingForHour(hour: number): string {
  if (hour < 12) return "Good morning";
  if (hour < 17) return "Good afternoon";
  return "Good evening";
}

export async function collectBriefingContext(
  profile: ProfileRow,
  briefingType: BriefingType,
  now = new Date()
): Promise<StructuredBriefingContext> {
  const localParts = getLocalTimeParts(now, profile.timezone);
  const reportingPeriod = getReportingPeriod(
    briefingType,
    now,
    profile.timezone
  );

  const [
    projectRows,
    taskRows,
    calendarRows,
    githubRows,
    activityRows,
    insightRows,
    nonSensitiveMemories,
    integrationRows,
    unreadGmailRows,
    recentDriveRows,
  ] = await Promise.all([
    db
      .select()
      .from(projects)
      .where(eq(projects.ownerId, profile.id))
      .orderBy(desc(projects.updatedAt))
      .limit(30),
    db
      .select()
      .from(tasks)
      .where(eq(tasks.ownerId, profile.id))
      .orderBy(desc(tasks.updatedAt))
      .limit(80),
    db
      .select()
      .from(externalEvents)
      .where(
        and(
          eq(externalEvents.ownerId, profile.id),
          eq(externalEvents.provider, "google_calendar")
        )
      )
      .orderBy(desc(externalEvents.occurredAt))
      .limit(20),
    db
      .select()
      .from(externalEvents)
      .where(
        and(
          eq(externalEvents.ownerId, profile.id),
          eq(externalEvents.provider, "github")
        )
      )
      .orderBy(desc(externalEvents.occurredAt))
      .limit(15),
    db
      .select()
      .from(activityLogs)
      .where(eq(activityLogs.ownerId, profile.id))
      .orderBy(desc(activityLogs.createdAt))
      .limit(15),
    db
      .select()
      .from(intelligenceInsights)
      .where(eq(intelligenceInsights.ownerId, profile.id))
      .orderBy(desc(intelligenceInsights.updatedAt))
      .limit(20),
    db
      .select({ title: memories.title, content: memories.content })
      .from(memories)
      .where(and(eq(memories.ownerId, profile.id), eq(memories.isSensitive, false)))
      .orderBy(desc(memories.createdAt))
      .limit(4),
    db
      .select()
      .from(integrations)
      .where(eq(integrations.ownerId, profile.id)),
    db
      .select({ id: gmailMessages.id })
      .from(gmailMessages)
      .where(
        and(
          eq(gmailMessages.ownerId, profile.id),
          eq(gmailMessages.isUnread, true)
        )
      ),
    db
      .select({ id: driveFiles.id })
      .from(driveFiles)
      .where(eq(driveFiles.ownerId, profile.id))
      .limit(15),
  ]);

  const projectMap = new Map(projectRows.map((p) => [p.id, p.name]));
  const nowMs = now.getTime();
  const weekAgoMs = nowMs - 7 * 86400_000;
  const staleCutoffMs = nowMs - 48 * 3600_000;

  const tomorrowDate = new Date(nowMs + 86400_000);
  const tomorrowKey = getLocalTimeParts(tomorrowDate, profile.timezone).dateKey;

  const agendaToday = calendarRows
    .filter(
      (e) =>
        getLocalTimeParts(e.occurredAt, profile.timezone).dateKey ===
        localParts.dateKey
    )
    .map((e) => ({
      title: e.title,
      timeLabel: formatJakartaTimestamp(e.occurredAt, profile.timezone),
    }));

  const agendaTomorrow = calendarRows
    .filter(
      (e) =>
        getLocalTimeParts(e.occurredAt, profile.timezone).dateKey ===
        tomorrowKey
    )
    .map((e) => ({
      title: e.title,
      timeLabel: formatJakartaTimestamp(e.occurredAt, profile.timezone),
    }));

  const openTasks = taskRows.filter((t) => !t.completed);
  const completedTodayList = taskRows.filter(
    (t) =>
      t.completed &&
      getLocalTimeParts(t.updatedAt, profile.timezone).dateKey ===
        localParts.dateKey
  );
  const completedWeekCount = taskRows.filter(
    (t) => t.completed && t.updatedAt.getTime() >= weekAgoMs
  ).length;

  const overdueTasks = openTasks.filter(
    (t) => t.dueAt && t.dueAt.getTime() < nowMs
  );
  const dueWithin24h = openTasks.filter(
    (t) =>
      t.dueAt &&
      t.dueAt.getTime() >= nowMs &&
      t.dueAt.getTime() <= nowMs + 24 * 3600_000
  );

  const upcomingDeadlines = openTasks
    .filter((t) => t.dueAt !== null)
    .sort((a, b) => (a.dueAt?.getTime() ?? 0) - (b.dueAt?.getTime() ?? 0))
    .slice(0, 6)
    .map((t) => ({
      title: t.title,
      dueLabel: getDueThreshold(t.dueAt).label,
      projectName: (t.projectId && projectMap.get(t.projectId)) || null,
    }));

  const priorityTasks = openTasks
    .filter((t) => t.isPriority)
    .slice(0, 5)
    .map((t) => ({
      title: t.title,
      projectName: (t.projectId && projectMap.get(t.projectId)) || null,
    }));

  const projectSummaries = projectRows.slice(0, 10).map((p) => {
    const pTasks = taskRows.filter((t) => t.projectId === p.id);
    const openCount = pTasks.filter((t) => !t.completed).length;
    const completedCount = pTasks.filter((t) => t.completed).length;
    const inactiveDays = Math.floor(
      (nowMs - p.updatedAt.getTime()) / 86400_000
    );
    return {
      name: p.name,
      status: p.status,
      openTasks: openCount,
      completedTasks: completedCount,
      inactiveDays,
    };
  });

  const activeInsights = insightRows.filter(
    (i) => i.status === "new" || i.status === "read"
  );

  const dataFreshness: SourceFreshnessItem[] = integrationRows.map((i) => ({
    provider: i.provider,
    status: i.status,
    lastSyncAt: i.lastSyncAt
      ? formatJakartaTimestamp(i.lastSyncAt, profile.timezone)
      : null,
    stale:
      i.status === "connected" &&
      (!i.lastSyncAt || i.lastSyncAt.getTime() < staleCutoffMs),
  }));

  const integrationWarnings = integrationRows
    .filter((i) => i.status === "error")
    .map(
      (i) => `${i.provider}: ${i.lastError || "Synchronization error"}`
    );

  const sourceReferences: SourceReferenceItem[] = [
    { source: "projects_tasks", label: "Projects & Tasks (Neon)", syncedAt: "Live" },
    ...dataFreshness.map((f) => ({
      source: f.provider,
      label: `${f.provider} (${f.status}${f.stale ? ", stale" : ""})`,
      syncedAt: f.lastSyncAt,
    })),
  ];

  const stats = {
    activeProjects: projectRows.filter((p) => p.status === "Active").length,
    totalProjects: projectRows.length,
    openTasks: openTasks.length,
    completedToday: completedTodayList.length,
    completedThisWeek: completedWeekCount,
    overdueTasks: overdueTasks.length,
    dueWithin24h: dueWithin24h.length,
    activeInsights: activeInsights.length,
    criticalOrHighInsights: activeInsights.filter(
      (i) => i.priority === "critical" || i.priority === "high"
    ).length,
    unreadEmailsLocal: unreadGmailRows.length,
    recentDriveFilesLocal: recentDriveRows.length,
  };

  const githubHighlights = githubRows.slice(0, 5).map((g) => ({
    repo: g.repoFullName ?? "github",
    type: g.eventType,
    title: g.title,
  }));

  const insights = activeInsights.slice(0, 6).map((i) => ({
    title: i.title,
    priority: i.priority,
    source: i.source,
  }));

  const recentActivityTitles = activityRows.slice(0, 6).map((a) => a.title);
  const permittedMemories = nonSensitiveMemories.map((m) => ({
    title: m.title,
    snippet: m.content.slice(0, 140),
  }));

  // Context hash excludes clock-tick noise so unchanged data avoids regeneration
  const hashPayload = JSON.stringify({
    briefingType,
    reportingPeriod,
    stats,
    agendaToday,
    upcomingDeadlines,
    priorityTasks,
    completedToday: completedTodayList.map((t) => t.title),
    githubHighlights,
    insights,
  });
  const contextHash = createHash("sha256").update(hashPayload).digest("hex").slice(0, 16);

  // Strictly exclude Gmail, Google Drive, and sensitive memories from Gemini context
  const aiSafePromptContext = [
    `Owner: ${profile.displayName} (${profile.timezone})`,
    `Period: ${reportingPeriod} (${briefingType})`,
    `Stats: ${stats.activeProjects} active projects, ${stats.openTasks} open tasks, ${stats.completedToday} completed today, ${stats.overdueTasks} overdue, ${stats.dueWithin24h} due within 24h.`,
    `Today's Calendar Agenda: ${agendaToday.length > 0 ? agendaToday.map((a) => `${a.title} (${a.timeLabel})`).join("; ") : "None"}`,
    `Deadlines: ${upcomingDeadlines.length > 0 ? upcomingDeadlines.map((d) => `${d.title} [${d.dueLabel}]`).join("; ") : "None"}`,
    `Insights: ${insights.length > 0 ? insights.map((i) => `[${i.priority}] ${i.title}`).join("; ") : "None"}`,
    `GitHub Highlights: ${githubHighlights.length > 0 ? githubHighlights.map((g) => `${g.repo}: ${g.title}`).join("; ") : "None"}`,
    `Non-Sensitive Memories: ${permittedMemories.length > 0 ? permittedMemories.map((m) => m.title).join("; ") : "None"}`,
  ].join("\n");

  const plannerProjectMap = new Map(projectRows.map((p) => [p.id, p]));
  const plannerTasks = taskRows.map((t) => {
    const proj = t.projectId ? plannerProjectMap.get(t.projectId) : undefined;
    return {
      id: t.id,
      title: t.title,
      description: t.description,
      scheduledDate: t.scheduledDate,
      completed: t.completed,
      status: t.status,
      isPriority: t.isPriority,
      dueAtIso: t.dueAt ? t.dueAt.toISOString() : null,
      projectId: t.projectId,
      projectName: proj?.name ?? null,
      projectStatus: proj?.status ?? null,
      googleCalendarEventId: t.googleCalendarEventId,
      scheduledStartAtIso: t.scheduledStartAt?.toISOString(),
      scheduledEndAtIso: t.scheduledEndAt?.toISOString(),
    };
  });
  const plannerCalEvents = calendarRows.map((ev) => ({
    id: ev.externalId,
    title: ev.title,
    startRaw: ev.occurredAt.toISOString(),
    endRaw: new Date(ev.occurredAt.getTime() + 60 * 60_000).toISOString(),
    allDay: false,
    location: null,
    htmlLink: ev.url,
  }));
  const todayPlan = buildDailyPlan({
    targetDateKey: localParts.dateKey,
    tasks: plannerTasks,
    calendarEvents: plannerCalEvents,
    now,
  });
  const plannerTomorrowKey = shiftJakartaDateKey(localParts.dateKey, 1);
  const tomorrowPlan =
    briefingType === "daily_recap"
      ? buildDailyPlan({
          targetDateKey: plannerTomorrowKey,
          tasks: plannerTasks,
          calendarEvents: plannerCalEvents,
          now,
        })
      : null;

  const plannerSummary = {
    suggestedBlocksCount: todayPlan.suggestedBlocks.length,
    topPriorityTitles: todayPlan.topPriorities.map((p) => p.title),
    conflictCount: todayPlan.conflicts.length,
    freeRemainingMinutes: todayPlan.freeRemainingMinutes,
    tomorrowLoadMinutes: tomorrowPlan?.totalEstimatedMinutes,
    carryoverCount: todayPlan.unscheduledTasks.length,
  };

  let productivitySummary: StructuredBriefingContext["productivitySummary"];
  if (briefingType === "daily_recap" || briefingType === "weekly_review") {
    const analytics = computeProductivityAnalytics({
      period: briefingType === "daily_recap" ? "today" : "weekly",
      now,
      projects: projectRows.map((p) => ({
        id: p.id,
        name: p.name,
        status: p.status,
        updatedAtIso: p.updatedAt.toISOString(),
      })),
      tasks: taskRows.map((t) => ({
        id: t.id,
        title: t.title,
        description: t.description,
        scheduledDate: t.scheduledDate,
        completed: t.completed,
        status: t.status,
        isPriority: t.isPriority,
        dueAtIso: t.dueAt ? t.dueAt.toISOString() : null,
        completedAtIso: t.completedAt ? t.completedAt.toISOString() : null,
        createdAtIso: t.createdAt.toISOString(),
        projectId: t.projectId,
        projectName: t.projectId
          ? plannerProjectMap.get(t.projectId)?.name ?? null
          : null,
      })),
      calendarEvents: plannerCalEvents,
    });
    const nextWeekStart = shiftJakartaDateKey(analytics.bounds.endDateKey, 1);
    const nextWeekEnd = shiftJakartaDateKey(nextWeekStart, 6);
    const nextWeekDeadlines = taskRows
      .filter((t) => {
        if (t.completed || t.status === "cancelled" || !t.dueAt) return false;
        const k = getLocalTimeParts(t.dueAt, profile.timezone).dateKey;
        return k >= nextWeekStart && k <= nextWeekEnd;
      })
      .slice(0, 5)
      .map((t) => t.title);
    productivitySummary = {
      periodLabel: analytics.bounds.labelJakarta,
      totalTasks: analytics.summary.totalTasks,
      completedTasks: analytics.summary.completedTasks,
      pendingTasks: analytics.summary.pendingTasks,
      overdueTasks: analytics.summary.overdueTasks,
      delayedTasks: analytics.summary.delayedTasks,
      completionRate: analytics.summary.completionRate,
      previousCompletedTasks: analytics.summary.previousCompletedTasks,
      plannedTasksCount: analytics.planningAccuracy.plannedTasksCount,
      completedPlannedCount: analytics.planningAccuracy.completedPlannedCount,
      topProjects: analytics.projectDistribution.slice(0, 3).map((p) => ({
        name: p.projectName,
        completed: p.completedTasks,
        total: p.totalTasks,
        overdue: p.overdueTasksCount,
      })),
      nextWeekDeadlines,
      insightTitles: analytics.insights.slice(0, 3).map((i) => i.title),
    };
  }

  return {
    ownerId: profile.id,
    ownerName: profile.displayName,
    timezone: profile.timezone,
    now,
    reportingPeriod,
    localParts,
    greeting: getGreetingForHour(localParts.hour),
    stats,
    agendaToday,
    agendaTomorrow,
    upcomingDeadlines,
    priorityTasks,
    completedTasksToday: completedTodayList.map((t) => t.title),
    projectSummaries,
    githubHighlights,
    insights,
    recentActivityTitles,
    permittedMemories,
    dataFreshness,
    sourceReferences,
    integrationWarnings,
    plannerSummary,
    productivitySummary,
    contextHash,
    aiSafePromptContext,
  };
}
