export interface ParsedIndonesianSchedule {
  ok: true;
  startAtUtc: string;
  endAtUtc: string;
  durationMinutes: number;
  labelJakarta: string;
  dateKeyJakarta: string;
  timeExplicit: boolean;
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

function getJakartaParts(ref: Date): {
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

function pad2(n: number): string {
  return String(n).padStart(2, "0");
}

function formatJakartaRange(start: Date, end: Date): string {
  const dateFmt = new Intl.DateTimeFormat("id-ID", {
    timeZone: "Asia/Jakarta",
    day: "numeric",
    month: "long",
    year: "numeric",
  }).format(start);
  const timeFmt = new Intl.DateTimeFormat("id-ID", {
    timeZone: "Asia/Jakarta",
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
  });
  return `${dateFmt}, ${timeFmt.format(start)}–${timeFmt.format(end)} WIB`;
}

/**
 * Deterministic Natural Language Scheduling parser for Bahasa Indonesia (Asia/Jakarta default).
 * Supports: "besok pagi", "lusa", "Senin depan", "tanggal 15 jam 10",
 * "dua jam lagi", "selama 1 jam", "jam 2 siang", "Jumat sore".
 */
export function parseIndonesianSchedule(
  text: string,
  referenceNow: Date = new Date()
): ParsedIndonesianSchedule | { ok: false; reason: string } {
  const lower = text.toLowerCase().trim();
  const base = getJakartaParts(referenceNow);

  // Relative hours: "dua jam lagi" / "2 jam lagi"
  const relHoursMatch = lower.match(/\b(\d+|satu|dua|tiga|empat|lima)\s+jam\s+lagi\b/);
  if (relHoursMatch) {
    const wordNum: Record<string, number> = {
      satu: 1,
      dua: 2,
      tiga: 3,
      empat: 4,
      lima: 5,
    };
    const addHours = wordNum[relHoursMatch[1]] ?? Number.parseInt(relHoursMatch[1], 10);
    const durationMinutes = parseDurationMinutes(lower);
    const start = new Date(referenceNow.getTime() + addHours * 3_600_000);
    const end = new Date(start.getTime() + durationMinutes * 60_000);
    const jp = getJakartaParts(start);
    return {
      ok: true,
      startAtUtc: start.toISOString(),
      endAtUtc: end.toISOString(),
      durationMinutes,
      labelJakarta: formatJakartaRange(start, end),
      dateKeyJakarta: `${jp.year}-${pad2(jp.month)}-${pad2(jp.day)}`,
      timeExplicit: true,
    };
  }

  let targetDayOffset = 0;
  let explicitDayOfMonth: number | null = null;

  if (/\blusa\b/.test(lower)) {
    targetDayOffset = 2;
  } else if (/\bbesok\b/.test(lower)) {
    targetDayOffset = 1;
  } else if (/\bhari ini\b/.test(lower)) {
    targetDayOffset = 0;
  } else {
    // Weekday e.g. "senin depan" or "jumat sore"
    const wdMatch = lower.match(/\b(minggu|ahad|senin|selasa|rabu|kamis|jumat|sabtu)(\s+depan)?\b/);
    if (wdMatch) {
      const targetWd = WEEKDAY_MAP[wdMatch[1]];
      let delta = (targetWd - base.weekday + 7) % 7;
      if (delta === 0 || wdMatch[2]) {
        delta = delta === 0 ? 7 : delta + (wdMatch[2] ? 7 : 0);
        if (delta > 13) delta -= 7;
      }
      targetDayOffset = delta;
    } else {
      const dateMatch = lower.match(/\btanggal\s+(\d{1,2})\b/);
      if (dateMatch) {
        explicitDayOfMonth = Number.parseInt(dateMatch[1], 10);
        if (explicitDayOfMonth < 1 || explicitDayOfMonth > 31) {
          return { ok: false, reason: "Tanggal yang disebutkan tidak valid." };
        }
      }
    }
  }

  // Extract hour & minute
  let hour = 9;
  let minute = 0;
  let timeExplicit = false;

  const jamMatch = lower.match(/\b(?:jam|pukul)\s+(\d{1,2})(?:[:.](\d{2}))?\s*(pagi|siang|sore|malam)?\b/);
  if (jamMatch) {
    hour = Number.parseInt(jamMatch[1], 10);
    minute = jamMatch[2] ? Number.parseInt(jamMatch[2], 10) : 0;
    const period = jamMatch[3];
    if ((period === "siang" || period === "sore") && hour >= 1 && hour <= 11) {
      if (period === "sore" || hour <= 5) hour += 12;
    } else if (period === "malam" && hour >= 1 && hour <= 11) {
      hour += 12;
    }
    if (hour > 23 || minute > 59) {
      return { ok: false, reason: "Format jam tidak valid." };
    }
    timeExplicit = true;
  } else if (/\bpagi\b/.test(lower)) {
    hour = 9;
    timeExplicit = true;
  } else if (/\bsiang\b/.test(lower)) {
    hour = 13;
    timeExplicit = true;
  } else if (/\bsore\b/.test(lower)) {
    hour = 15;
    timeExplicit = true;
  } else if (/\bmalam\b/.test(lower)) {
    hour = 19;
    timeExplicit = true;
  }

  const baseDateUtc = new Date(Date.UTC(base.year, base.month - 1, base.day));
  if (explicitDayOfMonth !== null) {
    baseDateUtc.setUTCDate(explicitDayOfMonth);
    if (explicitDayOfMonth < base.day) {
      baseDateUtc.setUTCMonth(baseDateUtc.getUTCMonth() + 1);
    }
  } else {
    baseDateUtc.setUTCDate(baseDateUtc.getUTCDate() + targetDayOffset);
  }

  const y = baseDateUtc.getUTCFullYear();
  const m = baseDateUtc.getUTCMonth() + 1;
  const d = baseDateUtc.getUTCDate();
  const dateKeyJakarta = `${y}-${pad2(m)}-${pad2(d)}`;
  const start = new Date(`${dateKeyJakarta}T${pad2(hour)}:${pad2(minute)}:00+07:00`);
  let durationMinutes = parseDurationMinutes(lower);

  // Support explicit end time range like "10:00 - 10:30" or "10.00-10.30"
  const rangeMatch = lower.match(
    /\b\d{1,2}[:.]\d{2}\s*[-–—]\s*(\d{1,2})[:.](\d{2})\b/
  );
  if (rangeMatch) {
    const endHour = Number.parseInt(rangeMatch[1], 10);
    const endMin = Number.parseInt(rangeMatch[2], 10);
    if (endHour <= 23 && endMin <= 59) {
      const candidateEnd = new Date(
        `${dateKeyJakarta}T${pad2(endHour)}:${pad2(endMin)}:00+07:00`
      );
      const diffMins = Math.round((candidateEnd.getTime() - start.getTime()) / 60_000);
      if (diffMins >= 15 && diffMins <= 480) {
        durationMinutes = diffMins;
      }
    }
  }

  const end = new Date(start.getTime() + durationMinutes * 60_000);

  return {
    ok: true,
    startAtUtc: start.toISOString(),
    endAtUtc: end.toISOString(),
    durationMinutes,
    labelJakarta: formatJakartaRange(start, end),
    dateKeyJakarta,
    timeExplicit,
  };
}

function parseDurationMinutes(lower: string): number {
  const durHours = lower.match(/\bselama\s+(\d+|satu|dua|tiga)\s+jam\b/);
  if (durHours) {
    const map: Record<string, number> = { satu: 1, dua: 2, tiga: 3 };
    const h = map[durHours[1]] ?? Number.parseInt(durHours[1], 10);
    return Math.min(480, Math.max(15, h * 60));
  }
  const durMins = lower.match(/\bselama\s+(\d+)\s+menit\b/);
  if (durMins) {
    return Math.min(480, Math.max(15, Number.parseInt(durMins[1], 10)));
  }
  return 60;
}
