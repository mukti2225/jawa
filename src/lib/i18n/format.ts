/**
 * Centralized Indonesian (`id-ID`) date, time, currency, and number formatters.
 * Pure module with zero `@/` imports so unit tests can import it directly.
 */

export const DEFAULT_LOCALE = "id-ID";
export const DEFAULT_TIMEZONE = "Asia/Jakarta";
export const DEFAULT_CURRENCY = "IDR";

function toDate(value: Date | string | number): Date | null {
  const date = value instanceof Date ? value : new Date(value);
  return Number.isNaN(date.getTime()) ? null : date;
}

/**
 * Formats a date in full Indonesian format, e.g. "Kamis, 10 Desember 2026".
 */
export function formatJakartaDate(
  value: Date | string | number,
  timeZone = DEFAULT_TIMEZONE
): string {
  const date = toDate(value);
  if (!date) return "-";
  try {
    return new Intl.DateTimeFormat(DEFAULT_LOCALE, {
      weekday: "long",
      day: "numeric",
      month: "long",
      year: "numeric",
      timeZone,
    }).format(date);
  } catch {
    return date.toDateString();
  }
}

/**
 * Formats a short Indonesian date, e.g. "10 Des 2026".
 */
export function formatJakartaShortDate(
  value: Date | string | number,
  timeZone = DEFAULT_TIMEZONE
): string {
  const date = toDate(value);
  if (!date) return "-";
  try {
    return new Intl.DateTimeFormat(DEFAULT_LOCALE, {
      day: "numeric",
      month: "short",
      year: "numeric",
      timeZone,
    }).format(date);
  } catch {
    return date.toDateString();
  }
}

/**
 * Formats time in WIB using Indonesian dot separator, e.g. "07.00 WIB".
 */
export function formatJakartaTime(
  value: Date | string | number,
  timeZone = DEFAULT_TIMEZONE
): string {
  const date = toDate(value);
  if (!date) return "-";
  try {
    const formatted = new Intl.DateTimeFormat(DEFAULT_LOCALE, {
      hour: "2-digit",
      minute: "2-digit",
      hour12: false,
      timeZone,
    }).format(date);
    return `${formatted.replace(":", ".")} WIB`;
  } catch {
    return date.toISOString();
  }
}

/**
 * Formats date and time in Indonesian, e.g. "10 Des, 07.00 WIB".
 */
export function formatJakartaTimestamp(
  value: Date | string | number,
  timeZone = DEFAULT_TIMEZONE
): string {
  const date = toDate(value);
  if (!date) return "-";
  try {
    const datePart = new Intl.DateTimeFormat(DEFAULT_LOCALE, {
      day: "2-digit",
      month: "short",
      timeZone,
    }).format(date);
    const timePart = formatJakartaTime(date, timeZone);
    return `${datePart}, ${timePart}`;
  } catch {
    return date.toISOString();
  }
}

/**
 * Formats relative time in natural Indonesian, e.g. "5 menit yang lalu", "Hari ini", "Kemarin", "Besok".
 */
export function formatRelativeTimeId(
  value: Date | string | number,
  now: Date = new Date(),
  timeZone = DEFAULT_TIMEZONE
): string {
  const date = toDate(value);
  if (!date) return "-";

  const diffMs = date.getTime() - now.getTime();
  const absMs = Math.abs(diffMs);
  const diffMinutes = Math.round(absMs / (60 * 1000));
  const diffHours = Math.round(absMs / (60 * 60 * 1000));

  if (absMs < 60 * 1000) {
    return "Baru saja";
  }

  if (diffMs < 0) {
    if (diffMinutes < 60) return `${diffMinutes} menit yang lalu`;
    if (diffHours < 24 && isSameJakartaDay(date, now, timeZone)) {
      return `${diffHours} jam yang lalu`;
    }
    const dayDiff = calendarDayDiff(date, now, timeZone);
    if (dayDiff === -1) return "Kemarin";
    if (dayDiff > -7) return `${Math.abs(dayDiff)} hari yang lalu`;
    return formatJakartaShortDate(date, timeZone);
  }

  if (diffMinutes < 60) return `${diffMinutes} menit lagi`;
  if (diffHours < 24 && isSameJakartaDay(date, now, timeZone)) {
    return `${diffHours} jam lagi`;
  }
  const dayDiff = calendarDayDiff(date, now, timeZone);
  if (dayDiff === 0) return "Hari ini";
  if (dayDiff === 1) return "Besok";
  if (dayDiff < 7) return `${dayDiff} hari lagi`;
  return formatJakartaShortDate(date, timeZone);
}

function getJakartaDayKey(date: Date, timeZone = DEFAULT_TIMEZONE): string {
  return new Intl.DateTimeFormat("en-CA", {
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    timeZone,
  }).format(date);
}

function isSameJakartaDay(a: Date, b: Date, timeZone = DEFAULT_TIMEZONE): boolean {
  return getJakartaDayKey(a, timeZone) === getJakartaDayKey(b, timeZone);
}

function calendarDayDiff(
  target: Date,
  base: Date,
  timeZone = DEFAULT_TIMEZONE
): number {
  const targetParts = getJakartaDayKey(target, timeZone).split("-").map(Number);
  const baseParts = getJakartaDayKey(base, timeZone).split("-").map(Number);
  const targetUtc = Date.UTC(targetParts[0], targetParts[1] - 1, targetParts[2]);
  const baseUtc = Date.UTC(baseParts[0], baseParts[1] - 1, baseParts[2]);
  return Math.round((targetUtc - baseUtc) / (24 * 60 * 60 * 1000));
}

/**
 * Formats integer/decimal numbers in Indonesian style, e.g. 1250 -> "1.250".
 */
export function formatNumberId(value: number): string {
  return new Intl.NumberFormat(DEFAULT_LOCALE).format(value);
}

/**
 * Formats Indonesian Rupiah without trailing decimals, e.g. 150000 -> "Rp150.000".
 */
export function formatCurrencyIdr(value: number): string {
  const formatted = new Intl.NumberFormat(DEFAULT_LOCALE, {
    style: "currency",
    currency: DEFAULT_CURRENCY,
    minimumFractionDigits: 0,
    maximumFractionDigits: 0,
  }).format(value);
  return formatted.replace(/\s+/g, "");
}

/**
 * Formats percentage, e.g. 75 -> "75%".
 */
export function formatPercentId(value: number): string {
  return `${formatNumberId(Math.round(value))}%`;
}

/**
 * Returns a natural Indonesian greeting based on Asia/Jakarta hour.
 */
export function getGreetingId(
  date: Date = new Date(),
  timeZone = DEFAULT_TIMEZONE
): string {
  try {
    const hourStr = new Intl.DateTimeFormat("en-US", {
      hour: "numeric",
      hour12: false,
      timeZone,
    }).format(date);
    const hour = Number.parseInt(hourStr, 10);
    if (hour >= 4 && hour < 11) return "Selamat pagi";
    if (hour >= 11 && hour < 15) return "Selamat siang";
    if (hour >= 15 && hour < 18) return "Selamat sore";
    return "Selamat malam";
  } catch {
    return "Halo";
  }
}

/**
 * Translates due-date threshold into Indonesian presentation labels.
 */
export function getDueThresholdId(
  dueAt: Date | string | null,
  now: Date = new Date()
): {
  label: string;
  threshold: "Overdue" | "Today" | "H-1" | "Upcoming" | null;
} {
  const date = dueAt ? toDate(dueAt) : null;
  if (!date) return { label: "Tanpa tenggat", threshold: null };

  const diffHours = (date.getTime() - now.getTime()) / (1000 * 60 * 60);

  if (diffHours < 0) {
    return { label: "Terlambat", threshold: "Overdue" };
  }
  if (diffHours <= 24) {
    return { label: "Hari ini", threshold: "Today" };
  }
  if (diffHours <= 48) {
    return { label: "Besok", threshold: "H-1" };
  }
  return { label: "Mendatang", threshold: "Upcoming" };
}
