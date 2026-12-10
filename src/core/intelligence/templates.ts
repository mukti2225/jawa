import type {
  BriefingType,
  DeterministicBriefingOutput,
  StructuredBriefingContext,
} from "@/core/intelligence/types";

export function buildDeterministicBriefing(
  type: BriefingType,
  ctx: StructuredBriefingContext
): DeterministicBriefingOutput {
  const { stats } = ctx;
  const staleSources = ctx.dataFreshness
    .filter((f) => f.stale)
    .map((f) => f.provider);

  const freshnessLine =
    staleSources.length > 0
      ? `Stale integrations: ${staleSources.join(", ")}.`
      : null;

  if (type === "morning_briefing") {
    const headline =
      stats.overdueTasks > 0 || stats.dueWithin24h > 0
        ? `${ctx.greeting}, ${ctx.ownerName}. ${stats.overdueTasks} overdue and ${stats.dueWithin24h} due within 24h.`
        : stats.openTasks === 0
          ? `${ctx.greeting}, ${ctx.ownerName}. Workspace is clear with no open tasks.`
          : `${ctx.greeting}, ${ctx.ownerName}. ${stats.openTasks} open tasks across ${stats.activeProjects} active projects.`;

    const lines: string[] = [
      `• Agenda today: ${ctx.agendaToday.length > 0 ? ctx.agendaToday.map((a) => `${a.title} (${a.timeLabel})`).join(", ") : "No synced calendar events today."}`,
      `• Deadlines: ${ctx.upcomingDeadlines.length > 0 ? ctx.upcomingDeadlines.slice(0, 4).map((d) => `${d.title} [${d.dueLabel}]`).join(", ") : "No upcoming deadlines."}`,
      `• Unresolved insights: ${stats.activeInsights} active (${stats.criticalOrHighInsights} high/critical).`,
      `• Priority tasks: ${ctx.priorityTasks.length > 0 ? ctx.priorityTasks.map((p) => p.title).join(", ") : "None flagged."}`,
    ];
    if (stats.unreadEmailsLocal > 0) {
      lines.push(`• Local Gmail signal: ${stats.unreadEmailsLocal} unread inbox messages synced.`);
    }
    if (ctx.integrationWarnings.length > 0) {
      lines.push(`• Integration warnings: ${ctx.integrationWarnings.join("; ")}`);
    }
    if (freshnessLine) lines.push(`• ${freshnessLine}`);

    return { headline, deterministicSummary: lines.join("\n") };
  }

  if (type === "midday_check") {
    const headline = `Midday Check: ${stats.completedToday} completed today, ${stats.openTasks} open remaining.`;
    const lines: string[] = [
      `• Completed today: ${ctx.completedTasksToday.length > 0 ? ctx.completedTasksToday.join(", ") : "None yet."}`,
      `• Remaining priorities: ${ctx.priorityTasks.length > 0 ? ctx.priorityTasks.map((p) => p.title).join(", ") : "No priority tasks pending."}`,
      `• Today's agenda: ${ctx.agendaToday.length > 0 ? ctx.agendaToday.map((a) => a.title).join(", ") : "Clear."}`,
      `• Active insights: ${stats.activeInsights} requiring review.`,
    ];
    if (freshnessLine) lines.push(`• ${freshnessLine}`);
    return { headline, deterministicSummary: lines.join("\n") };
  }

  if (type === "progress_review") {
    const inactive = ctx.projectSummaries.filter((p) => p.inactiveDays >= 7);
    const headline = `Project Progress: ${stats.activeProjects} active projects (${inactive.length} inactive 7+ days).`;
    const lines: string[] = [
      ...ctx.projectSummaries.slice(0, 5).map(
        (p) =>
          `• ${p.name} [${p.status}]: ${p.completedTasks} done, ${p.openTasks} open (${p.inactiveDays}d since update).`
      ),
      `• GitHub activity (fact only, not completion %): ${ctx.githubHighlights.length > 0 ? ctx.githubHighlights.slice(0, 3).map((g) => `${g.repo}: ${g.title}`).join("; ") : "No recent synced GitHub events."}`,
      `• Upcoming deadlines: ${ctx.upcomingDeadlines.length > 0 ? ctx.upcomingDeadlines.slice(0, 3).map((d) => `${d.title} [${d.dueLabel}]`).join(", ") : "None."}`,
    ];
    if (ctx.projectSummaries.length === 0) {
      lines.unshift("• No projects created yet.");
    }
    return { headline, deterministicSummary: lines.join("\n") };
  }

  if (type === "daily_recap") {
    const headline = `Daily Recap: ${stats.completedToday} task${stats.completedToday === 1 ? "" : "s"} completed today, ${stats.openTasks} open for tomorrow.`;
    const lines: string[] = [
      `• Achievements today: ${ctx.completedTasksToday.length > 0 ? ctx.completedTasksToday.join(", ") : "No tasks marked completed today."}`,
      `• Recorded activity: ${ctx.recentActivityTitles.length > 0 ? ctx.recentActivityTitles.slice(0, 4).join("; ") : "No recent activity logged."}`,
      `• Unresolved priorities: ${ctx.priorityTasks.length > 0 ? ctx.priorityTasks.map((p) => p.title).join(", ") : "None."}`,
      `• Tomorrow's agenda: ${ctx.agendaTomorrow.length > 0 ? ctx.agendaTomorrow.map((a) => `${a.title} (${a.timeLabel})`).join(", ") : "No synced calendar events for tomorrow."}`,
    ];
    return { headline, deterministicSummary: lines.join("\n") };
  }

  // weekly_review
  const headline = `Weekly Review (${ctx.reportingPeriod}): ${stats.completedThisWeek} tasks completed this week, ${stats.openTasks} remaining.`;
  const lines: string[] = [
    `• Weekly stats: ${stats.completedThisWeek} completed tasks, ${stats.activeProjects} active projects, ${stats.activeInsights} open insights.`,
    `• Project progress: ${ctx.projectSummaries.length > 0 ? ctx.projectSummaries.slice(0, 4).map((p) => `${p.name} (${p.completedTasks}/${p.completedTasks + p.openTasks})`).join(", ") : "No projects."}`,
    `• GitHub summary: ${ctx.githubHighlights.length > 0 ? `${ctx.githubHighlights.length} recent synced items` : "No synced GitHub activity."}`,
    `• Upcoming focus: ${ctx.upcomingDeadlines.length > 0 ? ctx.upcomingDeadlines.slice(0, 4).map((d) => `${d.title} [${d.dueLabel}]`).join(", ") : "Review and plan next week's priorities."}`,
  ];
  return { headline, deterministicSummary: lines.join("\n") };
}
