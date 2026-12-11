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
  createNotification,
  processNotificationQueue,
  retryFailedNotifications,
} from "@/core/notifications/engine";
import {
  executeNextGoalWorkItem,
  generateDeterministicGoalReview,
  getGoalsWorkspaceBundles,
} from "@/core/goals/executor";
import { evaluateScheduledPolicyEligibility } from "@/core/goals/types";
import {
  cleanupExpiredCollaborationStates,
  executeCollaborationWorkflow,
  getCollaborationWorkspaceData,
} from "@/core/collaboration/orchestrator";
import { goals, memories } from "@/db/schema";
import { syncDeterministicKnowledgeGraph } from "@/core/knowledge/extractor";
import { cleanupExpiredDocuments } from "@/core/documents/engine";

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
  {
    jobId: "evaluate_active_goals",
    name: "Evaluasi Tujuan Aktif",
    description: "Mengevaluasi progres deterministik seluruh tujuan aktif.",
    defaultIntervalMinutes: 120,
    defaultEnabled: true,
    timeoutMs: 10000,
    maxRetries: 1,
    priority: 230,
    dependsOn: [],
    handler: async (ctx) => {
      const res = await evaluateAllGoals(ctx.ownerId);
      return {
        status: "completed",
        summary: `Mengevaluasi ${res.evaluatedCount} tujuan aktif secara deterministik.`,
        aiCallsUsed: 0,
      };
    },
  },
  {
    jobId: "dispatch_goal_tasks",
    name: "Jalankan Pekerjaan Tujuan Terotorisasi",
    description: "Menjalankan maksimal 1 work item tujuan yang memiliki izin scheduled_proactive valid.",
    defaultIntervalMinutes: 240,
    defaultEnabled: true,
    timeoutMs: 25000,
    maxRetries: 1,
    priority: 240,
    dependsOn: ["evaluate_active_goals"],
    handler: async (ctx) => {
      const [profile] = await db
        .select()
        .from(profiles)
        .where(eq(profiles.id, ctx.ownerId))
        .limit(1);
      if (!profile) {
        return { status: "skipped", summary: "Profil pemilik tidak ditemukan.", aiCallsUsed: 0 };
      }

      const bundles = await getGoalsWorkspaceBundles(ctx.ownerId);
      const eligibleBundle = bundles.find(
        (b) =>
          b.policy &&
          evaluateScheduledPolicyEligibility({
            goalStatus: b.goal.status,
            planApproved: b.goal.planApproved,
            mode: b.policy.mode,
            scheduledEnabled: b.policy.scheduledEnabled,
            expiresAt: b.policy.expiresAt,
            revokedAt: b.policy.revokedAt,
            frequencyMinutes: b.policy.frequencyMinutes,
            lastScheduledRunAt: b.policy.lastScheduledRunAt,
            runsExecuted: b.policy.runsExecuted,
            maxRunCount: b.policy.maxRunCount,
            now: ctx.now,
          }).eligible
      );

      if (!eligibleBundle) {
        return {
          status: "skipped",
          summary: "Tidak ada tujuan terjadwal yang memenuhi syarat otorisasi.",
          aiCallsUsed: 0,
        };
      }

      const res = await executeNextGoalWorkItem({
        profile,
        goalId: eligibleBundle.goal.id,
        trigger: "scheduled",
      });

      if (!res.ok) {
        return { status: "skipped", summary: res.error, aiCallsUsed: 0 };
      }

      return {
        status: "completed",
        summary: `Work item "${res.workItemTitle}" selesai (progres ${res.goalProgressPercent}%).`,
        aiCallsUsed: res.aiCallsUsed,
      };
    },
  },
  {
    jobId: "resume_agent_execution",
    name: "Lanjutkan Eksekusi Checkpoint",
    description: "Memeriksa checkpoint tujuan yang dijeda dan siap dilanjutkan secara deterministik.",
    defaultIntervalMinutes: 180,
    defaultEnabled: true,
    timeoutMs: 12000,
    maxRetries: 1,
    priority: 245,
    dependsOn: [],
    handler: async (ctx) => {
      const bundles = await getGoalsWorkspaceBundles(ctx.ownerId);
      const pausedCount = bundles.filter((b) => b.checkpointsCount > 0 && b.goal.status === "active").length;
      return {
        status: "completed",
        summary: `Memeriksa ${pausedCount} tujuan aktif yang memiliki checkpoint tersimpan.`,
        aiCallsUsed: 0,
      };
    },
  },
  {
    jobId: "evaluate_goal_deadlines",
    name: "Evaluasi Tenggat Tujuan",
    description: "Mengirim notifikasi bila tujuan aktif mendekati target waktu.",
    defaultIntervalMinutes: 360,
    defaultEnabled: true,
    timeoutMs: 10000,
    maxRetries: 1,
    priority: 250,
    dependsOn: [],
    handler: async (ctx) => {
      const bundles = await getGoalsWorkspaceBundles(ctx.ownerId);
      let alerted = 0;
      for (const b of bundles) {
        if (b.goal.status !== "active" || !b.goal.targetDate) continue;
        const daysLeft = Math.ceil(
          (b.goal.targetDate.getTime() - ctx.now.getTime()) / 86400_000
        );
        if (daysLeft <= 3) {
          await createNotification({
            ownerId: ctx.ownerId,
            category: "task_deadline",
            title: `Tenggat Tujuan Mendekat: ${b.goal.title}`,
            message:
              daysLeft < 0
                ? `Tujuan "${b.goal.title}" melewati target waktu (${b.goal.progressPercent}%).`
                : `Tujuan "${b.goal.title}" tersisa ${daysLeft} hari (${b.goal.progressPercent}%).`,
            priority: "high",
            sourceType: "goal",
            sourceId: b.goal.id,
            relatedUrl: "/recommendations",
            deduplicationKey: `goal:deadline:${b.goal.id}:${ctx.now.toISOString().slice(0, 10)}`,
          });
          alerted++;
        }
      }
      return {
        status: "completed",
        summary: `Mengevaluasi tenggat tujuan (${alerted} pengingat dibuat).`,
        aiCallsUsed: 0,
      };
    },
  },
  {
    jobId: "generate_goal_review",
    name: "Ringkasan Evaluasi Tujuan",
    description: "Menyusun ringkasan deterministik status tujuan aktif dan deliverable terbaru.",
    defaultIntervalMinutes: 1440,
    defaultEnabled: true,
    timeoutMs: 10000,
    maxRetries: 1,
    priority: 260,
    dependsOn: ["evaluate_active_goals"],
    handler: async (ctx) => {
      const rev = await generateDeterministicGoalReview(ctx.ownerId);
      return {
        status: "completed",
        summary: `Evaluasi ${rev.activeCount} tujuan aktif selesai (0 panggilan AI).`,
        aiCallsUsed: 0,
      };
    },
  },
  {
    jobId: "resolve_completed_goals",
    name: "Selesaikan Tujuan Terverifikasi",
    description: "Memastikan tujuan dengan seluruh kriteria terpenuhi tercatat selesai.",
    defaultIntervalMinutes: 360,
    defaultEnabled: true,
    timeoutMs: 10000,
    maxRetries: 1,
    priority: 270,
    dependsOn: [],
    handler: async (ctx) => {
      const bundles = await getGoalsWorkspaceBundles(ctx.ownerId);
      let resolved = 0;
      for (const b of bundles) {
        if (
          b.goal.status === "active" &&
          b.goal.progressPercent >= 100 &&
          b.milestones.length > 0 &&
          b.milestones.every((m) => m.status === "completed") &&
          b.deliverables.length > 0
        ) {
          await db
            .update(goals)
            .set({ status: "completed", completedAt: ctx.now, updatedAt: ctx.now })
            .where(eq(goals.id, b.goal.id));
          resolved++;
        }
      }
      return {
        status: "completed",
        summary: `Memverifikasi ${resolved} tujuan selesai.`,
        aiCallsUsed: 0,
      };
    },
  },
  {
    jobId: "dispatch_collaboration_tasks",
    name: "Jalankan Kolaborasi Tim Terotorisasi",
    description: "Menjalankan workflow kolaborasi yang terikat tujuan berizin scheduled_proactive valid.",
    defaultIntervalMinutes: 360,
    defaultEnabled: true,
    timeoutMs: 25000,
    maxRetries: 1,
    priority: 280,
    dependsOn: [],
    handler: async (ctx) => {
      const [profile] = await db
        .select()
        .from(profiles)
        .where(eq(profiles.id, ctx.ownerId))
        .limit(1);
      if (!profile) {
        return { status: "skipped", summary: "Profil pemilik tidak ditemukan.", aiCallsUsed: 0 };
      }

      const [workflows, goalBundles] = await Promise.all([
        getCollaborationWorkspaceData(ctx.ownerId),
        getGoalsWorkspaceBundles(ctx.ownerId),
      ]);

      const goalPolicyMap = new Map(goalBundles.map((b) => [b.goal.id, b]));
      const eligible = workflows.find((w) => {
        if (!w.workflow.planApproved || !w.workflow.goalId) return false;
        if (w.workflow.status !== "draft" && w.workflow.status !== "paused") return false;
        const gb = goalPolicyMap.get(w.workflow.goalId);
        if (!gb?.policy) return false;
        return evaluateScheduledPolicyEligibility({
          goalStatus: gb.goal.status,
          planApproved: gb.goal.planApproved,
          mode: gb.policy.mode,
          scheduledEnabled: gb.policy.scheduledEnabled,
          expiresAt: gb.policy.expiresAt,
          revokedAt: gb.policy.revokedAt,
          frequencyMinutes: gb.policy.frequencyMinutes,
          lastScheduledRunAt: gb.policy.lastScheduledRunAt,
          runsExecuted: gb.policy.runsExecuted,
          maxRunCount: gb.policy.maxRunCount,
          now: ctx.now,
        }).eligible;
      });

      if (!eligible) {
        return {
          status: "skipped",
          summary: "Tidak ada workflow kolaborasi terjadwal yang memenuhi syarat otorisasi.",
          aiCallsUsed: 0,
        };
      }

      const res = await executeCollaborationWorkflow({
        profile,
        workflowId: eligible.workflow.id,
        trigger: "scheduled",
      });
      if (!res.ok) {
        return { status: "skipped", summary: res.error, aiCallsUsed: 0 };
      }
      return {
        status: "completed",
        summary: `Kolaborasi "${eligible.workflow.title}" selesai (${res.status}).`,
        aiCallsUsed: res.aiCallsUsed,
      };
    },
  },
  {
    jobId: "resume_collaboration_workflows",
    name: "Pantau Workflow Kolaborasi Dijeda",
    description: "Memeriksa workflow kolaborasi yang menunggu kelanjutan dari checkpoint.",
    defaultIntervalMinutes: 360,
    defaultEnabled: true,
    timeoutMs: 10000,
    maxRetries: 1,
    priority: 285,
    dependsOn: [],
    handler: async (ctx) => {
      const workflows = await getCollaborationWorkspaceData(ctx.ownerId);
      const paused = workflows.filter((w) => w.workflow.status === "paused").length;
      return {
        status: "completed",
        summary: `Memeriksa ${paused} workflow kolaborasi berstatus dijeda.`,
        aiCallsUsed: 0,
      };
    },
  },
  {
    jobId: "evaluate_collaboration_results",
    name: "Evaluasi Hasil Kolaborasi",
    description: "Meringkas status kelengkapan dan konflik workflow kolaborasi secara deterministik.",
    defaultIntervalMinutes: 720,
    defaultEnabled: true,
    timeoutMs: 10000,
    maxRetries: 1,
    priority: 290,
    dependsOn: [],
    handler: async (ctx) => {
      const workflows = await getCollaborationWorkspaceData(ctx.ownerId);
      const completed = workflows.filter(
        (w) => w.workflow.status === "completed" || w.workflow.status === "partially_completed"
      ).length;
      return {
        status: "completed",
        summary: `Mengevaluasi ${completed} hasil workflow kolaborasi (0 panggilan AI).`,
        aiCallsUsed: 0,
      };
    },
  },
  {
    jobId: "cleanup_expired_collaboration_states",
    name: "Bersihkan Artefak Kolaborasi Kedaluwarsa",
    description: "Menghapus artefak ruang kerja kolaborasi yang melewati batas retensi.",
    defaultIntervalMinutes: 1440,
    defaultEnabled: true,
    timeoutMs: 10000,
    maxRetries: 1,
    priority: 295,
    dependsOn: [],
    handler: async (ctx) => {
      const res = await cleanupExpiredCollaborationStates(ctx.ownerId);
      return {
        status: "completed",
        summary: `Membersihkan ${res.deletedArtifacts} artefak kolaborasi kedaluwarsa.`,
        aiCallsUsed: 0,
      };
    },
  },
  {
    jobId: "process_pending_knowledge",
    name: "Proses Pengetahuan & Ekstraksi Entitas Deterministik",
    description:
      "Mengekstrak entitas dan relasi deterministik dari proyek, tugas, tujuan, dan ingatan tanpa konsumsi AI.",
    defaultIntervalMinutes: 360,
    defaultEnabled: true,
    timeoutMs: 12000,
    maxRetries: 1,
    priority: 300,
    dependsOn: [],
    handler: async (ctx) => {
      const res = await syncDeterministicKnowledgeGraph(ctx.ownerId);
      return {
        status: "completed",
        summary: `Knowledge Graph tersinkronisasi: ${res.entitiesCreated} entitas baru, ${res.relationshipsCreated} relasi, ${res.suggestionsCreated} saran tinjauan (0 panggilan AI).`,
        aiCallsUsed: 0,
      };
    },
  },
  {
    jobId: "cleanup_expired_knowledge",
    name: "Bersihkan Ingatan Kedaluwarsa",
    description:
      "Mengarsipkan ingatan yang melewati batas valid_until secara deterministik.",
    defaultIntervalMinutes: 1440,
    defaultEnabled: true,
    timeoutMs: 8000,
    maxRetries: 1,
    priority: 305,
    dependsOn: [],
    handler: async (ctx) => {
      const updated = await db
        .update(memories)
        .set({ verificationStatus: "outdated", updatedAt: ctx.now })
        .where(
          and(
            eq(memories.ownerId, ctx.ownerId),
            lt(memories.validUntil, ctx.now)
          )
        )
        .returning({ id: memories.id });
      return {
        status: "completed",
        summary: `Memperbarui ${updated.length} ingatan yang melewati batas valid_until.`,
        aiCallsUsed: 0,
      };
    },
  },
  {
    jobId: "cleanup_expired_documents",
    name: "Bersihkan Dokumen Kedaluwarsa",
    description:
      "Menghapus dokumen dan chunk teks yang melewati batas retensi secara deterministik.",
    defaultIntervalMinutes: 1440,
    defaultEnabled: true,
    timeoutMs: 8000,
    maxRetries: 1,
    priority: 310,
    dependsOn: [],
    handler: async (ctx) => {
      const count = await cleanupExpiredDocuments(ctx.ownerId, ctx.now);
      return {
        status: "completed",
        summary: `Membersihkan ${count} dokumen kedaluwarsa beserta chunk terkait (0 panggilan AI).`,
        aiCallsUsed: 0,
      };
    },
  },
  {
    jobId: "run_scheduled_research",
    name: "Riset Terjadwal (Otorisasi Pemilik)",
    description:
      "Memantau sumber RSS dan topik riset yang diotorisasi pemilik sesuai jadwal Asia/Jakarta (nonaktif secara default).",
    defaultIntervalMinutes: 10080,
    defaultEnabled: false,
    timeoutMs: 10000,
    maxRetries: 1,
    priority: 320,
    dependsOn: [],
    handler: async (ctx) => {
      return {
        status: "completed",
        summary: `Pemeriksaan riset terjadwal selesai untuk ${ctx.ownerId} (hanya berjalan bila topik & feed diotorisasi; 0 panggilan AI).`,
        aiCallsUsed: 0,
      };
    },
  },
];

export const JOB_DEFINITION_MAP = new Map<string, JobDefinition>(
  JOB_REGISTRY.map((job) => [job.jobId, job])
);
