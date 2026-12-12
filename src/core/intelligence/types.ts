export const BRIEFING_TYPES = [
  "morning_briefing",
  "midday_check",
  "progress_review",
  "daily_recap",
  "weekly_review",
] as const;

export type BriefingType = (typeof BRIEFING_TYPES)[number];

export interface BriefingSpec {
  type: BriefingType;
  label: string;
  description: string;
  defaultLocalTime: string;
  defaultDayOfWeek: number | null;
  defaultAiEnabled: boolean;
  jobId: string;
}

export const BRIEFING_SPECS: readonly BriefingSpec[] = [
  {
    type: "morning_briefing",
    label: "Ringkasan Pagi",
    description: "Sapaan, agenda hari ini, tenggat waktu, insight terbuka, dan prioritas.",
    defaultLocalTime: "07:00",
    defaultDayOfWeek: null,
    defaultAiEnabled: true,
    jobId: "generate_morning_briefing",
  },
  {
    type: "midday_check",
    label: "Evaluasi Siang",
    description: "Tugas selesai, sisa prioritas, agenda mendatang, dan perubahan sejak pagi.",
    defaultLocalTime: "12:00",
    defaultDayOfWeek: null,
    defaultAiEnabled: false,
    jobId: "generate_midday_check",
  },
  {
    type: "progress_review",
    label: "Evaluasi Progres Proyek",
    description: "Statistik penyelesaian tugas, aktivitas GitHub, tenggat, dan proyek tidak aktif.",
    defaultLocalTime: "18:00",
    defaultDayOfWeek: null,
    defaultAiEnabled: false,
    jobId: "generate_progress_review",
  },
  {
    type: "daily_recap",
    label: "Ringkasan Harian",
    description: "Pekerjaan selesai, aktivitas tercatat, prioritas terbuka, dan persiapan besok.",
    defaultLocalTime: "22:00",
    defaultDayOfWeek: null,
    defaultAiEnabled: true,
    jobId: "generate_daily_recap",
  },
  {
    type: "weekly_review",
    label: "Evaluasi Mingguan",
    description: "Statistik mingguan, progres proyek, aktivitas GitHub, dan saran berbasis bukti.",
    defaultLocalTime: "20:00",
    defaultDayOfWeek: 0, // Minggu
    defaultAiEnabled: true,
    jobId: "generate_weekly_review",
  },
];

export const BRIEFING_SPEC_MAP = new Map<BriefingType, BriefingSpec>(
  BRIEFING_SPECS.map((s) => [s.type, s])
);

export function isBriefingType(value: string): value is BriefingType {
  return (BRIEFING_TYPES as readonly string[]).includes(value);
}

export interface LocalTimeParts {
  dateKey: string; // YYYY-MM-DD
  hour: number;
  minute: number;
  dayOfWeek: number; // 0 = Sunday .. 6 = Saturday
  weekKey: string; // YYYY-Www
}

export function getLocalTimeParts(
  now: Date,
  timeZone = "Asia/Jakarta"
): LocalTimeParts {
  const formatter = new Intl.DateTimeFormat("en-CA", {
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    weekday: "short",
    hour12: false,
    timeZone,
  });

  const parts = formatter.formatToParts(now);
  const get = (t: string) => parts.find((p) => p.type === t)?.value ?? "";
  const year = get("year");
  const month = get("month");
  const day = get("day");
  const hour = Number.parseInt(get("hour"), 10) % 24;
  const minute = Number.parseInt(get("minute"), 10);
  const weekdayStr = get("weekday").toLowerCase();

  const weekdayMap: Record<string, number> = {
    sun: 0,
    mon: 1,
    tue: 2,
    wed: 3,
    thu: 4,
    fri: 5,
    sat: 6,
  };
  const dayOfWeek = weekdayMap[weekdayStr.slice(0, 3)] ?? 0;

  // ISO-like week key based on local date
  const localMidnight = new Date(`${year}-${month}-${day}T00:00:00Z`);
  const startOfYear = new Date(`${year}-01-01T00:00:00Z`);
  const dayOfYear = Math.floor(
    (localMidnight.getTime() - startOfYear.getTime()) / 86400_000
  );
  const weekNum = Math.floor(dayOfYear / 7) + 1;

  return {
    dateKey: `${year}-${month}-${day}`,
    hour,
    minute,
    dayOfWeek,
    weekKey: `${year}-W${String(weekNum).padStart(2, "0")}`,
  };
}

export function getReportingPeriod(
  type: BriefingType,
  now: Date,
  timeZone = "Asia/Jakarta"
): string {
  const local = getLocalTimeParts(now, timeZone);
  return type === "weekly_review" ? local.weekKey : local.dateKey;
}

/**
 * Checks whether a briefing schedule is currently due in the owner's local timezone
 * (supports missed schedule catch-up within the same reporting period).
 */
export function isBriefingScheduleDue(input: {
  localTime: string;
  dayOfWeek: number | null;
  lastGeneratedPeriod: string | null;
  type: BriefingType;
  now: Date;
  timeZone: string;
}): boolean {
  const local = getLocalTimeParts(input.now, input.timeZone);
  const currentPeriod =
    input.type === "weekly_review" ? local.weekKey : local.dateKey;

  if (input.lastGeneratedPeriod === currentPeriod) {
    return false;
  }

  if (input.dayOfWeek !== null && local.dayOfWeek !== input.dayOfWeek) {
    return false;
  }

  const [targetHourStr, targetMinStr] = input.localTime.split(":");
  const targetHour = Number.parseInt(targetHourStr ?? "7", 10);
  const targetMin = Number.parseInt(targetMinStr ?? "0", 10);

  const nowTotalMin = local.hour * 60 + local.minute;
  const targetTotalMin = targetHour * 60 + targetMin;

  return nowTotalMin >= targetTotalMin;
}

export interface SourceFreshnessItem {
  provider: string;
  status: string;
  lastSyncAt: string | null;
  stale: boolean;
}

export interface SourceReferenceItem {
  source: string;
  label: string;
  syncedAt: string | null;
}

export interface StructuredBriefingContext {
  ownerId: string;
  ownerName: string;
  timezone: string;
  now: Date;
  reportingPeriod: string;
  localParts: LocalTimeParts;
  greeting: string;
  stats: {
    activeProjects: number;
    totalProjects: number;
    openTasks: number;
    completedToday: number;
    completedThisWeek: number;
    overdueTasks: number;
    dueWithin24h: number;
    activeInsights: number;
    criticalOrHighInsights: number;
    unreadEmailsLocal: number;
    recentDriveFilesLocal: number;
  };
  agendaToday: { title: string; timeLabel: string }[];
  agendaTomorrow: { title: string; timeLabel: string }[];
  upcomingDeadlines: { title: string; dueLabel: string; projectName: string | null }[];
  priorityTasks: { title: string; projectName: string | null }[];
  completedTasksToday: string[];
  projectSummaries: {
    name: string;
    status: string;
    openTasks: number;
    completedTasks: number;
    inactiveDays: number;
  }[];
  githubHighlights: { repo: string; type: string; title: string }[];
  insights: { title: string; priority: string; source: string }[];
  recentActivityTitles: string[];
  permittedMemories: { title: string; snippet: string }[];
  dataFreshness: SourceFreshnessItem[];
  sourceReferences: SourceReferenceItem[];
  integrationWarnings: string[];
  plannerSummary?: {
    suggestedBlocksCount: number;
    topPriorityTitles: string[];
    conflictCount: number;
    freeRemainingMinutes: number;
    tomorrowLoadMinutes?: number;
    carryoverCount?: number;
  };
  productivitySummary?: {
    periodLabel: string;
    totalTasks: number;
    completedTasks: number;
    pendingTasks: number;
    overdueTasks: number;
    delayedTasks: number;
    completionRate: number;
    previousCompletedTasks: number;
    plannedTasksCount: number;
    completedPlannedCount: number;
    topProjects: { name: string; completed: number; total: number; overdue: number }[];
    nextWeekDeadlines: string[];
    insightTitles: string[];
  };
  contextHash: string;
  aiSafePromptContext: string;
}

export interface DeterministicBriefingOutput {
  headline: string;
  deterministicSummary: string;
}
