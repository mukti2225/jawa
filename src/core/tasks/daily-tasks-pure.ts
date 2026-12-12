/**
 * Pure, deterministic Daily To-Do, Smart Quick Input & Progress Engine.
 * Timezone: Asia/Jakarta (WIB, UTC+07:00). Zero DB/React dependencies.
 */

export type TaskStatus = "todo" | "done" | "cancelled";

export interface DailyTaskRecord {
  id: string;
  title: string;
  description: string | null;
  scheduledDate: string | null;
  status: string;
  completed: boolean;
  isPriority: boolean;
  dueAt: Date | null;
  reminderAt: Date | null;
  completedAt: Date | null;
  projectId: string | null;
  createdAt: Date;
}

export interface DailyProgressMetrics {
  total: number;
  completed: number;
  pending: number;
  percent: number;
}

export interface ParsedSmartTaskItem {
  title: string;
  scheduledDate: string;
  dueAtIso: string | null;
  reminderAtIso: string | null;
  isPriority: boolean;
  ambiguousTimeHour: number | null;
  timeLabel: string | null;
}

export interface SmartTaskParseResult {
  items: ParsedSmartTaskItem[];
  needsConfirmation: boolean;
  reason: "multiple_tasks" | "ambiguous_time" | null;
}

const WEEKDAY_MAP: Record<string, number> = {
  minggu: 0,
  ahad: 0,
  senin: 1,
  selasa: 2,
  rabu: 3,
  kamis: 4,
  jumat: 5,
  sabtu: 6,
};

function pad2(n: number): string {
  return String(n).padStart(2, "0");
}

function getJakartaParts(ref: Date = new Date()): {
  year: number;
  month: number;
  day: number;
  weekday: number;
  hour: number;
  minute: number;
} {
  const fmt = new Intl.DateTimeFormat("en-US", {
    timeZone: "Asia/Jakarta",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    weekday: "short",
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
  });
  const parts = fmt.formatToParts(ref);
  const get = (t: string) => parts.find((p) => p.type === t)?.value ?? "0";
  const wdMap: Record<string, number> = {
    Sun: 0,
    Mon: 1,
    Tue: 2,
    Wed: 3,
    Thu: 4,
    Fri: 5,
    Sat: 6,
  };
  return {
    year: Number.parseInt(get("year"), 10),
    month: Number.parseInt(get("month"), 10),
    day: Number.parseInt(get("day"), 10),
    weekday: wdMap[get("weekday")] ?? 0,
    hour: Number.parseInt(get("hour"), 10) % 24,
    minute: Number.parseInt(get("minute"), 10),
  };
}

export function getJakartaDateKey(ref: Date = new Date()): string {
  const p = getJakartaParts(ref);
  return `${p.year}-${pad2(p.month)}-${pad2(p.day)}`;
}

export function shiftJakartaDateKey(dateKey: string, deltaDays: number): string {
  const [y, m, d] = dateKey.split("-").map((v) => Number.parseInt(v, 10));
  if (!y || !m || !d) return getJakartaDateKey();
  const dt = new Date(Date.UTC(y, m - 1, d + deltaDays, 12, 0, 0));
  return `${dt.getUTCFullYear()}-${pad2(dt.getUTCMonth() + 1)}-${pad2(
    dt.getUTCDate()
  )}`;
}

export function formatJakartaDateLabel(
  dateKey: string,
  todayKey: string = getJakartaDateKey()
): string {
  if (dateKey === todayKey) return "Hari ini";
  if (dateKey === shiftJakartaDateKey(todayKey, 1)) return "Besok";
  if (dateKey === shiftJakartaDateKey(todayKey, -1)) return "Kemarin";
  const [y, m, d] = dateKey.split("-").map((v) => Number.parseInt(v, 10));
  if (!y || !m || !d) return dateKey;
  const dt = new Date(Date.UTC(y, m - 1, d, 12, 0, 0));
  return new Intl.DateTimeFormat("id-ID", {
    timeZone: "Asia/Jakarta",
    weekday: "short",
    day: "numeric",
    month: "short",
    year: "numeric",
  }).format(dt);
}

export function buildJakartaIso(
  dateKey: string,
  hour: number,
  minute: number
): string {
  const safeHour = Math.max(0, Math.min(23, hour));
  const safeMin = Math.max(0, Math.min(59, minute));
  return new Date(
    `${dateKey}T${pad2(safeHour)}:${pad2(safeMin)}:00+07:00`
  ).toISOString();
}

function parseSingleTaskSegment(
  segment: string,
  now: Date
): ParsedSmartTaskItem {
  const todayKey = getJakartaDateKey(now);
  const parts = getJakartaParts(now);
  let working = segment.trim();
  let scheduledDate = todayKey;
  let isPriority = false;
  let dueAtIso: string | null = null;
  let reminderAtIso: string | null = null;
  let ambiguousTimeHour: number | null = null;
  let timeLabel: string | null = null;

  // Priority cues
  if (/(^|\s)(!|penting|prioritas|urgent)\b/i.test(working)) {
    isPriority = true;
    working = working
      .replace(/(^|\s)(!|penting|prioritas|urgent)\b/gi, " ")
      .trim();
  }

  // Relative date cues
  if (/\blusa\b/i.test(working)) {
    scheduledDate = shiftJakartaDateKey(todayKey, 2);
    working = working.replace(/\blusa\b/gi, " ");
  } else if (/\bbesok\b/i.test(working)) {
    scheduledDate = shiftJakartaDateKey(todayKey, 1);
    working = working.replace(/\bbesok\b/gi, " ");
  } else if (/\bhari ini\b/i.test(working)) {
    scheduledDate = todayKey;
    working = working.replace(/\bhari ini\b/gi, " ");
  } else {
    const wdMatch = working.match(
      /\b(senin|selasa|rabu|kamis|jumat|sabtu|minggu|ahad)\b/i
    );
    if (wdMatch) {
      const targetWd = WEEKDAY_MAP[wdMatch[1].toLowerCase()];
      if (targetWd !== undefined) {
        let diff = (targetWd - parts.weekday + 7) % 7;
        if (diff === 0) diff = 7;
        scheduledDate = shiftJakartaDateKey(todayKey, diff);
        working = working.replace(wdMatch[0], " ");
      }
    }
  }

  // Time & deadline/reminder cues
  const timeRegex =
    /\b(sebelum\s+|deadline\s+|batas\s+|ingatkan\s+)?(?:jam|pukul)\s+(\d{1,2})(?:[:.](\d{2}))?(?:\s*(pagi|siang|sore|malam))?\b/i;
  const timeMatch = working.match(timeRegex);
  if (timeMatch) {
    const prefix = (timeMatch[1] ?? "").trim().toLowerCase();
    const rawHour = Number.parseInt(timeMatch[2], 10);
    const minute = timeMatch[3] ? Number.parseInt(timeMatch[3], 10) : 0;
    const period = timeMatch[4]?.toLowerCase() ?? null;

    if (rawHour >= 0 && rawHour <= 23 && minute >= 0 && minute <= 59) {
      let resolvedHour = rawHour;
      if (period === "siang" && rawHour < 12 && rawHour >= 1) {
        resolvedHour = rawHour === 11 ? 11 : rawHour + 12;
      } else if (
        (period === "sore" || period === "malam") &&
        rawHour < 12 &&
        rawHour >= 1
      ) {
        resolvedHour = rawHour + 12;
      } else if (period === "pagi" && rawHour === 12) {
        resolvedHour = 0;
      } else if (!period && rawHour >= 1 && rawHour <= 11) {
        // Ambiguous 1-11 without pagi/siang/sore/malam
        ambiguousTimeHour = rawHour;
      }

      const iso = buildJakartaIso(scheduledDate, resolvedHour, minute);
      timeLabel = `${pad2(resolvedHour)}:${pad2(minute)} WIB`;
      if (
        prefix.startsWith("sebelum") ||
        prefix.startsWith("deadline") ||
        prefix.startsWith("batas")
      ) {
        dueAtIso = iso;
      } else {
        reminderAtIso = iso;
      }
      working = working.replace(timeMatch[0], " ");
    }
  }

  const cleanedTitle = working
    .replace(/\s{2,}/g, " ")
    .replace(/^[,.\-:\s]+|[,.\-:\s]+$/g, "")
    .trim();

  return {
    title: cleanedTitle || segment.trim(),
    scheduledDate,
    dueAtIso,
    reminderAtIso,
    isPriority,
    ambiguousTimeHour,
    timeLabel,
  };
}

export function parseSmartTaskInput(
  raw: string,
  now: Date = new Date()
): SmartTaskParseResult {
  const segments = raw
    .split(/[\n;]+/)
    .map((s) => s.trim())
    .filter(Boolean);

  if (segments.length === 0) {
    return { items: [], needsConfirmation: false, reason: null };
  }

  const items = segments.map((seg) => parseSingleTaskSegment(seg, now));
  const hasAmbiguity = items.some((i) => i.ambiguousTimeHour !== null);
  const multiple = items.length > 1;

  return {
    items,
    needsConfirmation: multiple || hasAmbiguity,
    reason: multiple ? "multiple_tasks" : hasAmbiguity ? "ambiguous_time" : null,
  };
}

export function resolveTaskEffectiveDateKey(task: {
  scheduledDate: string | null;
  dueAt: Date | null;
  projectId: string | null;
  createdAt: Date;
}): string | null {
  if (task.scheduledDate) return task.scheduledDate;
  if (task.dueAt) return getJakartaDateKey(task.dueAt);
  if (!task.projectId) return getJakartaDateKey(task.createdAt);
  return null;
}

export function filterTasksForDate<
  T extends {
    scheduledDate: string | null;
    dueAt: Date | null;
    projectId: string | null;
    createdAt: Date;
  },
>(allTasks: T[], targetDateKey: string): T[] {
  return allTasks.filter(
    (task) => resolveTaskEffectiveDateKey(task) === targetDateKey
  );
}

export function computeDailyProgress<
  T extends { completed: boolean; status?: string },
>(tasksOnDate: T[]): DailyProgressMetrics {
  const active = tasksOnDate.filter((t) => t.status !== "cancelled");
  const total = active.length;
  const completed = active.filter(
    (t) => t.completed || t.status === "done"
  ).length;
  const pending = Math.max(0, total - completed);
  const percent = total > 0 ? Math.round((completed / total) * 100) : 0;
  return { total, completed, pending, percent };
}

export function getCarryoverUnfinishedTasks<
  T extends {
    scheduledDate: string | null;
    dueAt: Date | null;
    projectId: string | null;
    createdAt: Date;
    completed: boolean;
    status?: string;
  },
>(allTasks: T[], todayDateKey: string = getJakartaDateKey()): T[] {
  return allTasks.filter((task) => {
    if (task.completed || task.status === "done" || task.status === "cancelled") {
      return false;
    }
    const key = resolveTaskEffectiveDateKey(task);
    return key !== null && key < todayDateKey;
  });
}
