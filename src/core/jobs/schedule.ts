import type { BackgroundJobRow } from "../../db/schema.ts";

export interface JobScheduleSpec {
  jobId: string;
  name: string;
  description: string;
  defaultIntervalMinutes: number;
  defaultEnabled: boolean;
  timeoutMs: number;
  maxRetries: number;
  priority: number;
  dependsOn: string[];
}

export const JOB_SPECS: readonly JobScheduleSpec[] = [
  {
    jobId: "sync_google_calendar",
    name: "Sync Google Calendar",
    description: "Synchronizes upcoming read-only Calendar events (next 14 days).",
    defaultIntervalMinutes: 30,
    defaultEnabled: true,
    timeoutMs: 12000,
    maxRetries: 3,
    priority: 10,
    dependsOn: [],
  },
  {
    jobId: "sync_gmail",
    name: "Sync Gmail Metadata",
    description: "Synchronizes bounded inbox metadata (unread, important, starred).",
    defaultIntervalMinutes: 60,
    defaultEnabled: true,
    timeoutMs: 14000,
    maxRetries: 3,
    priority: 20,
    dependsOn: [],
  },
  {
    jobId: "sync_github",
    name: "Sync GitHub Activity",
    description: "Synchronizes commits, open issues, and PRs for tracked repositories.",
    defaultIntervalMinutes: 120,
    defaultEnabled: true,
    timeoutMs: 14000,
    maxRetries: 3,
    priority: 30,
    dependsOn: [],
  },
  {
    jobId: "sync_google_drive",
    name: "Sync Google Drive Metadata",
    description: "Indexes recently modified Drive file metadata (no downloads).",
    defaultIntervalMinutes: 240,
    defaultEnabled: true,
    timeoutMs: 12000,
    maxRetries: 3,
    priority: 40,
    dependsOn: [],
  },
  {
    jobId: "run_observer",
    name: "Run Observer Engine",
    description: "Collects workspace & integration snapshot and records deduplicated observer events.",
    defaultIntervalMinutes: 30,
    defaultEnabled: true,
    timeoutMs: 10000,
    maxRetries: 2,
    priority: 50,
    dependsOn: ["sync_google_calendar", "sync_gmail", "sync_github", "sync_google_drive"],
  },
  {
    jobId: "evaluate_rules",
    name: "Evaluate Rule Engine",
    description: "Evaluates enabled deterministic rules, updates insights, and resolves outdated items.",
    defaultIntervalMinutes: 30,
    defaultEnabled: true,
    timeoutMs: 12000,
    maxRetries: 2,
    priority: 60,
    dependsOn: ["run_observer"],
  },
  {
    jobId: "resolve_expired_insights",
    name: "Resolve Expired Insights",
    description: "Resolves time-bound insights past expiration and wakes expired snoozes.",
    defaultIntervalMinutes: 60,
    defaultEnabled: true,
    timeoutMs: 8000,
    maxRetries: 2,
    priority: 70,
    dependsOn: [],
  },
  {
    jobId: "system_health_check",
    name: "System Health Check",
    description: "Verifies Neon PostgreSQL connectivity and summarizes integration health.",
    defaultIntervalMinutes: 360,
    defaultEnabled: true,
    timeoutMs: 8000,
    maxRetries: 2,
    priority: 80,
    dependsOn: [],
  },
  {
    jobId: "cleanup_job_logs",
    name: "Cleanup Old Job & Observer Logs",
    description: "Prunes job executions, rule logs, and observer events older than 30 days.",
    defaultIntervalMinutes: 1440,
    defaultEnabled: true,
    timeoutMs: 10000,
    maxRetries: 2,
    priority: 90,
    dependsOn: [],
  },
  {
    jobId: "generate_morning_briefing",
    name: "Generate Morning Briefing",
    description: "Generates the 07:00 WIB Morning Briefing when due.",
    defaultIntervalMinutes: 30,
    defaultEnabled: true,
    timeoutMs: 15000,
    maxRetries: 2,
    priority: 62,
    dependsOn: ["evaluate_rules"],
  },
  {
    jobId: "generate_midday_check",
    name: "Generate Midday Check",
    description: "Generates the 12:00 WIB deterministic Midday Check when due.",
    defaultIntervalMinutes: 30,
    defaultEnabled: true,
    timeoutMs: 12000,
    maxRetries: 2,
    priority: 64,
    dependsOn: ["evaluate_rules"],
  },
  {
    jobId: "generate_progress_review",
    name: "Generate Progress Review",
    description: "Generates the 18:00 WIB deterministic Project Progress Review when due.",
    defaultIntervalMinutes: 30,
    defaultEnabled: true,
    timeoutMs: 12000,
    maxRetries: 2,
    priority: 66,
    dependsOn: ["evaluate_rules"],
  },
  {
    jobId: "generate_daily_recap",
    name: "Generate Daily Recap",
    description: "Generates the 22:00 WIB Daily Recap when due.",
    defaultIntervalMinutes: 30,
    defaultEnabled: true,
    timeoutMs: 15000,
    maxRetries: 2,
    priority: 68,
    dependsOn: ["evaluate_rules"],
  },
  {
    jobId: "generate_weekly_review",
    name: "Generate Weekly Review",
    description: "Generates the Sunday 20:00 WIB Weekly Intelligence Review when due.",
    defaultIntervalMinutes: 60,
    defaultEnabled: true,
    timeoutMs: 15000,
    maxRetries: 2,
    priority: 69,
    dependsOn: ["evaluate_rules"],
  },
  {
    jobId: "detect_activity_patterns",
    name: "Detect Activity Patterns",
    description: "Analyzes authorized workspace & integration history for deterministic patterns.",
    defaultIntervalMinutes: 360,
    defaultEnabled: true,
    timeoutMs: 10000,
    maxRetries: 2,
    priority: 150,
    dependsOn: ["run_observer"],
  },
  {
    jobId: "evaluate_goal_progress",
    name: "Evaluate Goal Progress",
    description: "Calculates deterministic progress and risk across active personal goals.",
    defaultIntervalMinutes: 1440,
    defaultEnabled: true,
    timeoutMs: 8000,
    maxRetries: 2,
    priority: 160,
    dependsOn: [],
  },
  {
    jobId: "generate_proactive_recommendations",
    name: "Generate Proactive Recommendations",
    description: "Synthesizes ranked, evidence-backed recommendations and action proposals.",
    defaultIntervalMinutes: 1440,
    defaultEnabled: true,
    timeoutMs: 15000,
    maxRetries: 2,
    priority: 170,
    dependsOn: ["detect_activity_patterns", "evaluate_goal_progress"],
  },
  {
    jobId: "resolve_outdated_recommendations",
    name: "Resolve Outdated Recommendations",
    description: "Expires outdated recommendations and wakes expired snoozes.",
    defaultIntervalMinutes: 60,
    defaultEnabled: true,
    timeoutMs: 8000,
    maxRetries: 2,
    priority: 180,
    dependsOn: [],
  },
  {
    jobId: "process_notification_queue",
    name: "Process Notification Queue",
    description: "Collects eligible notifications and delivers via in-app & Web Push respecting quiet hours.",
    defaultIntervalMinutes: 15,
    defaultEnabled: true,
    timeoutMs: 12000,
    maxRetries: 2,
    priority: 190,
    dependsOn: ["evaluate_rules"],
  },
  {
    jobId: "retry_failed_notifications",
    name: "Retry Failed Notifications",
    description: "Retries failed Web Push deliveries up to max attempts.",
    defaultIntervalMinutes: 30,
    defaultEnabled: true,
    timeoutMs: 10000,
    maxRetries: 2,
    priority: 200,
    dependsOn: [],
  },
  {
    jobId: "cleanup_expired_subscriptions",
    name: "Cleanup Expired Subscriptions",
    description: "Removes expired Web Push device subscriptions older than 14 days.",
    defaultIntervalMinutes: 1440,
    defaultEnabled: true,
    timeoutMs: 8000,
    maxRetries: 2,
    priority: 210,
    dependsOn: [],
  },
  {
    jobId: "cleanup_expired_notifications",
    name: "Cleanup Expired Notifications",
    description: "Marks past-expiration notifications as expired.",
    defaultIntervalMinutes: 1440,
    defaultEnabled: true,
    timeoutMs: 8000,
    maxRetries: 2,
    priority: 220,
    dependsOn: [],
  },
];

export const JOB_SPEC_MAP = new Map<string, JobScheduleSpec>(
  JOB_SPECS.map((s) => [s.jobId, s])
);

export function computeNextRunAt(now: Date, intervalMinutes: number): Date {
  return new Date(now.getTime() + Math.max(intervalMinutes, 1) * 60_000);
}

export function computeBackoffNextRetry(
  now: Date,
  attemptCount: number,
  maxIntervalMinutes: number
): Date {
  const backoffMinutes = Math.min(
    Math.max(maxIntervalMinutes, 5),
    5 * Math.pow(2, Math.max(attemptCount - 1, 0))
  );
  return new Date(now.getTime() + backoffMinutes * 60_000);
}

export function selectDueJobs(
  rows: BackgroundJobRow[],
  now: Date,
  maxJobs = 9
): BackgroundJobRow[] {
  const nowMs = now.getTime();
  return rows
    .filter((row) => row.enabled && row.nextRunAt.getTime() <= nowMs)
    .sort((a, b) => {
      const pA = JOB_SPEC_MAP.get(a.jobId)?.priority ?? 999;
      const pB = JOB_SPEC_MAP.get(b.jobId)?.priority ?? 999;
      if (pA !== pB) return pA - pB;
      return a.nextRunAt.getTime() - b.nextRunAt.getTime();
    })
    .slice(0, maxJobs);
}
