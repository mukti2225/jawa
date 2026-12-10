import { and, asc, desc, eq } from "drizzle-orm";
import { db } from "@/db";
import {
  actionProposals,
  activityLogs,
  driveFiles,
  externalEvents,
  gmailMessages,
  goals,
  integrations,
  memories,
  projects,
  recommendations,
  tasks,
  type ActionProposalRow,
  type ActivityLogRow,
  type BriefingRow,
  type BriefingScheduleRow,
  type DriveFileRow,
  type ExternalEventRow,
  type GmailMessageRow,
  type GoalRow,
  type IntelligenceInsightRow,
  type MemoryRow,
  type ProfileRow,
  type ProjectRow,
  type RecommendationRow,
  type RuleExecutionLogRow,
  type TaskRow,
} from "@/db/schema";
import { ensureRecommendationPreferences } from "@/core/proactive/recommendation-engine";
import {
  getActiveInsights,
  getLastRuleExecution,
} from "@/core/rules/engine";
import {
  ensureDefaultBriefingSchedules,
  getLatestBriefings,
} from "@/core/intelligence/engine";

export interface ProjectWithTasks extends ProjectRow {
  tasks: TaskRow[];
}

export interface DeterministicBriefing {
  periodLabel: string;
  generatedAt: string;
  headline: string;
  summary: string;
  signals: {
    id: string;
    text: string;
    source: string;
  }[];
}

export interface HomeAttentionTask {
  id: string;
  title: string;
  reason: string;
  dueLabel: string;
  severity: "urgent" | "warning" | "info";
  projectName: string;
}

export interface HomeDashboardData {
  profile: ProfileRow;
  dateLabel: string;
  greeting: string;
  briefing: DeterministicBriefing;
  attentionItems: HomeAttentionTask[];
  priorityTasks: (TaskRow & { projectName: string | null })[];
  recentMemoriesCount: number;
  recentActivities: ActivityLogRow[];
  recentGitHubEvents: ExternalEventRow[];
  recentCalendarEvents: ExternalEventRow[];
  unreadEmailCount: number;
  importantEmails: GmailMessageRow[];
  recentDriveFiles: DriveFileRow[];
  activeInsights: IntelligenceInsightRow[];
  lastRuleExecution: RuleExecutionLogRow | null;
  briefings: BriefingRow[];
  briefingSchedules: BriefingScheduleRow[];
  proactiveRecommendations: RecommendationRow[];
  pendingProposals: ActionProposalRow[];
  activeGoals: GoalRow[];
}

export function formatJakartaDate(date: Date, timeZone = "Asia/Jakarta"): string {
  try {
    return new Intl.DateTimeFormat("en-US", {
      weekday: "long",
      day: "numeric",
      month: "short",
      year: "numeric",
      timeZone,
    }).format(date);
  } catch {
    return date.toDateString();
  }
}

export function formatJakartaTimestamp(
  date: Date,
  timeZone = "Asia/Jakarta"
): string {
  try {
    return (
      new Intl.DateTimeFormat("en-GB", {
        day: "2-digit",
        month: "short",
        hour: "2-digit",
        minute: "2-digit",
        hour12: false,
        timeZone,
      }).format(date) + " WIB"
    );
  } catch {
    return date.toISOString();
  }
}

function getGreeting(timeZone = "Asia/Jakarta"): string {
  try {
    const hourStr = new Intl.DateTimeFormat("en-US", {
      hour: "numeric",
      hour12: false,
      timeZone,
    }).format(new Date());
    const hour = Number.parseInt(hourStr, 10);
    if (hour < 12) return "Good morning";
    if (hour < 17) return "Good afternoon";
    return "Good evening";
  } catch {
    return "Hello";
  }
}

export function getDueThreshold(dueAt: Date | null): {
  label: string;
  threshold: "Overdue" | "Today" | "H-1" | "Upcoming" | null;
} {
  if (!dueAt) return { label: "No due date", threshold: null };

  const now = new Date();
  const diffHours = (dueAt.getTime() - now.getTime()) / (1000 * 60 * 60);

  if (diffHours < 0) {
    return { label: "Overdue", threshold: "Overdue" };
  }
  if (diffHours <= 24) {
    return { label: "Today", threshold: "Today" };
  }
  if (diffHours <= 48) {
    return { label: "H-1", threshold: "H-1" };
  }
  return {
    label: new Intl.DateTimeFormat("en-GB", {
      day: "2-digit",
      month: "short",
      timeZone: "Asia/Jakarta",
    }).format(dueAt),
    threshold: "Upcoming",
  };
}

export async function getProjectsWithTasks(
  ownerId: string
): Promise<ProjectWithTasks[]> {
  const [projectRows, taskRows] = await Promise.all([
    db
      .select()
      .from(projects)
      .where(eq(projects.ownerId, ownerId))
      .orderBy(desc(projects.updatedAt)),
    db
      .select()
      .from(tasks)
      .where(eq(tasks.ownerId, ownerId))
      .orderBy(asc(tasks.completed), asc(tasks.createdAt)),
  ]);

  const tasksByProject = new Map<string, TaskRow[]>();
  for (const task of taskRows) {
    if (!task.projectId) continue;
    const list = tasksByProject.get(task.projectId) ?? [];
    list.push(task);
    tasksByProject.set(task.projectId, list);
  }

  return projectRows.map((project) => ({
    ...project,
    tasks: tasksByProject.get(project.id) ?? [],
  }));
}

export async function getMemories(ownerId: string): Promise<MemoryRow[]> {
  return db
    .select()
    .from(memories)
    .where(eq(memories.ownerId, ownerId))
    .orderBy(desc(memories.createdAt));
}

export async function getActivityLogs(
  ownerId: string,
  limitCount = 100
): Promise<ActivityLogRow[]> {
  return db
    .select()
    .from(activityLogs)
    .where(eq(activityLogs.ownerId, ownerId))
    .orderBy(desc(activityLogs.createdAt))
    .limit(limitCount);
}

export async function getHomeDashboardData(
  profile: ProfileRow
): Promise<HomeDashboardData> {
  const [
    projectRows,
    taskRows,
    memoryRows,
    activityRows,
    githubEvents,
    calendarEvents,
    unreadGmailRows,
    importantGmailRows,
    recentDriveRows,
    allIntegrations,
    activeInsights,
    lastRuleExecution,
    persistedBriefings,
    briefingScheduleRows,
    recPrefs,
    activeRecRows,
    pendingProposalRows,
    activeGoalRows,
  ] = await Promise.all([
    db
      .select()
      .from(projects)
      .where(eq(projects.ownerId, profile.id))
      .orderBy(desc(projects.updatedAt)),
    db
      .select()
      .from(tasks)
      .where(eq(tasks.ownerId, profile.id))
      .orderBy(asc(tasks.completed), desc(tasks.isPriority), asc(tasks.dueAt)),
    db
      .select({ id: memories.id })
      .from(memories)
      .where(eq(memories.ownerId, profile.id)),
    db
      .select()
      .from(activityLogs)
      .where(eq(activityLogs.ownerId, profile.id))
      .orderBy(desc(activityLogs.createdAt))
      .limit(5),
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
      .limit(4),
    db
      .select()
      .from(externalEvents)
      .where(
        and(
          eq(externalEvents.ownerId, profile.id),
          eq(externalEvents.provider, "google_calendar")
        )
      )
      .orderBy(asc(externalEvents.occurredAt))
      .limit(4),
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
      .select()
      .from(gmailMessages)
      .where(eq(gmailMessages.ownerId, profile.id))
      .orderBy(
        desc(gmailMessages.isImportant),
        desc(gmailMessages.isStarred),
        desc(gmailMessages.receivedAt)
      )
      .limit(4),
    db
      .select()
      .from(driveFiles)
      .where(eq(driveFiles.ownerId, profile.id))
      .orderBy(desc(driveFiles.modifiedAt))
      .limit(4),
    db
      .select({
        provider: integrations.provider,
        status: integrations.status,
        selectedRepos: integrations.selectedRepos,
      })
      .from(integrations)
      .where(eq(integrations.ownerId, profile.id)),
    getActiveInsights(profile.id, 10),
    getLastRuleExecution(profile.id),
    getLatestBriefings(profile.id, 10),
    ensureDefaultBriefingSchedules(profile.id),
    ensureRecommendationPreferences(profile.id),
    db
      .select()
      .from(recommendations)
      .where(
        and(
          eq(recommendations.ownerId, profile.id),
          eq(recommendations.status, "active")
        )
      )
      .orderBy(desc(recommendations.rankScore), desc(recommendations.updatedAt))
      .limit(10),
    db
      .select()
      .from(actionProposals)
      .where(
        and(
          eq(actionProposals.ownerId, profile.id),
          eq(actionProposals.status, "pending")
        )
      )
      .orderBy(desc(actionProposals.createdAt))
      .limit(6),
    db
      .select()
      .from(goals)
      .where(and(eq(goals.ownerId, profile.id), eq(goals.status, "active")))
      .orderBy(desc(goals.updatedAt))
      .limit(5),
  ]);

  const integMap = new Map(allIntegrations.map((i) => [i.provider, i]));
  const githubInteg = integMap.get("github");
  const gmailInteg = integMap.get("gmail");
  const driveInteg = integMap.get("google_drive");

  const projectNameMap = new Map(projectRows.map((p) => [p.id, p.name]));
  const openTasks = taskRows.filter((t) => !t.completed);
  const activeProjects = projectRows.filter((p) => p.status === "Active");

  // Deterministic attention items (overdue, Today, H-1, or high-priority open tasks)
  const attentionItems: HomeAttentionTask[] = [];
  for (const task of openTasks) {
    const due = getDueThreshold(task.dueAt);
    if (
      due.threshold === "Overdue" ||
      due.threshold === "Today" ||
      due.threshold === "H-1" ||
      task.isPriority
    ) {
      attentionItems.push({
        id: task.id,
        title: task.title,
        reason:
          due.threshold === "Overdue"
            ? "Past due date — review or reschedule"
            : due.threshold === "Today"
              ? "Due within the next 24 hours"
              : due.threshold === "H-1"
                ? "H-1 deadline window — due within 48 hours"
                : "Flagged as a priority task",
        dueLabel: due.threshold ?? "Priority",
        severity:
          due.threshold === "Overdue" || due.threshold === "H-1"
            ? "urgent"
            : due.threshold === "Today"
              ? "warning"
              : "info",
        projectName:
          (task.projectId && projectNameMap.get(task.projectId)) ||
          "Personal Task",
      });
    }
    if (attentionItems.length >= 5) break;
  }

  const priorityTasks = taskRows
    .filter((t) => t.isPriority || !t.completed)
    .slice(0, 6)
    .map((task) => ({
      ...task,
      projectName:
        (task.projectId && projectNameMap.get(task.projectId)) || null,
    }));

  const now = new Date();
  const urgentCount = attentionItems.filter(
    (item) => item.severity === "urgent" || item.severity === "warning"
  ).length;

  const headline =
    openTasks.length === 0
      ? "Workspace clear — no open tasks pending right now."
      : urgentCount > 0
        ? `${urgentCount} deadline or priority item${urgentCount > 1 ? "s" : ""} need attention across ${activeProjects.length} active project${activeProjects.length === 1 ? "" : "s"}.`
        : `${openTasks.length} open task${openTasks.length === 1 ? "" : "s"} tracked across ${activeProjects.length} active project${activeProjects.length === 1 ? "" : "s"}.`;

  const summary =
    "Deterministic workspace summary built directly from your Neon PostgreSQL records. No AI API calls are used in Phase 03.";

  const briefing: DeterministicBriefing = {
    periodLabel: "Workspace Briefing",
    generatedAt: formatJakartaTimestamp(now, profile.timezone),
    headline,
    summary,
    signals: [
      {
        id: "sig-projects",
        text: `${activeProjects.length} active project${activeProjects.length === 1 ? "" : "s"} (${projectRows.length} total).`,
        source: "Projects",
      },
      {
        id: "sig-tasks",
        text: `${openTasks.length} open task${openTasks.length === 1 ? "" : "s"}, ${taskRows.length - openTasks.length} completed.`,
        source: "Tasks",
      },
      {
        id: "sig-memories",
        text: `${memoryRows.length} saved memor${memoryRows.length === 1 ? "y" : "ies"} in personal storage.`,
        source: "Memory",
      },
      {
        id: "sig-github",
        text:
          githubInteg?.status === "connected"
            ? `GitHub connected (${githubInteg.selectedRepos.length} tracked repos, ${githubEvents.length} recent events shown).`
            : "GitHub not synced yet — verify & sync in Settings.",
        source: "GitHub",
      },
      {
        id: "sig-google-workspace",
        text:
          gmailInteg?.status === "connected" || driveInteg?.status === "connected"
            ? `Gmail: ${unreadGmailRows.length} unread · Drive: ${recentDriveRows.length} recent files indexed (AI-excluded by default).`
            : "Gmail & Drive not connected yet — connect incrementally in Settings.",
        source: "Google Workspace",
      },
    ],
  };

  return {
    profile,
    dateLabel: formatJakartaDate(now, profile.timezone),
    greeting: getGreeting(profile.timezone),
    briefing,
    attentionItems,
    priorityTasks,
    recentMemoriesCount: memoryRows.length,
    recentActivities: activityRows,
    recentGitHubEvents: githubEvents,
    recentCalendarEvents: calendarEvents,
    unreadEmailCount: unreadGmailRows.length,
    importantEmails: importantGmailRows,
    recentDriveFiles: recentDriveRows,
    activeInsights,
    lastRuleExecution,
    briefings: persistedBriefings,
    briefingSchedules: briefingScheduleRows,
    proactiveRecommendations: activeRecRows.slice(
      0,
      recPrefs.maxHomeRecommendations
    ),
    pendingProposals: pendingProposalRows,
    activeGoals: activeGoalRows,
  };
}

export async function getWorkspaceSummaryForAssistant(ownerId: string) {
  const [projectRows, taskRows, memoryRows] = await Promise.all([
    db.select({ id: projects.id }).from(projects).where(eq(projects.ownerId, ownerId)),
    db
      .select({ id: tasks.id, completed: tasks.completed })
      .from(tasks)
      .where(eq(tasks.ownerId, ownerId)),
    db.select({ id: memories.id }).from(memories).where(eq(memories.ownerId, ownerId)),
  ]);

  return {
    projectsCount: projectRows.length,
    openTasksCount: taskRows.filter((t) => !t.completed).length,
    memoriesCount: memoryRows.length,
  };
}
