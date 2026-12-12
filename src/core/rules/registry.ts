import type { ObservedSnapshot } from "@/core/observer/types";

export type RulePriority = "critical" | "high" | "medium" | "low";
export type RuleOutputType = "reminder" | "alert" | "insight" | "agenda";

export interface RuleConfig {
  threshold?: number;
  thresholdUnit?: string;
  cooldownMinutes?: number;
}

export interface EvaluatedInsightCandidate {
  ruleId: string;
  source: string;
  title: string;
  description: string;
  priority: RulePriority;
  relatedResourceType: string | null;
  relatedResourceId: string | null;
  relatedUrl: string | null;
  dedupKey: string;
  expiresAt?: Date | null;
}

export interface RuleDefinition {
  ruleId: string;
  name: string;
  description: string;
  source:
    | "tasks"
    | "projects"
    | "google_calendar"
    | "github"
    | "gmail"
    | "google_drive"
    | "system";
  priority: RulePriority;
  outputType: RuleOutputType;
  defaultEnabled: boolean;
  defaultConfig: RuleConfig;
  evaluate: (
    snapshot: ObservedSnapshot,
    config: RuleConfig
  ) => EvaluatedInsightCandidate[];
}

function getLocalDateKey(date: Date, timeZone: string): string {
  try {
    return new Intl.DateTimeFormat("en-CA", {
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
      timeZone,
    }).format(date);
  } catch {
    return date.toISOString().slice(0, 10);
  }
}

export function evaluateTaskReminderCandidates(
  snapshot: ObservedSnapshot
): EvaluatedInsightCandidate[] {
  const nowMs = snapshot.now.getTime();
  const results: EvaluatedInsightCandidate[] = [];
  for (const task of snapshot.tasks) {
    if (task.completed || task.status === "cancelled" || !task.reminderAt) {
      continue;
    }
    if (task.reminderAt.getTime() <= nowMs) {
      console.info(
        "[reminder.rule]",
        JSON.stringify({
          taskId: task.id,
          reminderAt: task.reminderAt.toISOString(),
          currentTime: snapshot.now.toISOString(),
          eligible: true,
        })
      );
      results.push({
        ruleId: "task.reminder_due",
        source: "tasks",
        title: `Pengingat tugas: ${task.title}`,
        description: "Waktu pengingat tugas telah tiba.",
        priority: "high",
        relatedResourceType: "task",
        relatedResourceId: task.id,
        relatedUrl: "/tasks",
        dedupKey: `rule:task.reminder_due:${task.id}:${task.reminderAt.toISOString()}`,
        expiresAt: task.dueAt ?? new Date(nowMs + 24 * 3600 * 1000),
      });
    }
  }
  return results;
}

export const RULE_REGISTRY: readonly RuleDefinition[] = [
  // =========================================================================
  // 1. TASK RULES
  // =========================================================================
  {
    ruleId: "task.deadline_24h",
    name: "Upcoming task deadline",
    description: "Flags incomplete tasks due within the configured hour window.",
    source: "tasks",
    priority: "high",
    outputType: "reminder",
    defaultEnabled: true,
    defaultConfig: { threshold: 24, thresholdUnit: "hours", cooldownMinutes: 240 },
    evaluate: (snapshot, config) => {
      const windowHours = config.threshold ?? 24;
      const nowMs = snapshot.now.getTime();
      const maxMs = nowMs + windowHours * 3600 * 1000;
      const results: EvaluatedInsightCandidate[] = [];

      for (const task of snapshot.tasks) {
        if (task.completed || task.status === "cancelled" || !task.dueAt) continue;
        const dueMs = task.dueAt.getTime();
        if (dueMs >= nowMs && dueMs <= maxMs) {
          const hoursLeft = Math.max(1, Math.round((dueMs - nowMs) / 3600000));
          results.push({
            ruleId: "task.deadline_24h",
            source: "tasks",
            title: `Upcoming deadline: ${task.title}`,
            description: `Due in ~${hoursLeft} hour${hoursLeft === 1 ? "" : "s"}.`,
            priority: "high",
            relatedResourceType: "task",
            relatedResourceId: task.id,
            relatedUrl: "/tasks",
            dedupKey: `rule:task.deadline_24h:${task.id}`,
            expiresAt: task.dueAt,
          });
        }
      }
      return results;
    },
  },
  {
    ruleId: "task.overdue",
    name: "Overdue task",
    description: "Detects incomplete tasks whose due date has already passed.",
    source: "tasks",
    priority: "critical",
    outputType: "alert",
    defaultEnabled: true,
    defaultConfig: { cooldownMinutes: 360 },
    evaluate: (snapshot) => {
      const nowMs = snapshot.now.getTime();
      return snapshot.tasks
        .filter(
          (t) =>
            !t.completed &&
            t.status !== "cancelled" &&
            t.dueAt &&
            t.dueAt.getTime() < nowMs
        )
        .map((task) => ({
          ruleId: "task.overdue",
          source: "tasks",
          title: `Overdue task: ${task.title}`,
          description: "Past its due date — complete or reschedule it.",
          priority: "critical" as const,
          relatedResourceType: "task",
          relatedResourceId: task.id,
          relatedUrl: "/projects",
          dedupKey: `rule:task.overdue:${task.id}`,
        }));
    },
  },
  {
    ruleId: "task.high_priority_incomplete",
    name: "High-priority incomplete task",
    description: "Surfaces open tasks explicitly marked as priority.",
    source: "tasks",
    priority: "medium",
    outputType: "reminder",
    defaultEnabled: true,
    defaultConfig: { cooldownMinutes: 480 },
    evaluate: (snapshot) => {
      return snapshot.tasks
        .filter((t) => !t.completed && t.isPriority)
        .slice(0, 5)
        .map((task) => ({
          ruleId: "task.high_priority_incomplete",
          source: "tasks",
          title: `Priority task open: ${task.title}`,
          description: "Marked as priority in your personal workspace.",
          priority: "medium" as const,
          relatedResourceType: "task",
          relatedResourceId: task.id,
          relatedUrl: "/projects",
          dedupKey: `rule:task.high_priority:${task.id}`,
        }));
    },
  },

  // =========================================================================
  // 2. PROJECT RULES
  // =========================================================================
  {
    ruleId: "project.inactive_7d",
    name: "Project inactivity",
    description: "Flags active projects with no updates for the configured number of days.",
    source: "projects",
    priority: "medium",
    outputType: "insight",
    defaultEnabled: true,
    defaultConfig: { threshold: 7, thresholdUnit: "days", cooldownMinutes: 1440 },
    evaluate: (snapshot, config) => {
      const inactiveDays = config.threshold ?? 7;
      const cutoffMs = snapshot.now.getTime() - inactiveDays * 86400 * 1000;
      const results: EvaluatedInsightCandidate[] = [];

      for (const proj of snapshot.projects) {
        if (proj.status !== "Active") continue;
        if (proj.updatedAt.getTime() < cutoffMs) {
          results.push({
            ruleId: "project.inactive_7d",
            source: "projects",
            title: `Inactive project: ${proj.name}`,
            description: `No updates recorded for at least ${inactiveDays} days.`,
            priority: "medium",
            relatedResourceType: "project",
            relatedResourceId: proj.id,
            relatedUrl: "/projects",
            dedupKey: `rule:project.inactive:${proj.id}`,
          });
        }
      }
      return results;
    },
  },
  {
    ruleId: "project.upcoming_deadline",
    name: "Upcoming project deadline",
    description: "Flags active projects that have open tasks due within 48 hours.",
    source: "projects",
    priority: "high",
    outputType: "reminder",
    defaultEnabled: true,
    defaultConfig: { threshold: 48, thresholdUnit: "hours", cooldownMinutes: 360 },
    evaluate: (snapshot, config) => {
      const windowHours = config.threshold ?? 48;
      const nowMs = snapshot.now.getTime();
      const maxMs = nowMs + windowHours * 3600 * 1000;
      const projMap = new Map(snapshot.projects.map((p) => [p.id, p]));
      const flaggedProjects = new Set<string>();
      const results: EvaluatedInsightCandidate[] = [];

      for (const task of snapshot.tasks) {
        if (task.completed || !task.projectId || !task.dueAt) continue;
        const dueMs = task.dueAt.getTime();
        if (dueMs >= nowMs && dueMs <= maxMs && !flaggedProjects.has(task.projectId)) {
          const proj = projMap.get(task.projectId);
          if (!proj || proj.status !== "Active") continue;
          flaggedProjects.add(proj.id);
          results.push({
            ruleId: "project.upcoming_deadline",
            source: "projects",
            title: `Project deadline approaching: ${proj.name}`,
            description: `Task "${task.title}" is due within ${windowHours} hours.`,
            priority: "high",
            relatedResourceType: "project",
            relatedResourceId: proj.id,
            relatedUrl: "/projects",
            dedupKey: `rule:project.deadline:${proj.id}`,
          });
        }
      }
      return results;
    },
  },
  {
    ruleId: "project.needs_review",
    name: "Project requiring review",
    description: "Surfaces projects in Monitoring status or active projects with zero open tasks.",
    source: "projects",
    priority: "low",
    outputType: "insight",
    defaultEnabled: true,
    defaultConfig: { cooldownMinutes: 1440 },
    evaluate: (snapshot) => {
      const openTasksByProj = new Map<string, number>();
      for (const task of snapshot.tasks) {
        if (!task.completed && task.projectId) {
          openTasksByProj.set(
            task.projectId,
            (openTasksByProj.get(task.projectId) ?? 0) + 1
          );
        }
      }

      const results: EvaluatedInsightCandidate[] = [];
      for (const proj of snapshot.projects) {
        const openCount = openTasksByProj.get(proj.id) ?? 0;
        if (proj.status === "Monitoring" || (proj.status === "Active" && openCount === 0)) {
          results.push({
            ruleId: "project.needs_review",
            source: "projects",
            title: `Review project: ${proj.name}`,
            description:
              proj.status === "Monitoring"
                ? "Project is in Monitoring status — check if any action is needed."
                : "Active project currently has 0 open tasks.",
            priority: "low",
            relatedResourceType: "project",
            relatedResourceId: proj.id,
            relatedUrl: "/projects",
            dedupKey: `rule:project.review:${proj.id}`,
          });
        }
      }
      return results;
    },
  },

  // =========================================================================
  // 3. CALENDAR RULES
  // =========================================================================
  {
    ruleId: "calendar.upcoming_30m",
    name: "Upcoming calendar event",
    description: "Alerts when a synced Calendar event starts within the configured minute window.",
    source: "google_calendar",
    priority: "critical",
    outputType: "reminder",
    defaultEnabled: true,
    defaultConfig: { threshold: 30, thresholdUnit: "minutes", cooldownMinutes: 30 },
    evaluate: (snapshot, config) => {
      const windowMin = config.threshold ?? 30;
      const nowMs = snapshot.now.getTime();
      const maxMs = nowMs + windowMin * 60 * 1000;
      const results: EvaluatedInsightCandidate[] = [];

      for (const evt of snapshot.calendarEvents) {
        const startMs = evt.occurredAt.getTime();
        if (startMs >= nowMs && startMs <= maxMs) {
          const mins = Math.max(1, Math.round((startMs - nowMs) / 60000));
          results.push({
            ruleId: "calendar.upcoming_30m",
            source: "google_calendar",
            title: `Starting in ${mins}m: ${evt.title}`,
            description: evt.summary || "Upcoming Google Calendar event.",
            priority: "critical",
            relatedResourceType: "external_event",
            relatedResourceId: evt.id,
            relatedUrl: evt.url,
            dedupKey: `rule:calendar.upcoming:${evt.externalId}`,
            expiresAt: evt.occurredAt,
          });
        }
      }
      return results;
    },
  },
  {
    ruleId: "calendar.schedule_conflict",
    name: "Schedule conflict",
    description: "Detects two or more synced Calendar events starting within 45 minutes of each other.",
    source: "google_calendar",
    priority: "high",
    outputType: "alert",
    defaultEnabled: true,
    defaultConfig: { threshold: 45, thresholdUnit: "minutes", cooldownMinutes: 240 },
    evaluate: (snapshot, config) => {
      const overlapMinutes = config.threshold ?? 45;
      const futureEvents = snapshot.calendarEvents
        .filter((e) => e.occurredAt.getTime() >= snapshot.now.getTime())
        .sort((a, b) => a.occurredAt.getTime() - b.occurredAt.getTime());

      const results: EvaluatedInsightCandidate[] = [];
      for (let i = 0; i < futureEvents.length - 1; i++) {
        const first = futureEvents[i];
        const second = futureEvents[i + 1];
        const diffMin =
          (second.occurredAt.getTime() - first.occurredAt.getTime()) / 60000;
        if (diffMin <= overlapMinutes) {
          results.push({
            ruleId: "calendar.schedule_conflict",
            source: "google_calendar",
            title: `Schedule overlap: ${first.title} & ${second.title}`,
            description: `Events start within ${Math.round(diffMin)} minutes of each other.`,
            priority: "high",
            relatedResourceType: "external_event",
            relatedResourceId: first.id,
            relatedUrl: first.url,
            dedupKey: `rule:calendar.conflict:${first.externalId}:${second.externalId}`,
          });
        }
      }
      return results;
    },
  },
  {
    ruleId: "calendar.daily_agenda",
    name: "Upcoming daily agenda",
    description: "Summarizes synced Calendar events scheduled for today in your local timezone.",
    source: "google_calendar",
    priority: "low",
    outputType: "agenda",
    defaultEnabled: true,
    defaultConfig: { cooldownMinutes: 720 },
    evaluate: (snapshot) => {
      const todayKey = getLocalDateKey(snapshot.now, snapshot.timezone);
      const todaysEvents = snapshot.calendarEvents.filter(
        (evt) => getLocalDateKey(evt.occurredAt, snapshot.timezone) === todayKey
      );
      if (todaysEvents.length === 0) return [];
      return [
        {
          ruleId: "calendar.daily_agenda",
          source: "google_calendar",
          title: `Today's agenda: ${todaysEvents.length} calendar event${todaysEvents.length === 1 ? "" : "s"}`,
          description: todaysEvents
            .slice(0, 3)
            .map((e) => e.title)
            .join(" · "),
          priority: "low",
          relatedResourceType: "calendar",
          relatedResourceId: todayKey,
          relatedUrl: "/activity",
          dedupKey: `rule:calendar.agenda:${todayKey}`,
        },
      ];
    },
  },

  // =========================================================================
  // 4. GITHUB RULES
  // =========================================================================
  {
    ruleId: "github.new_commits",
    name: "Newly detected commits",
    description: "Highlights synced GitHub commits from the last 24 hours.",
    source: "github",
    priority: "low",
    outputType: "insight",
    defaultEnabled: true,
    defaultConfig: { threshold: 24, thresholdUnit: "hours", cooldownMinutes: 360 },
    evaluate: (snapshot, config) => {
      const cutoff = snapshot.now.getTime() - (config.threshold ?? 24) * 3600000;
      const recentCommits = snapshot.githubEvents.filter(
        (e) => e.eventType === "commit" && e.occurredAt.getTime() >= cutoff
      );
      if (recentCommits.length === 0) return [];
      const latest = recentCommits[0];
      return [
        {
          ruleId: "github.new_commits",
          source: "github",
          title: `${recentCommits.length} recent GitHub commit${recentCommits.length === 1 ? "" : "s"}`,
          description: `Latest in ${latest.repoFullName ?? "repo"}: ${latest.title}`,
          priority: "low",
          relatedResourceType: "external_event",
          relatedResourceId: latest.id,
          relatedUrl: latest.url,
          dedupKey: `rule:github.commits:${getLocalDateKey(snapshot.now, snapshot.timezone)}`,
        },
      ];
    },
  },
  {
    ruleId: "github.open_issues",
    name: "Open issues requiring review",
    description: "Flags synced open GitHub issues across tracked repositories.",
    source: "github",
    priority: "medium",
    outputType: "insight",
    defaultEnabled: true,
    defaultConfig: { cooldownMinutes: 480 },
    evaluate: (snapshot) => {
      return snapshot.githubEvents
        .filter((e) => e.eventType === "issue")
        .slice(0, 3)
        .map((issue) => ({
          ruleId: "github.open_issues",
          source: "github",
          title: `Open issue: ${issue.title}`,
          description: `${issue.repoFullName ?? "GitHub"} · ${issue.summary}`,
          priority: "medium" as const,
          relatedResourceType: "external_event",
          relatedResourceId: issue.id,
          relatedUrl: issue.url,
          dedupKey: `rule:github.issue:${issue.externalId}`,
        }));
    },
  },
  {
    ruleId: "github.pull_requests",
    name: "Pull request activity",
    description: "Tracks open or recently updated GitHub pull requests.",
    source: "github",
    priority: "medium",
    outputType: "insight",
    defaultEnabled: true,
    defaultConfig: { cooldownMinutes: 480 },
    evaluate: (snapshot) => {
      return snapshot.githubEvents
        .filter((e) => e.eventType === "pull_request")
        .slice(0, 3)
        .map((pr) => ({
          ruleId: "github.pull_requests",
          source: "github",
          title: pr.title,
          description: `${pr.repoFullName ?? "GitHub"} · ${pr.summary}`,
          priority: "medium" as const,
          relatedResourceType: "external_event",
          relatedResourceId: pr.id,
          relatedUrl: pr.url,
          dedupKey: `rule:github.pr:${pr.externalId}`,
        }));
    },
  },

  // =========================================================================
  // 5. GMAIL RULES
  // =========================================================================
  {
    ruleId: "gmail.important_unread",
    name: "Important unread email",
    description: "Detects unread Gmail messages carrying the IMPORTANT label.",
    source: "gmail",
    priority: "high",
    outputType: "reminder",
    defaultEnabled: true,
    defaultConfig: { cooldownMinutes: 240 },
    evaluate: (snapshot) => {
      return snapshot.gmailMessages
        .filter((m) => m.isUnread && m.isImportant)
        .slice(0, 4)
        .map((msg) => ({
          ruleId: "gmail.important_unread",
          source: "gmail",
          title: `Important unread: ${msg.subject}`,
          description: `From ${msg.sender}`,
          priority: "high" as const,
          relatedResourceType: "gmail_message",
          relatedResourceId: msg.messageId,
          relatedUrl: msg.webUrl,
          dedupKey: `rule:gmail.important_unread:${msg.messageId}`,
        }));
    },
  },
  {
    ruleId: "gmail.starred_review",
    name: "Starred email requiring review",
    description: "Surfaces starred Gmail messages from synced inbox metadata.",
    source: "gmail",
    priority: "medium",
    outputType: "reminder",
    defaultEnabled: true,
    defaultConfig: { cooldownMinutes: 480 },
    evaluate: (snapshot) => {
      return snapshot.gmailMessages
        .filter((m) => m.isStarred)
        .slice(0, 3)
        .map((msg) => ({
          ruleId: "gmail.starred_review",
          source: "gmail",
          title: `Starred email: ${msg.subject}`,
          description: `From ${msg.sender}`,
          priority: "medium" as const,
          relatedResourceType: "gmail_message",
          relatedResourceId: msg.messageId,
          relatedUrl: msg.webUrl,
          dedupKey: `rule:gmail.starred:${msg.messageId}`,
        }));
    },
  },

  // =========================================================================
  // 6. GOOGLE DRIVE RULES
  // =========================================================================
  {
    ruleId: "drive.newly_modified",
    name: "Newly modified Drive files",
    description: "Highlights Google Drive files modified within the configured hour window.",
    source: "google_drive",
    priority: "low",
    outputType: "insight",
    defaultEnabled: true,
    defaultConfig: { threshold: 24, thresholdUnit: "hours", cooldownMinutes: 360 },
    evaluate: (snapshot, config) => {
      const cutoff = snapshot.now.getTime() - (config.threshold ?? 24) * 3600000;
      const recentFiles = snapshot.driveFiles.filter(
        (f) => f.modifiedAt.getTime() >= cutoff
      );
      return recentFiles.slice(0, 3).map((file) => ({
        ruleId: "drive.newly_modified",
        source: "google_drive",
        title: `Modified document: ${file.name}`,
        description: file.mimeType.replace("application/vnd.google-apps.", "Google "),
        priority: "low" as const,
        relatedResourceType: "drive_file",
        relatedResourceId: file.fileId,
        relatedUrl: file.webUrl,
        dedupKey: `rule:drive.modified:${file.fileId}:${file.modifiedAt.toISOString()}`,
      }));
    },
  },

  // =========================================================================
  // 7. SYSTEM RULES
  // =========================================================================
  {
    ruleId: "system.integration_sync_failure",
    name: "Integration synchronization failure",
    description: "Alerts when any connected integration reports a synchronization error.",
    source: "system",
    priority: "high",
    outputType: "alert",
    defaultEnabled: true,
    defaultConfig: { cooldownMinutes: 120 },
    evaluate: (snapshot) => {
      return snapshot.integrations
        .filter((i) => i.status === "error")
        .map((integ) => ({
          ruleId: "system.integration_sync_failure",
          source: "system",
          title: `Integration sync issue: ${integ.provider}`,
          description: integ.lastError || "Last synchronization failed.",
          priority: "high" as const,
          relatedResourceType: "integration",
          relatedResourceId: integ.provider,
          relatedUrl: "/settings",
          dedupKey: `rule:system.sync_error:${integ.provider}`,
        }));
    },
  },
  {
    ruleId: "system.expired_auth",
    name: "Expired authorization",
    description: "Detects integrations whose authorization token expired or was revoked.",
    source: "system",
    priority: "critical",
    outputType: "alert",
    defaultEnabled: true,
    defaultConfig: { cooldownMinutes: 120 },
    evaluate: (snapshot) => {
      return snapshot.integrations
        .filter(
          (i) =>
            i.status === "error" &&
            i.lastError &&
            /expired|revoked|reconnect|invalid|permission/i.test(i.lastError)
        )
        .map((integ) => ({
          ruleId: "system.expired_auth",
          source: "system",
          title: `Reconnect required: ${integ.provider}`,
          description: integ.lastError || "Authorization requires reconnection.",
          priority: "critical" as const,
          relatedResourceType: "integration",
          relatedResourceId: integ.provider,
          relatedUrl: "/settings",
          dedupKey: `rule:system.expired_auth:${integ.provider}`,
        }));
    },
  },
  {
    ruleId: "system.stale_integration",
    name: "Stale integration data",
    description: "Flags connected integrations not synchronized within the configured hour window.",
    source: "system",
    priority: "low",
    outputType: "insight",
    defaultEnabled: true,
    defaultConfig: { threshold: 48, thresholdUnit: "hours", cooldownMinutes: 720 },
    evaluate: (snapshot, config) => {
      const staleHours = config.threshold ?? 48;
      const cutoff = snapshot.now.getTime() - staleHours * 3600000;
      return snapshot.integrations
        .filter(
          (i) =>
            i.status === "connected" &&
            (!i.lastSyncAt || i.lastSyncAt.getTime() < cutoff)
        )
        .map((integ) => ({
          ruleId: "system.stale_integration",
          source: "system",
          title: `Stale sync: ${integ.provider}`,
          description: integ.lastSyncAt
            ? `Last synced more than ${staleHours} hours ago.`
            : "Connected, but not synchronized yet.",
          priority: "low" as const,
          relatedResourceType: "integration",
          relatedResourceId: integ.provider,
          relatedUrl: "/settings",
          dedupKey: `rule:system.stale:${integ.provider}`,
        }));
    },
  },
  {
    ruleId: "system.ai_budget_exhausted",
    name: "AI usage budget exhaustion",
    description: "Notifies when daily Gemini AI request quota is exhausted.",
    source: "system",
    priority: "medium",
    outputType: "alert",
    defaultEnabled: true,
    defaultConfig: { cooldownMinutes: 720 },
    evaluate: (snapshot) => {
      if (!snapshot.aiQuota.exhausted) return [];
      const todayKey = getLocalDateKey(snapshot.now, snapshot.timezone);
      return [
        {
          ruleId: "system.ai_budget_exhausted",
          source: "system",
          title: `Daily AI quota reached (${snapshot.aiQuota.usedToday}/${snapshot.aiQuota.dailyLimit})`,
          description:
            "Gemini calls are paused for today. Deterministic rules and workspace CRUD remain active.",
          priority: "medium",
          relatedResourceType: "settings",
          relatedResourceId: "ai_quota",
          relatedUrl: "/settings",
          dedupKey: `rule:system.ai_quota:${todayKey}`,
        },
      ];
    },
  },
];
