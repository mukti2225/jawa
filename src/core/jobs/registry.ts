import { and, eq, inArray, lt, lte, sql } from "drizzle-orm";
import { db } from "@/db";
import {
  integrations,
  intelligenceInsights,
  jobExecutions,
  observerEvents,
  ruleExecutionLogs,
} from "@/db/schema";
import { isGitHubConfigured } from "@/core/integrations/github";
import {
  getGitHubIntegration,
  syncGitHubRepositories,
} from "@/core/integrations/github-sync";
import { syncGmailMetadata } from "@/core/integrations/gmail";
import { syncGoogleCalendar } from "@/core/integrations/google-calendar";
import { syncDriveMetadata } from "@/core/integrations/google-drive";
import { runObserver } from "@/core/observer";
import { runIntelligenceCycle } from "@/core/rules/engine";
import { runScheduledBriefingIfDue } from "@/core/intelligence/engine";
import type { BriefingType } from "@/core/intelligence/types";
import { profiles } from "@/db/schema";
import { runPatternDetection } from "@/core/proactive/pattern-engine";
import { evaluateAllGoals } from "@/core/proactive/goal-engine";
import {
  generateProactiveRecommendations,
  resolveOutdatedRecommendations,
} from "@/core/proactive/recommendation-engine";
import {
  cleanupExpiredNotifications,
  cleanupExpiredSubscriptions,
  processNotificationQueue,
  retryFailedNotifications,
} from "@/core/notifications/engine";

export interface JobExecutionContext {
  ownerId: string;
  timezone: string;
  aiDailyLimit: number;
  now: Date;
}

export interface JobHandlerResult {
  status: "completed" | "skipped";
  summary: string;
  aiCallsUsed: number;
}

export interface JobDefinition {
  jobId: string;
  name: string;
  description: string;
  defaultIntervalMinutes: number;
  defaultEnabled: boolean;
  timeoutMs: number;
  maxRetries: number;
  priority: number;
  dependsOn: string[];
  handler: (ctx: JobExecutionContext) => Promise<JobHandlerResult>;
}

async function isGoogleIntegrationConnected(
  ownerId: string,
  provider: "google_calendar" | "gmail" | "google_drive"
): Promise<boolean> {
  const [row] = await db
    .select({ status: integrations.status })
    .from(integrations)
    .where(
      and(eq(integrations.ownerId, ownerId), eq(integrations.provider, provider))
    )
    .limit(1);
  return row?.status === "connected";
}

export const JOB_REGISTRY: readonly JobDefinition[] = [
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
    handler: async (ctx) => {
      if (!(await isGoogleIntegrationConnected(ctx.ownerId, "google_calendar"))) {
        return {
          status: "skipped",
          summary: "Google Calendar not connected.",
          aiCallsUsed: 0,
        };
      }
      const res = await syncGoogleCalendar(ctx.ownerId);
      return {
        status: "completed",
        summary: `Checked ${res.syncedEvents} events, ${res.insertedEvents} new.`,
        aiCallsUsed: 0,
      };
    },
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
    handler: async (ctx) => {
      if (!(await isGoogleIntegrationConnected(ctx.ownerId, "gmail"))) {
        return {
          status: "skipped",
          summary: "Gmail not connected.",
          aiCallsUsed: 0,
        };
      }
      const res = await syncGmailMetadata(ctx.ownerId);
      return {
        status: "completed",
        summary: `Checked ${res.checkedMessages} messages, ${res.unreadCount} unread.`,
        aiCallsUsed: 0,
      };
    },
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
    handler: async (ctx) => {
      if (!isGitHubConfigured()) {
        return {
          status: "skipped",
          summary: "GITHUB_TOKEN not configured.",
          aiCallsUsed: 0,
        };
      }
      const integ = await getGitHubIntegration(ctx.ownerId);
      if (!integ || integ.status !== "connected") {
        return {
          status: "skipped",
          summary: "GitHub integration not verified yet.",
          aiCallsUsed: 0,
        };
      }
      const res = await syncGitHubRepositories(ctx.ownerId);
      return {
        status: "completed",
        summary: `Synced ${res.syncedRepos} repos, ${res.insertedEvents} new events.`,
        aiCallsUsed: 0,
      };
    },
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
    handler: async (ctx) => {
      if (!(await isGoogleIntegrationConnected(ctx.ownerId, "google_drive"))) {
        return {
          status: "skipped",
          summary: "Google Drive not connected.",
          aiCallsUsed: 0,
        };
      }
      const res = await syncDriveMetadata(ctx.ownerId);
      return {
        status: "completed",
        summary: `Indexed ${res.checkedFiles} Drive files.`,
        aiCallsUsed: 0,
      };
    },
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
    handler: async (ctx) => {
      const res = await runObserver(
        ctx.ownerId,
        ctx.timezone,
        ctx.aiDailyLimit,
        ctx.now
      );
      return {
        status: "completed",
        summary: `Observed ${res.eventsDetected} signals, ${res.eventsRecorded} newly recorded.`,
        aiCallsUsed: 0,
      };
    },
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
    handler: async (ctx) => {
      const res = await runIntelligenceCycle({
        ownerId: ctx.ownerId,
        timezone: ctx.timezone,
        aiDailyLimit: ctx.aiDailyLimit,
        trigger: "scheduled",
      });
      return {
        status: "completed",
        summary: `${res.rulesEvaluated} rules evaluated: ${res.insightsCreated} new, ${res.insightsResolved} resolved.`,
        aiCallsUsed: 0,
      };
    },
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
    handler: async (ctx) => {
      const expired = await db
        .update(intelligenceInsights)
        .set({ status: "resolved", resolvedAt: ctx.now, updatedAt: ctx.now })
        .where(
          and(
            eq(intelligenceInsights.ownerId, ctx.ownerId),
            inArray(intelligenceInsights.status, ["new", "read"]),
            lt(intelligenceInsights.expiresAt, ctx.now)
          )
        )
        .returning({ id: intelligenceInsights.id });

      const woken = await db
        .update(intelligenceInsights)
        .set({ status: "new", snoozedUntil: null, updatedAt: ctx.now })
        .where(
          and(
            eq(intelligenceInsights.ownerId, ctx.ownerId),
            eq(intelligenceInsights.status, "snoozed"),
            lte(intelligenceInsights.snoozedUntil, ctx.now)
          )
        )
        .returning({ id: intelligenceInsights.id });

      return {
        status: "completed",
        summary: `Resolved ${expired.length} expired, woke ${woken.length} snoozed insights.`,
        aiCallsUsed: 0,
      };
    },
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
    handler: async (ctx) => {
      await db.execute(sql`SELECT 1`);
      const integRows = await db
        .select({
          provider: integrations.provider,
          status: integrations.status,
        })
        .from(integrations)
        .where(eq(integrations.ownerId, ctx.ownerId));

      const connected = integRows.filter((i) => i.status === "connected").length;
      const errored = integRows.filter((i) => i.status === "error").length;

      return {
        status: "completed",
        summary: `Neon OK · ${connected} connected, ${errored} errored integrations.`,
        aiCallsUsed: 0,
      };
    },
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
    handler: async (ctx) => {
      const cutoff = new Date(ctx.now.getTime() - 30 * 86400 * 1000);
      const [delJobs, delRules, delObs] = await Promise.all([
        db
          .delete(jobExecutions)
          .where(
            and(
              eq(jobExecutions.ownerId, ctx.ownerId),
              lt(jobExecutions.startedAt, cutoff)
            )
          )
          .returning({ id: jobExecutions.id }),
        db
          .delete(ruleExecutionLogs)
          .where(
            and(
              eq(ruleExecutionLogs.ownerId, ctx.ownerId),
              lt(ruleExecutionLogs.executedAt, cutoff)
            )
          )
          .returning({ id: ruleExecutionLogs.id }),
        db
          .delete(observerEvents)
          .where(
            and(
              eq(observerEvents.ownerId, ctx.ownerId),
              lt(observerEvents.observedAt, cutoff)
            )
          )
          .returning({ id: observerEvents.id }),
      ]);

      return {
        status: "completed",
        summary: `Pruned ${delJobs.length} job logs, ${delRules.length} rule logs, ${delObs.length} observer events.`,
        aiCallsUsed: 0,
      };
    },
  },
  ...(
    [
      {
        jobId: "generate_morning_briefing",
        name: "Generate Morning Briefing",
        description: "Generates the 07:00 WIB Morning Briefing when due.",
        briefingType: "morning_briefing" as BriefingType,
        priority: 62,
        interval: 30,
      },
      {
        jobId: "generate_midday_check",
        name: "Generate Midday Check",
        description: "Generates the 12:00 WIB deterministic Midday Check when due.",
        briefingType: "midday_check" as BriefingType,
        priority: 64,
        interval: 30,
      },
      {
        jobId: "generate_progress_review",
        name: "Generate Progress Review",
        description: "Generates the 18:00 WIB deterministic Project Progress Review when due.",
        briefingType: "progress_review" as BriefingType,
        priority: 66,
        interval: 30,
      },
      {
        jobId: "generate_daily_recap",
        name: "Generate Daily Recap",
        description: "Generates the 22:00 WIB Daily Recap when due.",
        briefingType: "daily_recap" as BriefingType,
        priority: 68,
        interval: 30,
      },
      {
        jobId: "generate_weekly_review",
        name: "Generate Weekly Review",
        description: "Generates the Sunday 20:00 WIB Weekly Intelligence Review when due.",
        briefingType: "weekly_review" as BriefingType,
        priority: 69,
        interval: 60,
      },
    ] as const
  ).map((b) => ({
    jobId: b.jobId,
    name: b.name,
    description: b.description,
    defaultIntervalMinutes: b.interval,
    defaultEnabled: true,
    timeoutMs: 15000,
    maxRetries: 2,
    priority: b.priority,
    dependsOn: ["evaluate_rules"],
    handler: async (ctx: JobExecutionContext): Promise<JobHandlerResult> =>
      runScheduledBriefingIfDue({
        ownerId: ctx.ownerId,
        briefingType: b.briefingType,
        now: ctx.now,
      }),
  })),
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
    handler: async (ctx) => {
      const res = await runPatternDetection(ctx.ownerId);
      return {
        status: "completed",
        summary: `Evaluated ${res.patternsDetected} activity pattern(s).`,
        aiCallsUsed: 0,
      };
    },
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
    handler: async (ctx) => {
      const res = await evaluateAllGoals(ctx.ownerId);
      return {
        status: "completed",
        summary: `Evaluated ${res.evaluatedCount} active goal(s).`,
        aiCallsUsed: 0,
      };
    },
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
    handler: async (ctx) => {
      const [profile] = await db
        .select()
        .from(profiles)
        .where(eq(profiles.id, ctx.ownerId))
        .limit(1);
      if (!profile) {
        return { status: "skipped", summary: "Owner profile not found.", aiCallsUsed: 0 };
      }
      const res = await generateProactiveRecommendations({
        profile,
        trigger: "scheduled",
        allowAi: true,
      });
      return {
        status: "completed",
        summary: `Generated/updated ${res.createdOrUpdated} recommendation(s) (${res.aiCallsUsed} AI call).`,
        aiCallsUsed: res.aiCallsUsed,
      };
    },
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
    handler: async (ctx) => {
      const res = await resolveOutdatedRecommendations(ctx.ownerId);
      return {
        status: "completed",
        summary: `Expired ${res.resolved} recommendation(s), woke ${res.wokenFromSnooze} snoozed.`,
        aiCallsUsed: 0,
      };
    },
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
    handler: async (ctx) => {
      const res = await processNotificationQueue(ctx.ownerId);
      return {
        status: "completed",
        summary: `Collected ${res.collected}, processed ${res.processed}, push accepted ${res.acceptedByProvider}, suppressed ${res.suppressed}.`,
        aiCallsUsed: 0,
      };
    },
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
    handler: async (ctx) => {
      const res = await retryFailedNotifications(ctx.ownerId);
      return {
        status: "completed",
        summary: `Retried ${res.retried} failed deliveries (${res.succeeded} accepted).`,
        aiCallsUsed: 0,
      };
    },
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
    handler: async (ctx) => {
      const res = await cleanupExpiredSubscriptions(ctx.ownerId);
      return {
        status: "completed",
        summary: `Cleaned ${res.cleaned} expired push subscription(s).`,
        aiCallsUsed: 0,
      };
    },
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
    handler: async (ctx) => {
      const res = await cleanupExpiredNotifications(ctx.ownerId);
      return {
        status: "completed",
        summary: `Marked ${res.expiredCount} expired notification(s).`,
        aiCallsUsed: 0,
      };
    },
  },
];

export const JOB_DEFINITION_MAP = new Map<string, JobDefinition>(
  JOB_REGISTRY.map((job) => [job.jobId, job])
);
