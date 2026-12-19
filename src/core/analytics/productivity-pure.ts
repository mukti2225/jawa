/**
 * Pure, deterministic Personal Productivity Analytics Engine.
 * Timezone default: Asia/Jakarta (WIB, UTC+07:00).
 * Zero DB, zero Gemini, zero React dependencies.
 */

import {
  getJakartaDateKey,
  shiftJakartaDateKey,
} from "../tasks/daily-tasks-pure.ts";
import {
  buildDailyPlan,
  type PlannerCalendarEventInput,
  type PlannerCalendarSource,
  type PlannerPreferences,
  type PlannerTaskInput,
  type DailyPlanResult,
} from "../planner/daily-planner-pure.ts";

export type AnalyticsPeriod = "today" | "weekly" | "monthly" | "custom";

export interface AnalyticsTaskInput {
  id: string;
  title: string;
  scheduledDate: string | null;
  completed: boolean;
  status: string; // "todo" | "done" | "cancelled"
  isPriority: boolean;
  dueAtIso: string | null;
  completedAtIso: string | null;
  createdAtIso: string;
  projectId: string | null;
  projectName: string | null;
  description: string | null;
}

export interface AnalyticsProjectInput {
  id: string;
  name: string;
  status: string;
  updatedAtIso: string;
}

export interface PeriodBounds {
  period: AnalyticsPeriod;
  startDateKey: string;
  endDateKey: string;
  prevStartDateKey: string;
  prevEndDateKey: string;
  labelJakarta: string;
}

export interface DailyCompletionPoint {
  dateKey: string;
  shortLabel: string;
  completedCount: number;
  scheduledCount: number;
}

export interface ProjectAnalyticsItem {
  projectId: string | null;
  projectName: string;
  totalTasks: number;
  completedTasks: number;
  remainingTasks: number;
  upcomingDeadlinesCount: number;
  overdueTasksCount: number;
  completionRate: number;
  sharePercent: number;
}

export interface ProductivityInsightItem {
  id: string;
  severity: "info" | "warning" | "positive";
  title: string;
  detail: string;
  evidence: string;
}

export interface PlanningAccuracySummary {
  plannedTasksCount: number;
  completedPlannedCount: number;
  unallocatedTodayCount: number;
  calendarConflictsCount: number;
  estimatedWorkloadMinutes: number;
  availableWorkMinutes: number;
  calendarSource: PlannerCalendarSource;
}

export interface WorkPatternMemoryCandidate {
  title: string;
  content: string;
  category: "routines" | "preferences";
  evidenceCount: number;
}

export interface AnalyticsTaskListItem {
  id: string;
  title: string;
  projectName: string | null;
  dueAtIso: string | null;
  scheduledDate: string | null;
}

export interface ProductivityAnalyticsResult {
  bounds: PeriodBounds;
  taskLists: {
    completed: AnalyticsTaskListItem[];
    delayed: AnalyticsTaskListItem[];
    overdue: AnalyticsTaskListItem[];
    pending: AnalyticsTaskListItem[];
  };
  summary: {
    totalTasks: number;
    completedTasks: number;
    pendingTasks: number;
    cancelledTasksExcluded: number;
    delayedTasks: number;
    overdueTasks: number;
    onTimeCompletedTasks: number;
    completionRate: number;
    onTimeRate: number;
    activeProjectsCount: number;
    previousCompletedTasks: number;
    previousCompletionRate: number;
    completionDelta: number;
  };
  completionSeries: DailyCompletionPoint[];
  projectDistribution: ProjectAnalyticsItem[];
  planningAccuracy: PlanningAccuracySummary;
  insights: ProductivityInsightItem[];
  memoryPatternCandidate: WorkPatternMemoryCandidate | null;
  hasHistoricalData: boolean;
  limitationsNotice: string | null;
  calculationBasisNote: string;
}

function getJakartaWeekdayIndex(dateKey: string): number {
  const d = new Date(`${dateKey}T12:00:00+07:00`);
  const wd = new Intl.DateTimeFormat("en-US", {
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
  return map[wd] ?? 1;
}

function daysBetweenDateKeys(startKey: string, endKey: string): number {
  const s = new Date(`${startKey}T12:00:00+07:00`).getTime();
  const e = new Date(`${endKey}T12:00:00+07:00`).getTime();
  return Math.max(1, Math.round((e - s) / 86_400_000) + 1);
}

function formatShortDayLabel(dateKey: string): string {
  const d = new Date(`${dateKey}T12:00:00+07:00`);
  return new Intl.DateTimeFormat("id-ID", {
    timeZone: "Asia/Jakarta",
    day: "numeric",
    month: "short",
  }).format(d);
}

export function computePeriodBoundsJakarta(input: {
  period: AnalyticsPeriod;
  now?: Date;
  customStartKey?: string;
  customEndKey?: string;
}): PeriodBounds {
  const now = input.now ?? new Date();
  const todayKey = getJakartaDateKey(now);

  if (input.period === "today") {
    const prev = shiftJakartaDateKey(todayKey, -1);
    return {
      period: "today",
      startDateKey: todayKey,
      endDateKey: todayKey,
      prevStartDateKey: prev,
      prevEndDateKey: prev,
      labelJakarta: `Hari Ini (${formatShortDayLabel(todayKey)})`,
    };
  }

  if (input.period === "weekly") {
    const wd = getJakartaWeekdayIndex(todayKey); // 0=Sun..6=Sat
    const diffToMon = wd === 0 ? -6 : 1 - wd;
    const startKey = shiftJakartaDateKey(todayKey, diffToMon);
    const endKey = shiftJakartaDateKey(startKey, 6);
    const prevStart = shiftJakartaDateKey(startKey, -7);
    const prevEnd = shiftJakartaDateKey(startKey, -1);
    return {
      period: "weekly",
      startDateKey: startKey,
      endDateKey: endKey,
      prevStartDateKey: prevStart,
      prevEndDateKey: prevEnd,
      labelJakarta: `Minggu Ini (${formatShortDayLabel(startKey)} – ${formatShortDayLabel(endKey)})`,
    };
  }

  if (input.period === "monthly") {
    const [yStr, mStr] = todayKey.split("-");
    const year = Number.parseInt(yStr, 10);
    const month = Number.parseInt(mStr, 10);
    const startKey = `${yStr}-${mStr}-01`;
    const lastDay = new Date(Date.UTC(year, month, 0)).getUTCDate();
    const endKey = `${yStr}-${mStr}-${String(lastDay).padStart(2, "0")}`;

    const prevMonth = month === 1 ? 12 : month - 1;
    const prevYear = month === 1 ? year - 1 : year;
    const prevLastDay = new Date(Date.UTC(prevYear, prevMonth, 0)).getUTCDate();
    const prevStart = `${prevYear}-${String(prevMonth).padStart(2, "0")}-01`;
    const prevEnd = `${prevYear}-${String(prevMonth).padStart(2, "0")}-${String(prevLastDay).padStart(2, "0")}`;

    const monthLabel = new Intl.DateTimeFormat("id-ID", {
      timeZone: "Asia/Jakarta",
      month: "long",
      year: "numeric",
    }).format(now);

    return {
      period: "monthly",
      startDateKey: startKey,
      endDateKey: endKey,
      prevStartDateKey: prevStart,
      prevEndDateKey: prevEnd,
      labelJakarta: monthLabel,
    };
  }

  // Custom range
  const startKey =
    input.customStartKey && /^\d{4}-\d{2}-\d{2}$/.test(input.customStartKey)
      ? input.customStartKey
      : shiftJakartaDateKey(todayKey, -6);
  const rawEnd =
    input.customEndKey && /^\d{4}-\d{2}-\d{2}$/.test(input.customEndKey)
      ? input.customEndKey
      : todayKey;
  const endKey = rawEnd >= startKey ? rawEnd : startKey;
  const span = daysBetweenDateKeys(startKey, endKey);
  const prevEnd = shiftJakartaDateKey(startKey, -1);
  const prevStart = shiftJakartaDateKey(prevEnd, -(span - 1));

  return {
    period: "custom",
    startDateKey: startKey,
    endDateKey: endKey,
    prevStartDateKey: prevStart,
    prevEndDateKey: prevEnd,
    labelJakarta: `${formatShortDayLabel(startKey)} – ${formatShortDayLabel(endKey)}`,
  };
}

function getEffectiveCompletedDateKey(task: AnalyticsTaskInput): string | null {
  if (!task.completed && task.status !== "done") return null;
  if (task.completedAtIso) {
    return getJakartaDateKey(new Date(task.completedAtIso));
  }
  return task.scheduledDate ?? null;
}

function isInDateKeyRange(
  dateKey: string | null,
  startKey: string,
  endKey: string
): boolean {
  if (!dateKey) return false;
  return dateKey >= startKey && dateKey <= endKey;
}

function computeWindowMetrics(
  tasks: AnalyticsTaskInput[],
  startKey: string,
  endKey: string,
  todayKey: string,
  nowMs: number
) {
  const nonCancelled = tasks.filter((t) => t.status !== "cancelled");
  const cancelledCount = tasks.length - nonCancelled.length;

  const relevant = nonCancelled.filter((t) => {
    const doneKey = getEffectiveCompletedDateKey(t);
    const dueKey = t.dueAtIso ? getJakartaDateKey(new Date(t.dueAtIso)) : null;
    if (isInDateKeyRange(doneKey, startKey, endKey)) return true;
    if (isInDateKeyRange(t.scheduledDate, startKey, endKey)) return true;
    if (isInDateKeyRange(dueKey, startKey, endKey)) return true;
    // Include open carryover tasks if current window includes today
    if (
      !t.completed &&
      t.status !== "done" &&
      t.scheduledDate &&
      t.scheduledDate <= endKey &&
      todayKey >= startKey &&
      todayKey <= endKey
    ) {
      return true;
    }
    return false;
  });

  const completedInPeriod = relevant.filter((t) => {
    const doneKey = getEffectiveCompletedDateKey(t);
    return isInDateKeyRange(doneKey, startKey, endKey);
  });

  const pendingInPeriod = relevant.filter(
    (t) => !t.completed && t.status !== "done"
  );

  const delayedTasks = pendingInPeriod.filter(
    (t) => Boolean(t.scheduledDate && t.scheduledDate < todayKey)
  );

  const overdueTasks = pendingInPeriod.filter(
    (t) => Boolean(t.dueAtIso && new Date(t.dueAtIso).getTime() < nowMs)
  );

  const onTimeCompleted = completedInPeriod.filter((t) => {
    if (!t.dueAtIso || !t.completedAtIso) return true;
    return new Date(t.completedAtIso).getTime() <= new Date(t.dueAtIso).getTime();
  });

  const totalTasks = relevant.length;
  const completedCount = completedInPeriod.length;
  const completionRate =
    totalTasks > 0 ? Math.round((completedCount / totalTasks) * 100) : 0;
  const onTimeRate =
    completedCount > 0
      ? Math.round((onTimeCompleted.length / completedCount) * 100)
      : 0;

  return {
    relevant,
    completedInPeriod,
    pendingInPeriod,
    delayedTasks,
    overdueTasks,
    onTimeCompleted,
    cancelledCount,
    totalTasks,
    completedCount,
    completionRate,
    onTimeRate,
  };
}

export function computeProductivityAnalytics(input: {
  tasks: AnalyticsTaskInput[];
  projects: AnalyticsProjectInput[];
  /** The same current-day plan used by the Planner page. */
  dailyPlan?: DailyPlanResult;
  calendarEvents?: PlannerCalendarEventInput[];
  calendarSource?: PlannerCalendarSource;
  plannerPreferences?: Partial<PlannerPreferences>;
  period?: AnalyticsPeriod;
  customStartKey?: string;
  customEndKey?: string;
  now?: Date;
  /** Reference date used only to select the period window (e.g. previous week). */
  referenceDate?: Date;
}): ProductivityAnalyticsResult {
  const now = input.now ?? new Date();
  const nowMs = now.getTime();
  const todayKey = getJakartaDateKey(now);
  const bounds = computePeriodBoundsJakarta({
    period: input.period ?? "weekly",
    now: input.referenceDate ?? now,
    customStartKey: input.customStartKey,
    customEndKey: input.customEndKey,
  });

  const current = computeWindowMetrics(
    input.tasks,
    bounds.startDateKey,
    bounds.endDateKey,
    todayKey,
    nowMs
  );
  const previous = computeWindowMetrics(
    input.tasks,
    bounds.prevStartDateKey,
    bounds.prevEndDateKey,
    todayKey,
    nowMs
  );

  // Build daily completion series across bounds
  const spanDays = Math.min(
    31,
    daysBetweenDateKeys(bounds.startDateKey, bounds.endDateKey)
  );
  const completionSeries: DailyCompletionPoint[] = [];
  for (let i = 0; i < spanDays; i++) {
    const key = shiftJakartaDateKey(bounds.startDateKey, i);
    const completedCount = current.completedInPeriod.filter(
      (t) => getEffectiveCompletedDateKey(t) === key
    ).length;
    const scheduledCount = current.relevant.filter(
      (t) => t.scheduledDate === key
    ).length;
    completionSeries.push({
      dateKey: key,
      shortLabel: formatShortDayLabel(key),
      completedCount,
      scheduledCount,
    });
  }

  // Project distribution (including "Tanpa Proyek")
  const projectMap = new Map<string, AnalyticsProjectInput>(
    input.projects.map((p) => [p.id, p])
  );
  const grouped = new Map<
    string,
    { projectId: string | null; projectName: string; tasks: AnalyticsTaskInput[] }
  >();

  for (const t of current.relevant) {
    const key = t.projectId ?? "__none__";
    const name =
      t.projectName ??
      (t.projectId ? projectMap.get(t.projectId)?.name : null) ??
      "Tanpa Proyek";
    const bucket = grouped.get(key) ?? {
      projectId: t.projectId,
      projectName: name,
      tasks: [],
    };
    bucket.tasks.push(t);
    grouped.set(key, bucket);
  }

  const horizon72hMs = nowMs + 72 * 3_600_000;
  const projectDistribution: ProjectAnalyticsItem[] = Array.from(grouped.values())
    .map((g) => {
      const total = g.tasks.length;
      const done = g.tasks.filter(
        (t) =>
          (t.completed || t.status === "done") &&
          isInDateKeyRange(
            getEffectiveCompletedDateKey(t),
            bounds.startDateKey,
            bounds.endDateKey
          )
      ).length;
      const remaining = g.tasks.filter(
        (t) => !t.completed && t.status !== "done"
      ).length;
      const upcoming = g.tasks.filter(
        (t) =>
          !t.completed &&
          t.status !== "done" &&
          t.dueAtIso &&
          new Date(t.dueAtIso).getTime() >= nowMs &&
          new Date(t.dueAtIso).getTime() <= horizon72hMs
      ).length;
      const overdue = g.tasks.filter(
        (t) =>
          !t.completed &&
          t.status !== "done" &&
          t.dueAtIso &&
          new Date(t.dueAtIso).getTime() < nowMs
      ).length;

      return {
        projectId: g.projectId,
        projectName: g.projectName,
        totalTasks: total,
        completedTasks: done,
        remainingTasks: remaining,
        upcomingDeadlinesCount: upcoming,
        overdueTasksCount: overdue,
        completionRate: total > 0 ? Math.round((done / total) * 100) : 0,
        sharePercent:
          current.totalTasks > 0
            ? Math.round((total / current.totalTasks) * 100)
            : 0,
      };
    })
    .sort((a, b) => b.totalTasks - a.totalTasks);

  // Planning accuracy via Smart Daily Planner
  const plannerTasks: PlannerTaskInput[] = input.tasks.map((t) => ({
    id: t.id,
    title: t.title,
    description: t.description,
    scheduledDate: t.scheduledDate,
    completed: t.completed,
    status: t.status,
    isPriority: t.isPriority,
    dueAtIso: t.dueAtIso,
    projectId: t.projectId,
    projectName: t.projectName,
    projectStatus: t.projectId ? projectMap.get(t.projectId)?.status ?? null : null,
  }));

  const todayPlan = input.dailyPlan ?? buildDailyPlan({
    targetDateKey: todayKey,
    tasks: plannerTasks,
    calendarEvents: input.calendarEvents ?? [],
    preferences: input.plannerPreferences,
    now,
  });

  const plannedInPeriod = current.relevant.filter((t) =>
    isInDateKeyRange(t.scheduledDate, bounds.startDateKey, bounds.endDateKey)
  );
  const completedPlanned = plannedInPeriod.filter(
    (t) => t.completed || t.status === "done"
  );

  const planningAccuracy: PlanningAccuracySummary = {
    plannedTasksCount: plannedInPeriod.length,
    completedPlannedCount: completedPlanned.length,
    unallocatedTodayCount: todayPlan.unscheduledTasks.length,
    calendarConflictsCount: todayPlan.conflicts.length,
    estimatedWorkloadMinutes: todayPlan.totalEstimatedMinutes,
    availableWorkMinutes: todayPlan.availableWorkMinutes,
    calendarSource: input.calendarSource ?? "none",
  };

  // Deterministic, evidence-backed insights
  const insights: ProductivityInsightItem[] = [];
  if (current.delayedTasks.length > 0) {
    insights.push({
      id: "delayed-tasks",
      severity: "warning",
      title: `${current.delayedTasks.length} tugas masih tertunda`,
      detail: "Tugas yang dijadwalkan sebelum hari ini belum diselesaikan.",
      evidence: `Daftar tugas tertunda: ${current.delayedTasks
        .slice(0, 3)
        .map((t) => t.title)
        .join(", ")}.`,
    });
  }

  if (current.overdueTasks.length > 0) {
    insights.push({
      id: "overdue-tasks",
      severity: "warning",
      title: `${current.overdueTasks.length} tugas melewati tenggat`,
      detail: "Perlu peninjauan ulang prioritas atau pembaruan jadwal.",
      evidence: `Melewati tenggat: ${current.overdueTasks
        .slice(0, 3)
        .map((t) => t.title)
        .join(", ")}.`,
    });
  }

  if (
    previous.completedCount > 0 &&
    current.completedCount > previous.completedCount
  ) {
    insights.push({
      id: "completion-up",
      severity: "positive",
      title: "Penyelesaian tugas meningkat",
      detail: `${current.completedCount} tugas selesai pada periode ini, naik dari ${previous.completedCount} pada periode sebelumnya.`,
      evidence: `Completion rate ${current.completionRate}% vs ${previous.completionRate}%.`,
    });
  }

  if (todayPlan.totalEstimatedMinutes > todayPlan.availableWorkMinutes && todayPlan.totalTasksCount > 0) {
    insights.push({
      id: "overloaded-today",
      severity: "warning",
      title: "Rencana harian lebih padat dari waktu kerja tersedia",
      detail: `Estimasi waktu terjadwal ${todayPlan.totalEstimatedMinutes} menit melebihi sisa waktu ${todayPlan.availableWorkMinutes} menit.`,
      evidence: `${todayPlan.unscheduledTasks.length} tugas belum mendapat slot di Rencana Hari Ini.`,
    });
  }

  const inactiveActiveProjects = input.projects.filter((p) => {
    if (p.status !== "Active") return false;
    const ageDays = (nowMs - new Date(p.updatedAtIso).getTime()) / 86_400_000;
    return ageDays >= 7;
  });
  if (inactiveActiveProjects.length > 0) {
    insights.push({
      id: "inactive-projects",
      severity: "info",
      title: `${inactiveActiveProjects.length} proyek aktif belum ada pembaruan 7+ hari`,
      detail: "Tinjau kembali proyek yang belum memiliki progres terbaru.",
      evidence: inactiveActiveProjects
        .slice(0, 3)
        .map((p) => p.name)
        .join(", "),
    });
  }

  // Transparent historical availability check
  const hasHistoricalData =
    previous.totalTasks > 0 ||
    input.tasks.some(
      (t) =>
        Boolean(t.completedAtIso) &&
        getJakartaDateKey(new Date(t.completedAtIso!)) < bounds.startDateKey
    );

  const limitationsNotice = !hasHistoricalData
    ? "Data historis penyelesaian pada periode sebelumnya belum tersedia di database."
    : null;

  // Evidence-backed Memory Proposal candidate (never auto-saved!)
  let memoryPatternCandidate: WorkPatternMemoryCandidate | null = null;
  const withCompletedAt = input.tasks.filter((t) => Boolean(t.completedAtIso));
  if (withCompletedAt.length >= 5) {
    let morningCount = 0;
    let afternoonCount = 0;
    for (const t of withCompletedAt) {
      const hour = (new Date(t.completedAtIso!).getUTCHours() + 7) % 24;
      if (hour >= 5 && hour < 12) morningCount++;
      else if (hour >= 12 && hour < 18) afternoonCount++;
    }
    if (morningCount / withCompletedAt.length >= 0.7) {
      memoryPatternCandidate = {
        title: "Pola waktu fokus pagi",
        content: `Berdasarkan ${morningCount} dari ${withCompletedAt.length} tugas terselesaikan, sebagian besar pekerjaan diselesaikan pada pagi hari (05:00–12:00 WIB).`,
        category: "routines",
        evidenceCount: morningCount,
      };
    } else if (afternoonCount / withCompletedAt.length >= 0.7) {
      memoryPatternCandidate = {
        title: "Pola waktu fokus siang/sore",
        content: `Berdasarkan ${afternoonCount} dari ${withCompletedAt.length} tugas terselesaikan, sebagian besar pekerjaan diselesaikan pada siang/sore hari (12:00–18:00 WIB).`,
        category: "routines",
        evidenceCount: afternoonCount,
      };
    }
  }

  const toListItem = (t: AnalyticsTaskInput): AnalyticsTaskListItem => ({
    id: t.id,
    title: t.title,
    projectName: t.projectName,
    dueAtIso: t.dueAtIso,
    scheduledDate: t.scheduledDate,
  });

  return {
    bounds,
    taskLists: {
      completed: current.completedInPeriod.slice(0, 20).map(toListItem),
      delayed: current.delayedTasks.slice(0, 20).map(toListItem),
      overdue: current.overdueTasks.slice(0, 20).map(toListItem),
      pending: current.pendingInPeriod.slice(0, 20).map(toListItem),
    },
    summary: {
      totalTasks: current.totalTasks,
      completedTasks: current.completedCount,
      pendingTasks: current.pendingInPeriod.length,
      cancelledTasksExcluded: current.cancelledCount,
      delayedTasks: current.delayedTasks.length,
      overdueTasks: current.overdueTasks.length,
      onTimeCompletedTasks: current.onTimeCompleted.length,
      completionRate: current.completionRate,
      onTimeRate: current.onTimeRate,
      activeProjectsCount: input.projects.filter((p) => p.status === "Active")
        .length,
      previousCompletedTasks: previous.completedCount,
      previousCompletionRate: previous.completionRate,
      completionDelta: current.completedCount - previous.completedCount,
    },
    completionSeries,
    projectDistribution,
    planningAccuracy,
    insights,
    memoryPatternCandidate,
    hasHistoricalData,
    limitationsNotice,
    calculationBasisNote:
      "Persentase dan distribusi proyek dihitung dari jumlah tugas aktual pada periode terpilih (tugas dibatalkan dikecualikan), bukan ukuran durasi atau tingkat kesulitan.",
  };
}
