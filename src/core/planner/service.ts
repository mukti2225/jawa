import { and, desc, eq, gte, lt, sql } from "drizzle-orm";
import { z } from "zod";
import { db } from "@/db";
import {
  activityLogs,
  externalEvents,
  memories,
  projects,
  tasks,
} from "@/db/schema";
import { getGoogleCalendarCapabilityStatus } from "@/core/integrations/google-oauth";
import { listGoogleCalendarEventsForRange } from "@/core/integrations/google-calendar";
import {
  getJakartaDateKey,
  shiftJakartaDateKey,
} from "@/core/tasks/daily-tasks-pure";
import {
  buildDailyPlan,
  DEFAULT_PLANNER_PREFERENCES,
  evaluateAdaptivePlanAdjustment,
  type AdaptivePlanEvaluation,
  type DailyPlanResult,
  type PlannerCalendarEventInput,
  type PlannerCalendarSource,
  type PlannerPreferences,
  type PlannerTaskInput,
} from "@/core/planner/daily-planner-pure";
import {
  executeApprovedUniversalAction,
  prepareUniversalActionProposal,
} from "@/core/actions/engine";
import { invalidateOwnerContextCache } from "@/core/ai/context-engine";
import { ID_TERMS } from "@/lib/i18n/id";
import { validateApprovalIntervals, type BusyApprovalInterval } from "./approval-validation";

export const PLANNER_PREFS_TAG = "__system_planner_preferences";

const PlannerPreferencesSchema = z.object({
  workStartHour: z.number().int().min(0).max(23),
  workStartMinute: z.number().int().min(0).max(59),
  workEndHour: z.number().int().min(0).max(23),
  workEndMinute: z.number().int().min(0).max(59),
  workingDays: z.array(z.number().int().min(0).max(6)).min(1).max(7),
  breakStartHour: z.number().int().min(0).max(23),
  breakStartMinute: z.number().int().min(0).max(59),
  breakDurationMinutes: z.number().int().min(0).max(180),
  bufferMinutes: z.number().int().min(0).max(60),
  defaultTaskDurationMinutes: z.number().int().min(15).max(240),
  focusPreference: z.enum(["morning", "afternoon", "balanced"]),
  dailyPlanEnabled: z.boolean(),
});

export async function getPlannerPreferences(
  ownerId: string
): Promise<PlannerPreferences> {
  const [row] = await db
    .select({ content: memories.content })
    .from(memories)
    .where(
      and(
        eq(memories.ownerId, ownerId),
        sql`${memories.tags} @> ARRAY[${PLANNER_PREFS_TAG}]::text[]`
      )
    )
    .orderBy(desc(memories.updatedAt))
    .limit(1);

  if (!row) return DEFAULT_PLANNER_PREFERENCES;

  try {
    const parsed = PlannerPreferencesSchema.safeParse(JSON.parse(row.content));
    if (parsed.success) {
      return parsed.data;
    }
  } catch {
    // Fallback to defaults if malformed
  }
  return DEFAULT_PLANNER_PREFERENCES;
}

export async function savePlannerPreferences(
  ownerId: string,
  input: Partial<PlannerPreferences>
): Promise<PlannerPreferences> {
  const current = await getPlannerPreferences(ownerId);
  const merged = PlannerPreferencesSchema.parse({ ...current, ...input });

  const [existing] = await db
    .select({ id: memories.id })
    .from(memories)
    .where(
      and(
        eq(memories.ownerId, ownerId),
        sql`${memories.tags} @> ARRAY[${PLANNER_PREFS_TAG}]::text[]`
      )
    )
    .limit(1);

  const payload = JSON.stringify(merged);
  if (existing) {
    await db
      .update(memories)
      .set({
        content: payload,
        updatedAt: new Date(),
      })
      .where(and(eq(memories.id, existing.id), eq(memories.ownerId, ownerId)));
  } else {
    await db.insert(memories).values({
      ownerId,
      memoryType: "preferences",
      title: "Preferensi Planner Harian",
      content: payload,
      tags: [PLANNER_PREFS_TAG],
      source: "settings",
      verificationStatus: "confirmed",
      isSensitive: false,
    });
  }

  return merged;
}

export interface FullDailyPlanData {
  plan: DailyPlanResult;
  adaptive: AdaptivePlanEvaluation;
  preferences: PlannerPreferences;
  calendarConnected: boolean;
  calendarWriteEnabled: boolean;
  calendarSource: PlannerCalendarSource;
  calendarError: string | null;
}

export async function loadPlannerCalendar(
  ownerId: string,
  targetDateKey: string
) {
  const cap = await getGoogleCalendarCapabilityStatus(ownerId);
  const connected = cap.connected;
  const nextDayKey = shiftJakartaDateKey(targetDateKey, 1);
  const timeMinIso = new Date(`${targetDateKey}T00:00:00+07:00`).toISOString();
  const timeMaxIso = new Date(`${nextDayKey}T00:00:00+07:00`).toISOString();

  let calendarEvents: PlannerCalendarEventInput[] = [];
  let calendarSource: PlannerCalendarSource = "none";
  let calendarError: string | null = null;

  if (connected) {
    const liveRes = await listGoogleCalendarEventsForRange(
      ownerId,
      timeMinIso,
      timeMaxIso,
      "primary"
    );
    if (liveRes.ok) {
      calendarSource = "google_live";
      calendarEvents = liveRes.events.map((ev) => ({
        id: ev.id,
        title: ev.title,
        startRaw: ev.startRaw,
        endRaw: ev.endRaw,
        allDay: ev.allDay,
        location: ev.location,
        htmlLink: ev.htmlLink,
      }));
    } else {
      calendarError = liveRes.error;
    }
  }

  // Fallback to local externalEvents cache if live calendar was unavailable
  if (calendarSource === "none") {
    const localRows = await db
      .select()
      .from(externalEvents)
      .where(
        and(
          eq(externalEvents.ownerId, ownerId),
          eq(externalEvents.provider, "google_calendar"),
          gte(externalEvents.occurredAt, new Date(timeMinIso)),
          lt(externalEvents.occurredAt, new Date(timeMaxIso))
        )
      )
      .limit(40);
    if (localRows.length > 0) {
      calendarSource = "local_cache";
      calendarEvents = localRows.map((ev) => {
        const start = ev.occurredAt;
        const end = new Date(start.getTime() + 60 * 60_000);
        return {
          id: ev.externalId,
          title: ev.title,
          startRaw: start.toISOString(),
          endRaw: end.toISOString(),
          allDay: false,
          location: null,
          htmlLink: ev.url,
        };
      });
    }
  }

  return {
    calendarEvents,
    calendarSource,
    calendarError,
    calendarConnected: connected,
    calendarWriteEnabled: cap.writeCapabilityEnabled,
  };
}

export async function generateOwnerDailyPlan(input: {
  ownerId: string;
  targetDateKey?: string;
  now?: Date;
  /** Simulate moving these tasks to the target date without persisting changes. */
  previewTaskIds?: string[];
}): Promise<FullDailyPlanData> {
  const now = input.now ?? new Date();
  const targetDateKey = input.targetDateKey ?? getJakartaDateKey(now);

  const [prefs, projectRows, taskRows, calendar] = await Promise.all([
    getPlannerPreferences(input.ownerId),
    db
      .select({
        id: projects.id,
        name: projects.name,
        status: projects.status,
      })
      .from(projects)
      .where(eq(projects.ownerId, input.ownerId))
      .limit(50),
    db
      .select()
      .from(tasks)
      .where(eq(tasks.ownerId, input.ownerId))
      .limit(150),
    loadPlannerCalendar(input.ownerId, targetDateKey),
  ]);

  const projectMap = new Map(projectRows.map((p) => [p.id, p]));

  const { calendarEvents, calendarSource, calendarError } = calendar;

  const plannerTasks: PlannerTaskInput[] = taskRows.map((t) => {
    const proj = t.projectId ? projectMap.get(t.projectId) : undefined;
    return {
      id: t.id,
      title: t.title,
      description: t.description,
      scheduledDate: input.previewTaskIds?.includes(t.id) ? targetDateKey : t.scheduledDate,
      completed: t.completed,
      status: t.status,
      isPriority: t.isPriority,
      dueAtIso: t.dueAt ? t.dueAt.toISOString() : null,
      projectId: t.projectId,
      projectName: proj?.name ?? null,
      projectStatus: proj?.status ?? null,
      googleCalendarEventId: t.googleCalendarEventId,
      scheduledStartAtIso: input.previewTaskIds?.includes(t.id) ? null : t.scheduledStartAt?.toISOString(),
      scheduledEndAtIso: input.previewTaskIds?.includes(t.id) ? null : t.scheduledEndAt?.toISOString(),
    };
  });

  const plan = buildDailyPlan({
    targetDateKey,
    tasks: plannerTasks,
    calendarEvents,
    preferences: prefs,
    now,
  });

  const adaptive = evaluateAdaptivePlanAdjustment({ plan });

  return {
    plan,
    adaptive,
    preferences: prefs,
    calendarConnected: calendar.calendarConnected,
    calendarWriteEnabled: calendar.calendarWriteEnabled,
    calendarSource,
    calendarError,
  };
}

export interface ApprovedPlanBlockInput {
  taskId: string;
  title: string;
  startAtUtc: string;
  endAtUtc: string;
  scheduleToCalendar: boolean;
  targetDateKey: string;
  isPriority?: boolean;
}

export interface AppliedPlanItemResult {
  taskId: string;
  title: string;
  ok: boolean;
  status: "calendar_created" | "task_scheduled" | "skipped_duplicate" | "failed";
  message: string;
  eventId?: string;
  htmlLink?: string;
}

export interface ApplyPlanBatchResult {
  totalRequested: number;
  succeededCount: number;
  failedCount: number;
  partialFailure: boolean;
  results: AppliedPlanItemResult[];
}

export async function applyApprovedPlanBlocks(input: {
  ownerId: string;
  blocks: ApprovedPlanBlockInput[];
}): Promise<ApplyPlanBatchResult> {
  const invalid = validateApprovalIntervals(input.blocks, []);
  if (invalid) throw new Error(invalid);

  // Re-read occupied slots at approval time, rather than trusting the preview.
  const ownerTasks = await db.select().from(tasks).where(eq(tasks.ownerId, input.ownerId));
  const busy: BusyApprovalInterval[] = ownerTasks
    .filter((task) => !task.completed && task.status !== "done" && task.status !== "cancelled" &&
      task.scheduledStartAt && task.scheduledEndAt)
    .map((task) => ({ taskId: task.id, title: task.title,
      startAtUtc: task.scheduledStartAt!.toISOString(), endAtUtc: task.scheduledEndAt!.toISOString() }));
  for (const date of new Set(input.blocks.map((block) => block.targetDateKey))) {
    const calendar = await loadPlannerCalendar(input.ownerId, date);
    if (calendar.calendarConnected && calendar.calendarSource !== "google_live") {
      throw new Error(ID_TERMS.plannerApproval.calendarUnavailable);
    }
    for (const event of calendar.calendarEvents) {
      // All-day calendar entries are informational, matching buildDailyPlan.
      if (event.allDay) continue;
      busy.push({
        taskId: ownerTasks.find((task) => task.googleCalendarEventId === event.id)?.id,
        title: event.title, startAtUtc: event.startRaw, endAtUtc: event.endRaw,
      });
    }
  }
  const conflict = validateApprovalIntervals(input.blocks, busy);
  if (conflict) throw new Error(conflict);

  const results: AppliedPlanItemResult[] = [];
  let succeededCount = 0;
  let failedCount = 0;

  for (const block of input.blocks) {
    const startDate = new Date(block.startAtUtc);
    const endDate = new Date(block.endAtUtc);
    if (
      Number.isNaN(startDate.getTime()) ||
      Number.isNaN(endDate.getTime()) ||
      endDate.getTime() <= startDate.getTime()
    ) {
      failedCount++;
      results.push({
        taskId: block.taskId,
        title: block.title,
        ok: false,
        status: "failed",
        message: "Rentang waktu tidak valid (waktu selesai harus setelah waktu mulai).",
      });
      continue;
    }

    // Verify task ownership and check duplicate calendar event
    const [existingTask] = await db
      .select()
      .from(tasks)
      .where(and(eq(tasks.id, block.taskId), eq(tasks.ownerId, input.ownerId)))
      .limit(1);

    if (!existingTask) {
      failedCount++;
      results.push({
        taskId: block.taskId,
        title: block.title,
        ok: false,
        status: "failed",
        message: "Tugas tidak ditemukan atau bukan milik akun Anda.",
      });
      continue;
    }

    if (existingTask.completed || existingTask.status === "done" || existingTask.status === "cancelled" ||
        (existingTask.googleCalendarEventId && existingTask.scheduledDate !== block.targetDateKey)) {
      failedCount++;
      results.push({
        taskId: block.taskId, title: existingTask.title, ok: false, status: "failed",
        message: existingTask.googleCalendarEventId
          ? "Tugas memiliki agenda terhubung. Tinjau perubahan waktunya di halaman Agenda."
          : "Tugas sudah selesai atau dibatalkan. Segarkan rencana sebelum mencoba lagi.",
      });
      continue;
    }

    if (block.scheduleToCalendar) {
      if (existingTask.googleCalendarEventId) {
        // Still update scheduledDate & priority if needed, but avoid duplicate event
        await db
          .update(tasks)
          .set({
            scheduledDate: block.targetDateKey,
            isPriority:
              typeof block.isPriority === "boolean"
                ? block.isPriority
                : existingTask.isPriority,
            updatedAt: new Date(),
          })
          .where(and(eq(tasks.id, existingTask.id), eq(tasks.ownerId, input.ownerId)));

        succeededCount++;
        results.push({
          taskId: block.taskId,
          title: block.title,
          ok: true,
          status: "skipped_duplicate",
          message: "Tugas sudah terhubung dengan agenda Google Calendar sebelumnya (duplikasi dicegah).",
          eventId: existingTask.googleCalendarEventId,
          htmlLink: existingTask.googleCalendarHtmlLink ?? undefined,
        });
        continue;
      }

      const idempotencyKey = `plan-${input.ownerId.slice(0, 8)}-${block.taskId.slice(0, 8)}-${block.targetDateKey.replaceAll("-", "")}`;
      const params = {
        title: block.title.slice(0, 200),
        description: existingTask.description ?? "Dijadwalkan melalui Smart Daily Planner JAWIR",
        startAtUtc: startDate.toISOString(),
        endAtUtc: endDate.toISOString(),
      };

      const prep = await prepareUniversalActionProposal({
        ownerId: input.ownerId,
        actionId: "calendar.create_event",
        params,
        idempotencyKey,
      });

      if (!prep.ok) {
        failedCount++;
        results.push({
          taskId: block.taskId,
          title: block.title,
          ok: false,
          status: "failed",
          message: prep.error,
        });
        continue;
      }

      const execRes = await executeApprovedUniversalAction({
        ownerId: input.ownerId,
        actionId: "calendar.create_event",
        params,
        expectedParamsHash: prep.preview.paramsHash,
        idempotencyKey,
      });

      if (execRes.state !== "succeeded") {
        failedCount++;
        results.push({
          taskId: block.taskId,
          title: block.title,
          ok: false,
          status: "failed",
          message: execRes.summary,
        });
        continue;
      }

      const eventId =
        execRes.resourceId ??
        (typeof execRes.data?.eventId === "string"
          ? execRes.data.eventId
          : undefined);
      const htmlLink =
        execRes.resourceUrl ??
        (typeof execRes.data?.htmlLink === "string"
          ? execRes.data.htmlLink
          : undefined);

      await db
        .update(tasks)
        .set({
          scheduledDate: block.targetDateKey,
          scheduledStartAt: startDate,
          scheduledEndAt: endDate,
          isPriority:
            typeof block.isPriority === "boolean"
              ? block.isPriority
              : existingTask.isPriority,
          googleCalendarEventId: eventId ?? existingTask.googleCalendarEventId,
          googleCalendarHtmlLink: htmlLink ?? existingTask.googleCalendarHtmlLink,
          updatedAt: new Date(),
        })
        .where(and(eq(tasks.id, existingTask.id), eq(tasks.ownerId, input.ownerId)));

      succeededCount++;
      results.push({
        taskId: block.taskId,
        title: block.title,
        ok: true,
        status: "calendar_created",
        message: "Berhasil dijadwalkan ke Google Calendar dan disimpan.",
        eventId,
        htmlLink,
      });
    } else {
      await db
        .update(tasks)
        .set({
          scheduledDate: block.targetDateKey,
          scheduledStartAt: startDate,
          scheduledEndAt: endDate,
          isPriority:
            typeof block.isPriority === "boolean"
              ? block.isPriority
              : existingTask.isPriority,
          updatedAt: new Date(),
        })
        .where(and(eq(tasks.id, existingTask.id), eq(tasks.ownerId, input.ownerId)));

      succeededCount++;
      results.push({
        taskId: block.taskId,
        title: block.title,
        ok: true,
        status: "task_scheduled",
        message: `Dijadwalkan pada rencana ${block.targetDateKey} (tanpa menulis ke Google Calendar).`,
      });
    }
  }

  await db.insert(activityLogs).values({
    ownerId: input.ownerId,
    title: "Rencana harian diterapkan",
    detail: `${succeededCount}/${input.blocks.length} blok rencana berhasil diterapkan (${failedCount} gagal).`,
    category: "update",
    engine: "Daily Planner",
    status: failedCount > 0 ? "warning" : "ok",
    aiCallsUsed: 0,
  });

  invalidateOwnerContextCache(input.ownerId);

  return {
    totalRequested: input.blocks.length,
    succeededCount,
    failedCount,
    partialFailure: succeededCount > 0 && failedCount > 0,
    results,
  };
}
