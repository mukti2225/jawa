/**
 * Pure, deterministic Smart Daily Planner & Adaptive Scheduling Engine.
 * Timezone default: Asia/Jakarta (WIB, UTC+07:00).
 * Zero DB, zero Gemini, zero React dependencies.
 */

import { getJakartaDateKey, shiftJakartaDateKey } from "../tasks/daily-tasks-pure.ts";

export type FocusPreference = "morning" | "afternoon" | "balanced";

export interface PlannerPreferences {
  workStartHour: number;
  workStartMinute: number;
  workEndHour: number;
  workEndMinute: number;
  workingDays: number[]; // 0=Minggu .. 6=Sabtu
  breakStartHour: number;
  breakStartMinute: number;
  breakDurationMinutes: number;
  bufferMinutes: number;
  defaultTaskDurationMinutes: number;
  focusPreference: FocusPreference;
  dailyPlanEnabled: boolean;
}

export const DEFAULT_PLANNER_PREFERENCES: PlannerPreferences = {
  workStartHour: 9,
  workStartMinute: 0,
  workEndHour: 17,
  workEndMinute: 0,
  workingDays: [1, 2, 3, 4, 5],
  breakStartHour: 12,
  breakStartMinute: 0,
  breakDurationMinutes: 60,
  bufferMinutes: 15,
  defaultTaskDurationMinutes: 45,
  focusPreference: "morning",
  dailyPlanEnabled: true,
};

export interface PlannerTaskInput {
  id: string;
  title: string;
  description: string | null;
  scheduledDate: string | null;
  completed: boolean;
  status: string;
  isPriority: boolean;
  dueAtIso: string | null;
  projectId: string | null;
  projectName: string | null;
  projectStatus?: string | null;
  estimatedMinutes?: number | null;
  dependsOnTaskId?: string | null;
  googleCalendarEventId?: string | null;
  scheduledStartAtIso?: string | null;
  scheduledEndAtIso?: string | null;
}

export type PlannerCalendarSource = "google_live" | "local_cache" | "none";

export interface PlannerCalendarEventInput {
  id: string;
  title: string;
  startRaw: string;
  endRaw: string;
  allDay: boolean;
  location?: string | null;
  htmlLink?: string | null;
}

export interface PrioritizedTaskItem {
  taskId: string;
  title: string;
  projectId: string | null;
  projectName: string | null;
  isPriority: boolean;
  dueAtIso: string | null;
  scheduledDate: string | null;
  estimatedMinutes: number;
  isTemporaryEstimate: boolean;
  score: number;
  reasons: string[];
  blockedByTaskId: string | null;
  blockedByTaskTitle: string | null;
  isCarryover: boolean;
  googleCalendarEventId: string | null;
}

export interface TimeSlot {
  startUtc: string;
  endUtc: string;
  durationMinutes: number;
  labelJakarta: string;
  period: "morning" | "afternoon";
}

export interface SuggestedTimeBlock {
  taskId: string;
  title: string;
  projectId: string | null;
  projectName: string | null;
  startUtc: string;
  endUtc: string;
  durationMinutes: number;
  isTemporaryEstimate: boolean;
  labelJakarta: string;
  score: number;
  reasons: string[];
  isCarryover: boolean;
}

export interface ConfirmedCalendarBlock {
  eventId: string;
  title: string;
  startUtc: string;
  endUtc: string;
  allDay: boolean;
  labelJakarta: string;
  location: string | null;
  htmlLink: string | null;
}

export type ScheduleConflictType =
  | "calendar_overlap"
  | "outside_working_hours"
  | "unscheduled_deadline"
  | "overloaded_workload"
  | "blocked_dependency";

export interface ScheduleConflict {
  id: string;
  type: ScheduleConflictType;
  severity: "high" | "medium" | "low";
  title: string;
  detail: string;
  recommendation: string;
}

export interface UnscheduledPlannerTask {
  taskId: string;
  title: string;
  projectName: string | null;
  estimatedMinutes: number;
  isTemporaryEstimate: boolean;
  score: number;
  reasons: string[];
  unscheduledReason: string;
}

export interface DailyPlanResult {
  targetDateKey: string;
  dateLabelJakarta: string;
  isNonWorkingDay: boolean;
  workingWindowLabel: string;
  totalTasksCount: number;
  completedTodayCount: number;
  confirmedEventsCount: number;
  totalEstimatedMinutes: number;
  availableWorkMinutes: number;
  freeRemainingMinutes: number;
  topPriorities: PrioritizedTaskItem[];
  confirmedEvents: ConfirmedCalendarBlock[];
  suggestedBlocks: SuggestedTimeBlock[];
  unscheduledTasks: UnscheduledPlannerTask[];
  freeSlots: TimeSlot[];
  conflicts: ScheduleConflict[];
  summaryText: string;
}

export interface AdaptiveAdjustmentRecommendation {
  kind:
    | "advance_next_task"
    | "reschedule_unfinished"
    | "reduce_workload"
    | "allocate_free_slot"
    | "reprioritize";
  title: string;
  detail: string;
  taskId?: string;
}

export interface AdaptivePlanEvaluation {
  completedCount: number;
  remainingCount: number;
  freeRemainingMinutes: number;
  nextDeadlineLabel: string | null;
  needsAdjustment: boolean;
  recommendations: AdaptiveAdjustmentRecommendation[];
}

function pad2(n: number): string {
  return String(n).padStart(2, "0");
}

export function jakartaTimeToUtc(
  dateKey: string,
  hour: number,
  minute: number
): Date {
  return new Date(`${dateKey}T${pad2(hour)}:${pad2(minute)}:00+07:00`);
}

export function formatJakartaTimeRange(start: Date, end: Date): string {
  const fmt = new Intl.DateTimeFormat("id-ID", {
    timeZone: "Asia/Jakarta",
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
  });
  return `${fmt.format(start)}–${fmt.format(end)} WIB`;
}

export function formatJakartaDateLabel(dateKey: string): string {
  const d = new Date(`${dateKey}T12:00:00+07:00`);
  return new Intl.DateTimeFormat("id-ID", {
    timeZone: "Asia/Jakarta",
    weekday: "long",
    day: "numeric",
    month: "long",
    year: "numeric",
  }).format(d);
}

export function getJakartaWeekday(dateKey: string): number {
  const d = new Date(`${dateKey}T12:00:00+07:00`);
  const short = new Intl.DateTimeFormat("en-US", {
    timeZone: "Asia/Jakarta",
    weekday: "short",
  }).format(d);
  const map: Record<string, number> = {
    Sun: 0,
    Mon: 1,
    Tue: 2,
    Wed: 3,
    Thu: 4,
    Fri: 5,
    Sat: 6,
  };
  return map[short] ?? 1;
}

/**
 * Parses optional inline duration metadata like "[dur:30m]" or "[dur:1j]"
 * from task description if explicit estimatedMinutes column is not present.
 */
export function resolveTaskDurationMinutes(
  task: PlannerTaskInput,
  defaultMinutes: number
): { minutes: number; isTemporary: boolean } {
  if (
    typeof task.estimatedMinutes === "number" &&
    Number.isFinite(task.estimatedMinutes) &&
    task.estimatedMinutes >= 5
  ) {
    return { minutes: Math.min(480, Math.round(task.estimatedMinutes)), isTemporary: false };
  }
  if (task.description) {
    const minMatch = task.description.match(/\[dur:(\d+)\s*m\]/i);
    if (minMatch) {
      const m = Number.parseInt(minMatch[1], 10);
      if (m >= 5 && m <= 480) return { minutes: m, isTemporary: false };
    }
    const hrMatch = task.description.match(/\[dur:(\d+)\s*j\]/i);
    if (hrMatch) {
      const m = Number.parseInt(hrMatch[1], 10) * 60;
      if (m >= 15 && m <= 480) return { minutes: m, isTemporary: false };
    }
  }
  return { minutes: Math.max(15, Math.min(240, defaultMinutes)), isTemporary: true };
}

export function prioritizePlannerTasks(input: {
  tasks: PlannerTaskInput[];
  targetDateKey: string;
  preferences: PlannerPreferences;
  now?: Date;
}): PrioritizedTaskItem[] {
  const now = input.now ?? new Date();
  const todayKey = getJakartaDateKey(now);
  const taskById = new Map(input.tasks.map((t) => [t.id, t]));

  const openTasks = input.tasks.filter(
    (t) => !t.completed && t.status !== "done" && t.status !== "cancelled"
  );

  const relevant = openTasks.filter((t) => {
    if (t.scheduledDate === input.targetDateKey) return true;
    if (t.scheduledDate && t.scheduledDate <= todayKey && input.targetDateKey === todayKey) {
      return true; // Carryover / overdue scheduled date
    }
    if (t.isPriority) return true;
    if (t.dueAtIso) {
      const dueKey = getJakartaDateKey(new Date(t.dueAtIso));
      const horizonKey = shiftJakartaDateKey(input.targetDateKey, 2);
      if (dueKey <= horizonKey) return true;
    }
    return false;
  });

  const scored: PrioritizedTaskItem[] = relevant.map((task) => {
    let score = 0;
    const reasons: string[] = [];

    if (task.isPriority) {
      score += 40;
      reasons.push("Ditandai prioritas utama");
    }

    if (task.dueAtIso) {
      const dueMs = new Date(task.dueAtIso).getTime();
      const dueKey = getJakartaDateKey(new Date(task.dueAtIso));
      const diffHours = (dueMs - now.getTime()) / 3_600_000;
      if (diffHours < 0) {
        score += 45;
        reasons.push("Melewati tenggat waktu");
      } else if (dueKey === input.targetDateKey || diffHours <= 24) {
        score += 35;
        reasons.push("Tenggat dalam 24 jam");
      } else if (diffHours <= 48) {
        score += 22;
        reasons.push("Tenggat dalam 48 jam");
      } else if (diffHours <= 168) {
        score += 10;
        reasons.push("Tenggat minggu ini");
      }
    }

    const isCarryover = Boolean(
      task.scheduledDate && task.scheduledDate < input.targetDateKey
    );
    if (isCarryover) {
      score += 18;
      reasons.push("Tertunda dari hari sebelumnya");
    } else if (task.scheduledDate === input.targetDateKey) {
      score += 15;
      reasons.push("Dijadwalkan pada tanggal ini");
    }

    if (task.projectId && task.projectStatus === "Active") {
      score += 8;
      if (task.projectName) {
        reasons.push(`Proyek aktif: ${task.projectName}`);
      }
    }

    const dur = resolveTaskDurationMinutes(
      task,
      input.preferences.defaultTaskDurationMinutes
    );
    if (dur.minutes <= 30) {
      score += 5;
      reasons.push("Tugas cepat (≤ 30 menit)");
    }

    let blockedByTaskId: string | null = null;
    let blockedByTaskTitle: string | null = null;
    if (task.dependsOnTaskId) {
      const prereq = taskById.get(task.dependsOnTaskId);
      if (prereq && !prereq.completed && prereq.status !== "done") {
        blockedByTaskId = prereq.id;
        blockedByTaskTitle = prereq.title;
        score -= 30;
        reasons.push(`Menunggu tugas: ${prereq.title}`);
      }
    }

    if (reasons.length === 0) {
      reasons.push("Tugas aktif yang relevan");
    }

    return {
      taskId: task.id,
      title: task.title,
      projectId: task.projectId,
      projectName: task.projectName,
      isPriority: task.isPriority,
      dueAtIso: task.dueAtIso,
      scheduledDate: task.scheduledDate,
      estimatedMinutes: dur.minutes,
      isTemporaryEstimate: dur.isTemporary,
      score,
      reasons,
      blockedByTaskId,
      blockedByTaskTitle,
      isCarryover,
      googleCalendarEventId: task.googleCalendarEventId ?? null,
    };
  });

  return scored.sort((a, b) => {
    if (b.score !== a.score) return b.score - a.score;
    if (a.isPriority !== b.isPriority) return a.isPriority ? -1 : 1;
    if (a.dueAtIso && b.dueAtIso) {
      return new Date(a.dueAtIso).getTime() - new Date(b.dueAtIso).getTime();
    }
    if (a.dueAtIso) return -1;
    if (b.dueAtIso) return 1;
    return a.title.localeCompare(b.title, "id-ID");
  });
}

interface IntervalMs {
  start: number;
  end: number;
}

function mergeIntervals(intervals: IntervalMs[]): IntervalMs[] {
  if (intervals.length === 0) return [];
  const sorted = [...intervals].sort((a, b) => a.start - b.start);
  const merged: IntervalMs[] = [sorted[0]];
  for (let i = 1; i < sorted.length; i++) {
    const cur = sorted[i];
    const last = merged[merged.length - 1];
    if (cur.start <= last.end) {
      last.end = Math.max(last.end, cur.end);
    } else {
      merged.push({ ...cur });
    }
  }
  return merged;
}

function roundUpTo15Minutes(ms: number): number {
  const step = 15 * 60_000;
  return Math.ceil(ms / step) * step;
}

export function buildDailyPlan(input: {
  targetDateKey: string;
  tasks: PlannerTaskInput[];
  calendarEvents: PlannerCalendarEventInput[];
  preferences?: Partial<PlannerPreferences>;
  now?: Date;
}): DailyPlanResult {
  const now = input.now ?? new Date();
  const todayKey = getJakartaDateKey(now);
  const prefs: PlannerPreferences = {
    ...DEFAULT_PLANNER_PREFERENCES,
    ...input.preferences,
  };

  const weekday = getJakartaWeekday(input.targetDateKey);
  const isNonWorkingDay = !prefs.workingDays.includes(weekday);

  const workStart = jakartaTimeToUtc(
    input.targetDateKey,
    prefs.workStartHour,
    prefs.workStartMinute
  );
  const workEnd = jakartaTimeToUtc(
    input.targetDateKey,
    prefs.workEndHour,
    prefs.workEndMinute
  );
  const workStartMs = workStart.getTime();
  const workEndMs = Math.max(workStartMs + 30 * 60_000, workEnd.getTime());

  const breakStart = jakartaTimeToUtc(
    input.targetDateKey,
    prefs.breakStartHour,
    prefs.breakStartMinute
  );
  const breakStartMs = breakStart.getTime();
  const breakEndMs = breakStartMs + prefs.breakDurationMinutes * 60_000;

  // Filter calendar events overlapping targetDateKey (in Asia/Jakarta)
  const dayStartMs = jakartaTimeToUtc(input.targetDateKey, 0, 0).getTime();
  const dayEndMs = dayStartMs + 24 * 3_600_000;

  const confirmedEvents: ConfirmedCalendarBlock[] = [];
  const busyIntervals: IntervalMs[] = [];
  const conflicts: ScheduleConflict[] = [];

  if (prefs.breakDurationMinutes > 0) {
    busyIntervals.push({ start: breakStartMs, end: breakEndMs });
  }

  const timedEventsForOverlapCheck: Array<{
    id: string;
    title: string;
    startMs: number;
    endMs: number;
  }> = [];

  const savedTaskEvents: PlannerCalendarEventInput[] = input.tasks
    .filter((task) => !task.completed && task.status !== "done" && task.status !== "cancelled" &&
      task.scheduledDate === input.targetDateKey && task.scheduledStartAtIso && task.scheduledEndAtIso &&
      Number.isFinite(Date.parse(task.scheduledStartAtIso)) && Number.isFinite(Date.parse(task.scheduledEndAtIso)) &&
      Date.parse(task.scheduledEndAtIso) > Date.parse(task.scheduledStartAtIso) &&
      getJakartaDateKey(new Date(task.scheduledStartAtIso)) === input.targetDateKey &&
      !task.googleCalendarEventId)
    .map((task) => ({
      id: `task:${task.id}`, title: task.title,
      startRaw: task.scheduledStartAtIso!, endRaw: task.scheduledEndAtIso!, allDay: false,
    }));
  const savedTaskIds = new Set(savedTaskEvents.map((event) => event.id.slice(5)));

  for (const ev of [...input.calendarEvents, ...savedTaskEvents]) {
    if (ev.allDay) {
      // All-day events usually use YYYY-MM-DD
      const evStartKey = ev.startRaw.slice(0, 10);
      const evEndKey = ev.endRaw.slice(0, 10);
      if (input.targetDateKey >= evStartKey && input.targetDateKey < evEndKey) {
        confirmedEvents.push({
          eventId: ev.id,
          title: ev.title,
          startUtc: new Date(`${input.targetDateKey}T00:00:00+07:00`).toISOString(),
          endUtc: new Date(`${input.targetDateKey}T23:59:59+07:00`).toISOString(),
          allDay: true,
          labelJakarta: "Sepanjang hari",
          location: ev.location ?? null,
          htmlLink: ev.htmlLink ?? null,
        });
      }
      continue;
    }

    const evStart = new Date(ev.startRaw);
    const evEnd = new Date(ev.endRaw);
    if (Number.isNaN(evStart.getTime()) || Number.isNaN(evEnd.getTime())) continue;

    const startMs = evStart.getTime();
    const endMs = Math.max(startMs + 5 * 60_000, evEnd.getTime());
    if (endMs <= dayStartMs || startMs >= dayEndMs) continue;

    confirmedEvents.push({
      eventId: ev.id,
      title: ev.title,
      startUtc: evStart.toISOString(),
      endUtc: evEnd.toISOString(),
      allDay: false,
      labelJakarta: formatJakartaTimeRange(evStart, evEnd),
      location: ev.location ?? null,
      htmlLink: ev.htmlLink ?? null,
    });

    timedEventsForOverlapCheck.push({
      id: ev.id,
      title: ev.title,
      startMs,
      endMs,
    });

    // Add buffer around confirmed calendar events for task scheduling
    const bufferMs = prefs.bufferMinutes * 60_000;
    busyIntervals.push({
      start: startMs - bufferMs,
      end: endMs + bufferMs,
    });

    if (startMs < workStartMs || endMs > workEndMs) {
      conflicts.push({
        id: `outside-${ev.id}`,
        type: "outside_working_hours",
        severity: "low",
        title: `Agenda di luar jam kerja: ${ev.title}`,
        detail: `Berlangsung pada ${formatJakartaTimeRange(evStart, evEnd)}, di luar jam kerja ${pad2(prefs.workStartHour)}:${pad2(prefs.workStartMinute)}–${pad2(prefs.workEndHour)}:${pad2(prefs.workEndMinute)} WIB.`,
        recommendation: "Pastikan energi dan waktu istirahat tetap terjaga sebelum atau sesudah agenda ini.",
      });
    }
  }

  // Detect overlapping confirmed calendar events
  timedEventsForOverlapCheck.sort((a, b) => a.startMs - b.startMs);
  for (let i = 0; i < timedEventsForOverlapCheck.length; i++) {
    for (let j = i + 1; j < timedEventsForOverlapCheck.length; j++) {
      const a = timedEventsForOverlapCheck[i];
      const b = timedEventsForOverlapCheck[j];
      if (b.startMs < a.endMs) {
        conflicts.push({
          id: `overlap-${a.id}-${b.id}`,
          type: "calendar_overlap",
          severity: "high",
          title: `Benturan agenda: ${a.title} & ${b.title}`,
          detail: `Kedua agenda bertabrakan pada ${formatJakartaTimeRange(
            new Date(b.startMs),
            new Date(Math.min(a.endMs, b.endMs))
          )}.`,
          recommendation: "Pertimbangkan memindahkan salah satu agenda melalui halaman Agenda sebelum memulai hari.",
        });
      }
    }
  }

  // Effective planning start: if targetDateKey is today, don't suggest blocks in the past
  const effectiveStartMs =
    input.targetDateKey === todayKey
      ? Math.max(workStartMs, roundUpTo15Minutes(now.getTime()))
      : workStartMs;

  const mergedBusy = mergeIntervals(busyIntervals);
  const rawFreeIntervals: IntervalMs[] = [];
  let cursor = effectiveStartMs;

  for (const busy of mergedBusy) {
    if (busy.end <= cursor) continue;
    if (busy.start >= workEndMs) break;
    if (busy.start > cursor) {
      const slotEnd = Math.min(busy.start, workEndMs);
      if (slotEnd - cursor >= 15 * 60_000) {
        rawFreeIntervals.push({ start: cursor, end: slotEnd });
      }
    }
    cursor = Math.max(cursor, busy.end);
  }
  if (cursor < workEndMs && workEndMs - cursor >= 15 * 60_000) {
    rawFreeIntervals.push({ start: cursor, end: workEndMs });
  }

  const freeSlots: TimeSlot[] = rawFreeIntervals.map((iv) => {
    const s = new Date(iv.start);
    const e = new Date(iv.end);
    const period: "morning" | "afternoon" =
      iv.start < breakStartMs ? "morning" : "afternoon";
    return {
      startUtc: s.toISOString(),
      endUtc: e.toISOString(),
      durationMinutes: Math.floor((iv.end - iv.start) / 60_000),
      labelJakarta: formatJakartaTimeRange(s, e),
      period,
    };
  });

  const availableWorkMinutes = freeSlots.reduce(
    (sum, slot) => sum + slot.durationMinutes,
    0
  );

  // Prioritize tasks
  const prioritized = prioritizePlannerTasks({
    tasks: input.tasks,
    targetDateKey: input.targetDateKey,
    preferences: prefs,
    now,
  });

  const completedTodayCount = input.tasks.filter(
    (t) =>
      (t.completed || t.status === "done") &&
      (t.scheduledDate === input.targetDateKey || !t.scheduledDate)
  ).length;

  const totalEstimatedMinutes = prioritized.reduce(
    (sum, t) => sum + t.estimatedMinutes,
    0
  );

  // Sort working slots according to focusPreference for allocation
  const slotCursors = rawFreeIntervals.map((iv) => ({
    start: iv.start,
    end: iv.end,
    period: iv.start < breakStartMs ? ("morning" as const) : ("afternoon" as const),
  }));

  if (prefs.focusPreference === "afternoon") {
    slotCursors.sort((a, b) => {
      if (a.period !== b.period) return a.period === "afternoon" ? -1 : 1;
      return a.start - b.start;
    });
  }

  const suggestedBlocks: SuggestedTimeBlock[] = [];
  const unscheduledTasks: UnscheduledPlannerTask[] = [];
  const bufferMs = prefs.bufferMinutes * 60_000;

  for (const task of prioritized) {
    if (savedTaskIds.has(task.taskId)) continue;
    if (task.blockedByTaskId) {
      unscheduledTasks.push({
        taskId: task.taskId,
        title: task.title,
        projectName: task.projectName,
        estimatedMinutes: task.estimatedMinutes,
        isTemporaryEstimate: task.isTemporaryEstimate,
        score: task.score,
        reasons: task.reasons,
        unscheduledReason: `Menunggu prasyarat: ${task.blockedByTaskTitle}`,
      });
      conflicts.push({
        id: `dep-${task.taskId}`,
        type: "blocked_dependency",
        severity: task.isPriority ? "high" : "low",
        title: `Tugas tertahan dependensi: ${task.title}`,
        detail: `Memerlukan penyelesaian "${task.blockedByTaskTitle}" terlebih dahulu.`,
        recommendation: `Prioritaskan "${task.blockedByTaskTitle}" lebih dulu sebelum menjadwalkan tugas ini.`,
      });
      continue;
    }

    const neededMs = task.estimatedMinutes * 60_000;
    const chosenSlot = slotCursors.find((sc) => sc.end - sc.start >= neededMs);

    if (!chosenSlot) {
      unscheduledTasks.push({
        taskId: task.taskId,
        title: task.title,
        projectName: task.projectName,
        estimatedMinutes: task.estimatedMinutes,
        isTemporaryEstimate: task.isTemporaryEstimate,
        score: task.score,
        reasons: task.reasons,
        unscheduledReason: isNonWorkingDay
          ? "Hari libur kerja sesuai preferensi"
          : "Slot waktu kosong yang tersedia tidak mencukupi",
      });

      if (task.dueAtIso) {
        const dueKey = getJakartaDateKey(new Date(task.dueAtIso));
        if (dueKey <= shiftJakartaDateKey(input.targetDateKey, 1)) {
          conflicts.push({
            id: `deadline-unscheduled-${task.taskId}`,
            type: "unscheduled_deadline",
            severity: "high",
            title: `Tenggat mendesak belum terjadwal: ${task.title}`,
            detail: `Estimasi ${task.estimatedMinutes} menit belum mendapatkan slot kosong sebelum tenggat.`,
            recommendation:
              "Kurangi beban tugas berprioritas rendah atau perkecil durasi estimasi agar tugas ini mendapat slot.",
          });
        }
      }
      continue;
    }

    const blockStart = new Date(chosenSlot.start);
    const blockEnd = new Date(chosenSlot.start + neededMs);
    chosenSlot.start = chosenSlot.start + neededMs + bufferMs;

    suggestedBlocks.push({
      taskId: task.taskId,
      title: task.title,
      projectId: task.projectId,
      projectName: task.projectName,
      startUtc: blockStart.toISOString(),
      endUtc: blockEnd.toISOString(),
      durationMinutes: task.estimatedMinutes,
      isTemporaryEstimate: task.isTemporaryEstimate,
      labelJakarta: formatJakartaTimeRange(blockStart, blockEnd),
      score: task.score,
      reasons: task.reasons,
      isCarryover: task.isCarryover,
    });
  }

  suggestedBlocks.sort(
    (a, b) => new Date(a.startUtc).getTime() - new Date(b.startUtc).getTime()
  );

  const pendingEstimateMinutes = prioritized
    .filter((task) => !savedTaskIds.has(task.taskId))
    .reduce((sum, task) => sum + task.estimatedMinutes, 0);
  if (pendingEstimateMinutes > availableWorkMinutes && prioritized.length > 0) {
    conflicts.push({
      id: `overload-${input.targetDateKey}`,
      type: "overloaded_workload",
      severity: "medium",
      title: "Beban kerja melebihi waktu tersedia",
      detail: `Estimasi tugas yang belum terjadwal ${pendingEstimateMinutes} menit melebihi sisa waktu kerja ${availableWorkMinutes} menit.`,
      recommendation:
        "Fokus pada 2–3 prioritas utama hari ini dan pindahkan sisanya ke rencana besok.",
    });
  }

  const scheduledMinutes = suggestedBlocks.reduce(
    (sum, b) => sum + b.durationMinutes,
    0
  );
  const freeRemainingMinutes = Math.max(0, availableWorkMinutes - scheduledMinutes);

  const summaryText =
    prioritized.length === 0 && confirmedEvents.length === 0
      ? "Belum ada tugas atau agenda terjadwal pada tanggal ini."
      : `${prioritized.length} tugas (${totalEstimatedMinutes} menit estimasi), ${confirmedEvents.length} agenda kalender, dan ${suggestedBlocks.length} blok waktu disarankan.`;

  return {
    targetDateKey: input.targetDateKey,
    dateLabelJakarta: formatJakartaDateLabel(input.targetDateKey),
    isNonWorkingDay,
    workingWindowLabel: `${pad2(prefs.workStartHour)}:${pad2(prefs.workStartMinute)}–${pad2(prefs.workEndHour)}:${pad2(prefs.workEndMinute)} WIB`,
    totalTasksCount: prioritized.length,
    completedTodayCount,
    confirmedEventsCount: confirmedEvents.length,
    totalEstimatedMinutes,
    availableWorkMinutes,
    freeRemainingMinutes,
    topPriorities: prioritized.slice(0, 3),
    confirmedEvents,
    suggestedBlocks,
    unscheduledTasks,
    freeSlots,
    conflicts,
    summaryText,
  };
}

export function evaluateAdaptivePlanAdjustment(input: {
  plan: DailyPlanResult;
}): AdaptivePlanEvaluation {
  const recommendations: AdaptiveAdjustmentRecommendation[] = [];
  const { plan } = input;

  const hasOverlap = plan.conflicts.some((c) => c.type === "calendar_overlap");
  const hasOverload = plan.conflicts.some((c) => c.type === "overloaded_workload");

  if (hasOverlap) {
    recommendations.push({
      kind: "reprioritize",
      title: "Susun ulang jadwal akibat benturan agenda",
      detail: "Terdapat agenda Google Calendar yang bertabrakan. Tinjau ulang slot waktu tugas yang terdampak.",
    });
  }

  if (hasOverload && plan.unscheduledTasks.length > 0) {
    recommendations.push({
      kind: "reschedule_unfinished",
      title: `Pindahkan ${plan.unscheduledTasks.length} tugas ke besok`,
      detail: "Beban kerja melebihi waktu kerja hari ini. Tugas berprioritas rendah aman dijadwalkan ulang untuk besok.",
    });
  }

  if (plan.suggestedBlocks.length > 0 && plan.completedTodayCount > 0) {
    const nextBlock = plan.suggestedBlocks[0];
    recommendations.push({
      kind: "advance_next_task",
      title: `Lanjutkan ke: ${nextBlock.title}`,
      detail: `Slot tersedia pada ${nextBlock.labelJakarta} (${nextBlock.durationMinutes} menit).`,
      taskId: nextBlock.taskId,
    });
  } else if (plan.freeRemainingMinutes >= 30 && plan.unscheduledTasks.length > 0) {
    recommendations.push({
      kind: "allocate_free_slot",
      title: "Manfaatkan sisa waktu kosong",
      detail: `Tersisa ${plan.freeRemainingMinutes} menit waktu kerja kosong yang bisa dialokasikan.`,
    });
  }

  const nextDeadlineTask = plan.topPriorities.find((t) => Boolean(t.dueAtIso));
  const nextDeadlineLabel = nextDeadlineTask?.dueAtIso
    ? new Intl.DateTimeFormat("id-ID", {
        timeZone: "Asia/Jakarta",
        day: "numeric",
        month: "short",
        hour: "2-digit",
        minute: "2-digit",
        hour12: false,
      }).format(new Date(nextDeadlineTask.dueAtIso)) + " WIB"
    : null;

  return {
    completedCount: plan.completedTodayCount,
    remainingCount: plan.totalTasksCount,
    freeRemainingMinutes: plan.freeRemainingMinutes,
    nextDeadlineLabel,
    needsAdjustment: recommendations.length > 0,
    recommendations,
  };
}
