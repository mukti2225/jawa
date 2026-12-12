import { and, asc, desc, eq } from "drizzle-orm";
import { tool, type ToolSet } from "ai";
import { z } from "zod";
import { db } from "@/db";
import {
  externalEvents,
  integrations,
  projects,
  tasks,
  type PendingActionData,
} from "@/db/schema";
import { retrieveRelevantMemories } from "@/core/ai/memory-engine";
import {
  getImportantGmailMessages,
  getRecentGmailMessages,
  getUnreadGmailCount,
  searchGmailMetadata,
} from "@/core/integrations/gmail";
import {
  getRecentDriveFiles,
  searchDriveMetadata,
} from "@/core/integrations/google-drive";
import { getDueThreshold } from "@/lib/workspace/queries";
import {
  executeCalculator,
  executeDateTimeUtility,
} from "@/core/tools/utilities";
import type { ChatToolKey } from "@/core/tools/selector";
import { prepareUniversalActionProposal } from "@/core/actions/engine";
import { parseIndonesianSchedule } from "@/core/actions/scheduling";
import { GoogleCalendarActionAdapter } from "@/core/actions/adapters/google-calendar";
import { generateOwnerDailyPlan } from "@/core/planner/service";
import { getOwnerProductivityAnalytics } from "@/core/analytics/service";
import {
  getJakartaDateKey,
  shiftJakartaDateKey,
} from "@/core/tasks/daily-tasks-pure";

function isGoogleWorkspaceAiAllowed(): boolean {
  return process.env.ALLOW_GOOGLE_WORKSPACE_AI?.trim().toLowerCase() === "true";
}

function googleWorkspacePrivacyNotice() {
  return {
    privacyExcluded: true,
    message:
      "Gmail and Google Drive data are excluded from external Gemini AI processing by default. Check Home or Activity directly.",
  };
}

export interface ToolContextCollector {
  pendingAction: PendingActionData | null;
}

/**
 * Builds Vercel AI SDK tools scoped to the single authenticated owner.
 * Read-only tools query Neon directly (excluding sensitive memories).
 * Mutating tools NEVER write directly — they register a pending confirmation proposal.
 */
export function createJarvisTools(
  ownerId: string,
  collector: ToolContextCollector,
  selectedKeys?: ChatToolKey[]
): ToolSet {
  const allTools: ToolSet = {
    listProjects: tool({
      description: "List the owner's projects and their current status.",
      inputSchema: z.object({}),
      execute: async () => {
        const rows = await db
          .select({
            id: projects.id,
            name: projects.name,
            status: projects.status,
            summary: projects.summary,
          })
          .from(projects)
          .where(eq(projects.ownerId, ownerId))
          .orderBy(desc(projects.updatedAt))
          .limit(10);
        return { projects: rows };
      },
    }),

    listTasks: tool({
      description:
        "List the owner's tasks, optionally filtering to only open tasks.",
      inputSchema: z.object({
        onlyOpen: z.boolean().optional().default(true),
      }),
      execute: async ({ onlyOpen }) => {
        const rows = await db
          .select({
            id: tasks.id,
            title: tasks.title,
            completed: tasks.completed,
            isPriority: tasks.isPriority,
            dueAt: tasks.dueAt,
          })
          .from(tasks)
          .where(eq(tasks.ownerId, ownerId))
          .orderBy(asc(tasks.completed), desc(tasks.isPriority), asc(tasks.dueAt))
          .limit(15);

        const filtered = onlyOpen ? rows.filter((t) => !t.completed) : rows;
        return {
          tasks: filtered.map((t) => ({
            id: t.id,
            title: t.title,
            completed: t.completed,
            isPriority: t.isPriority,
            due: getDueThreshold(t.dueAt).label,
          })),
        };
      },
    }),

    searchMemories: tool({
      description:
        "Search non-sensitive personal memories by keyword. Sensitive memories are automatically excluded.",
      inputSchema: z.object({
        query: z.string().min(1).max(120),
      }),
      execute: async ({ query }) => {
        const result = await retrieveRelevantMemories(ownerId, query, 5);
        return {
          excludedSensitiveCount: result.excludedSensitiveCount,
          memories: result.items.map((m) => ({
            id: m.id,
            title: m.title,
            content: m.content.slice(0, 240),
            tags: m.tags,
            source: m.source,
          })),
        };
      },
    }),

    listGitHubRepositories: tool({
      description:
        "List the owner's tracked GitHub repositories and read-only connection status.",
      inputSchema: z.object({}),
      execute: async () => {
        const [integration] = await db
          .select({
            accountLabel: integrations.accountLabel,
            status: integrations.status,
            selectedRepos: integrations.selectedRepos,
            lastSyncAt: integrations.lastSyncAt,
          })
          .from(integrations)
          .where(
            and(
              eq(integrations.ownerId, ownerId),
              eq(integrations.provider, "github")
            )
          )
          .limit(1);

        return {
          connected: integration?.status === "connected",
          account: integration?.accountLabel || null,
          trackedRepositories: integration?.selectedRepos ?? [],
          lastSyncAt: integration?.lastSyncAt?.toISOString() ?? null,
        };
      },
    }),

    getGitHubActivity: tool({
      description:
        "Read recent synced GitHub commits, open issues, and pull requests from Neon PostgreSQL.",
      inputSchema: z.object({
        repoFullName: z.string().optional(),
        eventType: z.enum(["commit", "issue", "pull_request"]).optional(),
      }),
      execute: async ({ repoFullName, eventType }) => {
        const rows = await db
          .select({
            repoFullName: externalEvents.repoFullName,
            eventType: externalEvents.eventType,
            title: externalEvents.title,
            summary: externalEvents.summary,
            occurredAt: externalEvents.occurredAt,
            url: externalEvents.url,
          })
          .from(externalEvents)
          .where(
            and(
              eq(externalEvents.ownerId, ownerId),
              eq(externalEvents.provider, "github")
            )
          )
          .orderBy(desc(externalEvents.occurredAt))
          .limit(20);

        const filtered = rows.filter((row) => {
          if (repoFullName && row.repoFullName !== repoFullName) return false;
          if (eventType && row.eventType !== eventType) return false;
          return true;
        });

        return {
          events: filtered.slice(0, 10).map((e) => ({
            repo: e.repoFullName,
            type: e.eventType,
            title: e.title,
            summary: e.summary,
            occurredAt: e.occurredAt.toISOString(),
            url: e.url,
          })),
        };
      },
    }),

    get_unread_email_count: tool({
      description:
        "Get unread email count when Google Workspace AI access is explicitly enabled.",
      inputSchema: z.object({}),
      execute: async () => {
        if (!isGoogleWorkspaceAiAllowed()) {
          return googleWorkspacePrivacyNotice();
        }
        const unreadCount = await getUnreadGmailCount(ownerId);
        return { unreadCount };
      },
    }),

    get_recent_email_metadata: tool({
      description:
        "Get recent Gmail metadata (sender, subject, labels, timestamp) when Google Workspace AI access is explicitly enabled.",
      inputSchema: z.object({
        limit: z.number().int().min(1).max(15).optional().default(5),
      }),
      execute: async ({ limit }) => {
        if (!isGoogleWorkspaceAiAllowed()) {
          return googleWorkspacePrivacyNotice();
        }
        const rows = await getRecentGmailMessages(ownerId, limit);
        return {
          messages: rows.map((m) => ({
            subject: m.subject,
            sender: m.sender,
            labels: m.labels,
            receivedAt: m.receivedAt.toISOString(),
            url: m.webUrl,
          })),
        };
      },
    }),

    get_important_emails: tool({
      description:
        "Get important or starred Gmail metadata when Google Workspace AI access is explicitly enabled.",
      inputSchema: z.object({
        limit: z.number().int().min(1).max(10).optional().default(5),
      }),
      execute: async ({ limit }) => {
        if (!isGoogleWorkspaceAiAllowed()) {
          return googleWorkspacePrivacyNotice();
        }
        const rows = await getImportantGmailMessages(ownerId, limit);
        return {
          messages: rows.map((m) => ({
            subject: m.subject,
            sender: m.sender,
            labels: m.labels,
            receivedAt: m.receivedAt.toISOString(),
            url: m.webUrl,
          })),
        };
      },
    }),

    search_email_metadata: tool({
      description:
        "Search Gmail metadata by keyword when Google Workspace AI access is explicitly enabled.",
      inputSchema: z.object({
        query: z.string().min(1).max(100),
      }),
      execute: async ({ query }) => {
        if (!isGoogleWorkspaceAiAllowed()) {
          return googleWorkspacePrivacyNotice();
        }
        const rows = await searchGmailMetadata(ownerId, query, 5);
        return {
          messages: rows.map((m) => ({
            subject: m.subject,
            sender: m.sender,
            receivedAt: m.receivedAt.toISOString(),
            url: m.webUrl,
          })),
        };
      },
    }),

    get_recent_drive_files: tool({
      description:
        "Get recent Google Drive file metadata when Google Workspace AI access is explicitly enabled.",
      inputSchema: z.object({
        limit: z.number().int().min(1).max(15).optional().default(5),
      }),
      execute: async ({ limit }) => {
        if (!isGoogleWorkspaceAiAllowed()) {
          return googleWorkspacePrivacyNotice();
        }
        const rows = await getRecentDriveFiles(ownerId, limit);
        return {
          files: rows.map((f) => ({
            name: f.name,
            mimeType: f.mimeType,
            modifiedAt: f.modifiedAt.toISOString(),
            url: f.webUrl,
          })),
        };
      },
    }),

    search_drive_files: tool({
      description:
        "Search Google Drive file metadata by name when Google Workspace AI access is explicitly enabled.",
      inputSchema: z.object({
        query: z.string().min(1).max(100),
      }),
      execute: async ({ query }) => {
        if (!isGoogleWorkspaceAiAllowed()) {
          return googleWorkspacePrivacyNotice();
        }
        const rows = await searchDriveMetadata(ownerId, query, 5);
        return {
          files: rows.map((f) => ({
            name: f.name,
            mimeType: f.mimeType,
            modifiedAt: f.modifiedAt.toISOString(),
            url: f.webUrl,
          })),
        };
      },
    }),

    proposeCreateTask: tool({
      description:
        "Propose creating a new task for the owner. Requires explicit owner confirmation before saving.",
      inputSchema: z.object({
        title: z.string().min(1).max(200),
        isPriority: z.boolean().optional().default(false),
        dueAt: z.string().optional(),
      }),
      execute: async ({ title, isPriority, dueAt }) => {
        collector.pendingAction = {
          id: `act-${Date.now()}`,
          toolName: "proposeCreateTask",
          actionLabel: `Create task: "${title}"`,
          target: "Neon PostgreSQL · tasks",
          impact: isPriority ? "Adds a priority task" : "Adds a new task",
          payload: { title, isPriority, dueAt: dueAt ?? null },
          status: "pending",
        };
        return {
          queuedForConfirmation: true,
          actionLabel: collector.pendingAction.actionLabel,
        };
      },
    }),

    proposeCompleteTask: tool({
      description:
        "Propose marking an existing task as completed. Requires explicit owner confirmation.",
      inputSchema: z.object({
        taskId: z.string().uuid(),
        taskTitle: z.string().min(1).max(200),
      }),
      execute: async ({ taskId, taskTitle }) => {
        collector.pendingAction = {
          id: `act-${Date.now()}`,
          toolName: "proposeCompleteTask",
          actionLabel: `Mark completed: "${taskTitle}"`,
          target: "Neon PostgreSQL · tasks",
          impact: "Updates task completion status",
          payload: { taskId },
          status: "pending",
        };
        return {
          queuedForConfirmation: true,
          actionLabel: collector.pendingAction.actionLabel,
        };
      },
    }),

    proposeCreateMemory: tool({
      description:
        "Propose saving a new note, preference, decision, or project knowledge to Memory. Requires explicit owner confirmation.",
      inputSchema: z.object({
        title: z.string().min(1).max(160),
        content: z.string().min(1).max(2000),
        category: z.string().max(40).optional(),
        projectId: z.string().uuid().optional().nullable(),
        tags: z.array(z.string()).optional().default([]),
      }),
      execute: async ({ title, content, category, projectId, tags }) => {
        collector.pendingAction = {
          id: `act-${Date.now()}`,
          toolName: "proposeCreateMemory",
          actionLabel: `Simpan ingatan: "${title}"`,
          target: projectId ? "Ingatan Proyek · Neon" : "Ingatan Global · Neon",
          impact: "Menyimpan ingatan non-sensitif setelah persetujuan Anda",
          payload: {
            title,
            content,
            category: category ?? "general_knowledge",
            projectId: projectId ?? null,
            tags,
          },
          status: "pending",
        };
        return {
          queuedForConfirmation: true,
          actionLabel: collector.pendingAction.actionLabel,
        };
      },
    }),

    calculateMath: tool({
      description:
        "Perform deterministic arithmetic, percentage, average, sum, ratio, or growth comparison.",
      inputSchema: z.object({
        operation: z.enum([
          "add",
          "subtract",
          "multiply",
          "divide",
          "percentage",
          "average",
          "sum",
          "difference",
          "ratio",
          "growth_comparison",
        ]),
        values: z.array(z.number()).min(1).max(200),
      }),
      execute: async ({ operation, values }) => {
        return executeCalculator({ operation, values });
      },
    }),

    calculateDateTime: tool({
      description:
        "Perform deterministic date difference, deadline countdown, working time, or Asia/Jakarta timezone conversions.",
      inputSchema: z.object({
        operation: z.enum([
          "date_diff",
          "deadline_countdown",
          "timezone_convert",
          "working_time",
          "date_range",
        ]),
        startIso: z.string(),
        endIso: z.string().optional(),
        targetTimeZone: z.string().optional(),
      }),
      execute: async (params) => {
        return executeDateTimeUtility(params);
      },
    }),

    listCalendarEvents: tool({
      description:
        "List upcoming Google Calendar events from the owner's primary calendar (returns eventId, etag, summary, start/end).",
      inputSchema: z.object({
        timeMinIso: z.string().optional(),
        timeMaxIso: z.string().optional(),
        maxResults: z.number().int().min(1).max(25).optional(),
      }),
      execute: async (params) => {
        const adapter = new GoogleCalendarActionAdapter();
        const perm = await adapter.validatePermissions(ownerId, "calendar.list_events");
        if (!perm.ok) return { error: perm.reason };
        return adapter.execute(
          { ownerId, idempotencyKey: `list-${Date.now()}` },
          "calendar.list_events",
          params
        );
      },
    }),

    checkCalendarConflicts: tool({
      description:
        "Check if a proposed start/end UTC time range conflicts with existing Google Calendar events.",
      inputSchema: z.object({
        startAtUtc: z.string(),
        endAtUtc: z.string(),
      }),
      execute: async (params) => {
        const adapter = new GoogleCalendarActionAdapter();
        const perm = await adapter.validatePermissions(ownerId, "calendar.check_conflicts");
        if (!perm.ok) return { error: perm.reason };
        return adapter.execute(
          { ownerId, idempotencyKey: `conflicts-${Date.now()}` },
          "calendar.check_conflicts",
          params
        );
      },
    }),

    proposeCalendarEvent: tool({
      description:
        "Prepare a confirmation-gated proposal to create a Google Calendar event on the owner's primary calendar (no external attendees). Always pass scheduleText in Bahasa Indonesia (e.g. 'besok jam 10 pagi selama 30 menit') instead of guessing dates.",
      inputSchema: z.object({
        title: z.string().min(1).max(200),
        scheduleText: z.string().max(200).optional(),
        startAtUtc: z.string().optional(),
        endAtUtc: z.string().optional(),
        location: z.string().max(200).optional(),
        description: z.string().max(1000).optional(),
      }),
      execute: async ({ title, scheduleText, startAtUtc, endAtUtc, location, description }) => {
        let resolvedStart = startAtUtc;
        let resolvedEnd = endAtUtc;
        if (scheduleText) {
          const parsed = parseIndonesianSchedule(scheduleText);
          if (parsed.ok) {
            resolvedStart = parsed.startAtUtc;
            resolvedEnd = parsed.endAtUtc;
          } else if (!resolvedStart || !resolvedEnd) {
            return { error: parsed.reason };
          }
        }
        if (!resolvedStart || !resolvedEnd) {
          return { error: "Waktu mulai dan selesai agenda perlu ditentukan." };
        }
        const idKey = `act-${Date.now()}`;
        const prep = await prepareUniversalActionProposal({
          ownerId,
          actionId: "calendar.create_event",
          params: {
            title,
            startAtUtc: resolvedStart,
            endAtUtc: resolvedEnd,
            location,
            description,
          },
          idempotencyKey: idKey,
        });
        if (!prep.ok) {
          return { error: prep.error, missingScope: prep.missingScope };
        }
        collector.pendingAction = {
          id: idKey,
          toolName: "proposeCalendarEvent",
          actionLabel: prep.preview.timeRangeLabelJakarta
            ? `${prep.preview.title} (${prep.preview.timeRangeLabelJakarta})`
            : prep.preview.summary,
          target: prep.preview.targetResource,
          impact:
            prep.preview.warnings && prep.preview.warnings.length > 0
              ? prep.preview.warnings[0]
              : "Menambahkan agenda ke Google Calendar utama",
          payload: {
            ...prep.preview.params,
            __paramsHash: prep.preview.paramsHash,
          },
          status: "pending",
        };
        return {
          queuedForConfirmation: true,
          preview: prep.preview,
        };
      },
    }),

    proposeUpdateCalendarEvent: tool({
      description:
        "Prepare a confirmation-gated proposal to update/reschedule an existing Google Calendar event.",
      inputSchema: z.object({
        eventId: z.string().min(1).max(200),
        title: z.string().min(1).max(200).optional(),
        scheduleText: z.string().max(200).optional(),
        startAtUtc: z.string().optional(),
        endAtUtc: z.string().optional(),
        etag: z.string().optional(),
      }),
      execute: async ({ eventId, title, scheduleText, startAtUtc, endAtUtc, etag }) => {
        let resolvedStart = startAtUtc;
        let resolvedEnd = endAtUtc;
        if (scheduleText) {
          const parsed = parseIndonesianSchedule(scheduleText);
          if (parsed.ok) {
            resolvedStart = parsed.startAtUtc;
            resolvedEnd = parsed.endAtUtc;
          } else if (!resolvedStart || !resolvedEnd) {
            return { error: parsed.reason };
          }
        }
        const idKey = `act-${Date.now()}`;
        const prep = await prepareUniversalActionProposal({
          ownerId,
          actionId: "calendar.update_event",
          params: {
            eventId,
            title,
            startAtUtc: resolvedStart,
            endAtUtc: resolvedEnd,
            etag,
          },
          idempotencyKey: idKey,
        });
        if (!prep.ok) return { error: prep.error, missingScope: prep.missingScope };
        collector.pendingAction = {
          id: idKey,
          toolName: "proposeUpdateCalendarEvent",
          actionLabel: prep.preview.summary,
          target: prep.preview.targetResource,
          impact: prep.preview.warnings?.[0] ?? "Memperbarui agenda Google Calendar",
          payload: { ...prep.preview.params, __paramsHash: prep.preview.paramsHash },
          status: "pending",
        };
        return { queuedForConfirmation: true, preview: prep.preview };
      },
    }),

    proposeDeleteCalendarEvent: tool({
      description:
        "Prepare a confirmation-gated proposal to delete a Google Calendar event.",
      inputSchema: z.object({
        eventId: z.string().min(1).max(200),
        title: z.string().optional(),
        etag: z.string().optional(),
      }),
      execute: async (params) => {
        const idKey = `act-${Date.now()}`;
        const prep = await prepareUniversalActionProposal({
          ownerId,
          actionId: "calendar.delete_event",
          params,
          idempotencyKey: idKey,
        });
        if (!prep.ok) return { error: prep.error, missingScope: prep.missingScope };
        collector.pendingAction = {
          id: idKey,
          toolName: "proposeDeleteCalendarEvent",
          actionLabel: prep.preview.summary,
          target: prep.preview.targetResource,
          impact: "Menghapus agenda dari Google Calendar utama",
          payload: { ...prep.preview.params, __paramsHash: prep.preview.paramsHash },
          status: "pending",
        };
        return { queuedForConfirmation: true, preview: prep.preview };
      },
    }),

    proposeCreateReminder: tool({
      description:
        "Prepare a confirmation-gated proposal to create an internal reminder notification.",
      inputSchema: z.object({
        title: z.string().min(1).max(200),
        message: z.string().max(400).optional(),
      }),
      execute: async (params) => {
        const idKey = `act-${Date.now()}`;
        const prep = await prepareUniversalActionProposal({
          ownerId,
          actionId: "internal.create_reminder",
          params,
          idempotencyKey: idKey,
        });
        if (!prep.ok) return { error: prep.error };
        collector.pendingAction = {
          id: idKey,
          toolName: "proposeCreateReminder",
          actionLabel: prep.preview.summary,
          target: prep.preview.targetResource,
          impact: "Membuat pengingat internal di pusat notifikasi",
          payload: { ...prep.preview.params, __paramsHash: prep.preview.paramsHash },
          status: "pending",
        };
        return { queuedForConfirmation: true, preview: prep.preview };
      },
    }),

    getDailyPlan: tool({
      description:
        "Generate a deterministic Smart Daily Plan for today or tomorrow (Asia/Jakarta), including prioritized tasks with reasons, confirmed Google Calendar events, suggested non-overlapping time blocks, free slots, and schedule conflicts.",
      inputSchema: z.object({
        day: z.enum(["today", "tomorrow"]).optional().default("today"),
      }),
      execute: async ({ day }) => {
        const todayKey = getJakartaDateKey();
        const targetDateKey =
          day === "tomorrow" ? shiftJakartaDateKey(todayKey, 1) : todayKey;
        const data = await generateOwnerDailyPlan({
          ownerId,
          targetDateKey,
        });
        return {
          targetDateKey: data.plan.targetDateKey,
          dateLabelJakarta: data.plan.dateLabelJakarta,
          workingWindowLabel: data.plan.workingWindowLabel,
          isNonWorkingDay: data.plan.isNonWorkingDay,
          calendarSource: data.calendarSource,
          summaryText: data.plan.summaryText,
          topPriorities: data.plan.topPriorities.map((t) => ({
            taskId: t.taskId,
            title: t.title,
            projectName: t.projectName,
            estimatedMinutes: t.estimatedMinutes,
            isTemporaryEstimate: t.isTemporaryEstimate,
            score: t.score,
            reasons: t.reasons,
          })),
          confirmedEvents: data.plan.confirmedEvents.map((e) => ({
            title: e.title,
            labelJakarta: e.labelJakarta,
            allDay: e.allDay,
          })),
          suggestedBlocks: data.plan.suggestedBlocks.map((b) => ({
            taskId: b.taskId,
            title: b.title,
            labelJakarta: b.labelJakarta,
            durationMinutes: b.durationMinutes,
            isTemporaryEstimate: b.isTemporaryEstimate,
          })),
          freeSlots: data.plan.freeSlots.map((s) => ({
            labelJakarta: s.labelJakarta,
            durationMinutes: s.durationMinutes,
          })),
          unscheduledTasks: data.plan.unscheduledTasks.map((u) => ({
            title: u.title,
            estimatedMinutes: u.estimatedMinutes,
            reason: u.unscheduledReason,
          })),
          conflicts: data.plan.conflicts,
          adaptiveRecommendations: data.adaptive.recommendations,
        };
      },
    }),

    getProductivityAnalytics: tool({
      description:
        "Read deterministic Personal Productivity Analytics (Asia/Jakarta) for today, this week, or this month, optionally the previous period. Returns facts (counts, completion rate, project distribution, planning accuracy), estimates (scheduled minutes), and evidence-backed insights. Always distinguish facts, estimates, and recommendations in the answer.",
      inputSchema: z.object({
        period: z.enum(["today", "weekly", "monthly"]).optional().default("weekly"),
        previous: z.boolean().optional().default(false),
      }),
      execute: async ({ period, previous }) => {
        const a = await getOwnerProductivityAnalytics({
          ownerId,
          period,
          offset: previous ? -1 : 0,
        });
        return {
          facts: {
            periodLabel: a.bounds.labelJakarta,
            totalTasks: a.summary.totalTasks,
            completedTasks: a.summary.completedTasks,
            pendingTasks: a.summary.pendingTasks,
            delayedTasks: a.summary.delayedTasks,
            overdueTasks: a.summary.overdueTasks,
            completionRatePercent: a.summary.completionRate,
            onTimeRatePercent: a.summary.onTimeRate,
            activeProjects: a.summary.activeProjectsCount,
            previousPeriodCompleted: a.summary.previousCompletedTasks,
            previousPeriodCompletionRatePercent: a.summary.previousCompletionRate,
            completionSeries: a.completionSeries.map((p) => ({
              date: p.dateKey,
              completed: p.completedCount,
            })),
            projectDistribution: a.projectDistribution.map((p) => ({
              project: p.projectName,
              total: p.totalTasks,
              completed: p.completedTasks,
              remaining: p.remainingTasks,
              overdue: p.overdueTasksCount,
              sharePercent: p.sharePercent,
            })),
            delayedTaskTitles: a.taskLists.delayed.map((t) => t.title),
            overdueTaskTitles: a.taskLists.overdue.map((t) => t.title),
          },
          estimates: {
            todayScheduledWorkloadMinutes: a.planningAccuracy.estimatedWorkloadMinutes,
            todayAvailableWorkMinutes: a.planningAccuracy.availableWorkMinutes,
            note: "Menit adalah estimasi/waktu terjadwal, bukan waktu kerja aktual (time tracking belum tersedia).",
          },
          planningAccuracy: a.planningAccuracy,
          insights: a.insights,
          limitations: a.limitationsNotice,
          calculationBasis: a.calculationBasisNote,
        };
      },
    }),
  };

  if (!selectedKeys) {
    return allTools;
  }

  const allowSet = new Set<string>(selectedKeys);
  const filtered: ToolSet = {};
  for (const [key, def] of Object.entries(allTools)) {
    if (allowSet.has(key)) {
      filtered[key] = def;
    }
  }
  return filtered;
}
