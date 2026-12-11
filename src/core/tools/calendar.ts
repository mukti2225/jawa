export interface CalendarEventItem {
  title: string;
  startAt: Date;
  endAt?: Date | null;
}

export interface CalendarConflict {
  firstTitle: string;
  secondTitle: string;
  overlapMinutes: number;
  windowLabelJakarta: string;
}

export interface FreeCalendarWindow {
  startIsoUtc: string;
  endIsoUtc: string;
  durationMinutes: number;
  labelJakarta: string;
}

function formatJakartaTime(date: Date): string {
  return new Intl.DateTimeFormat("id-ID", {
    timeZone: "Asia/Jakarta",
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
  }).format(date);
}

function getJakartaDateKey(date: Date): string {
  return new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Jakarta",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(date);
}

/**
 * Deterministic Calendar Intelligence:
 * - Detects overlapping events (conflicts)
 * - Computes total scheduled duration
 * - Finds free focus windows in Asia/Jakarta working hours (08:00-18:00 WIB)
 * - Never writes to external Google Calendar
 */
export function analyzeCalendarSchedule(input: {
  events: CalendarEventItem[];
  targetDateJakarta?: string;
  defaultDurationMinutes?: number;
}): {
  targetDateJakarta: string;
  totalEvents: number;
  totalScheduledMinutes: number;
  conflicts: CalendarConflict[];
  freeWindows: FreeCalendarWindow[];
} {
  const targetDateJakarta =
    input.targetDateJakarta?.trim() || getJakartaDateKey(new Date());
  const defaultDurMs = (input.defaultDurationMinutes ?? 60) * 60_000;

  const dayStart = new Date(`${targetDateJakarta}T08:00:00+07:00`);
  const dayEnd = new Date(`${targetDateJakarta}T18:00:00+07:00`);

  const dayEvents = input.events
    .map((ev) => {
      const start = ev.startAt;
      const end =
        ev.endAt && ev.endAt.getTime() > start.getTime()
          ? ev.endAt
          : new Date(start.getTime() + defaultDurMs);
      return { title: ev.title, start, end };
    })
    .filter(
      (ev) =>
        ev.end.getTime() > dayStart.getTime() &&
        ev.start.getTime() < dayEnd.getTime()
    )
    .sort((a, b) => a.start.getTime() - b.start.getTime());

  const conflicts: CalendarConflict[] = [];
  let totalScheduledMinutes = 0;

  for (let i = 0; i < dayEvents.length; i++) {
    const curr = dayEvents[i];
    totalScheduledMinutes += Math.round(
      (curr.end.getTime() - curr.start.getTime()) / 60_000
    );
    for (let j = i + 1; j < dayEvents.length; j++) {
      const next = dayEvents[j];
      if (next.start.getTime() < curr.end.getTime()) {
        const overlapEnd = Math.min(curr.end.getTime(), next.end.getTime());
        const overlapMinutes = Math.round(
          (overlapEnd - next.start.getTime()) / 60_000
        );
        if (overlapMinutes > 0) {
          conflicts.push({
            firstTitle: curr.title,
            secondTitle: next.title,
            overlapMinutes,
            windowLabelJakarta: `${formatJakartaTime(next.start)}–${formatJakartaTime(new Date(overlapEnd))} WIB`,
          });
        }
      } else {
        break;
      }
    }
  }

  const freeWindows: FreeCalendarWindow[] = [];
  let cursor = dayStart.getTime();
  for (const ev of dayEvents) {
    const evStart = Math.max(ev.start.getTime(), dayStart.getTime());
    const evEnd = Math.min(ev.end.getTime(), dayEnd.getTime());
    if (evStart > cursor) {
      const mins = Math.round((evStart - cursor) / 60_000);
      if (mins >= 30) {
        const s = new Date(cursor);
        const e = new Date(evStart);
        freeWindows.push({
          startIsoUtc: s.toISOString(),
          endIsoUtc: e.toISOString(),
          durationMinutes: mins,
          labelJakarta: `${formatJakartaTime(s)}–${formatJakartaTime(e)} WIB`,
        });
      }
    }
    if (evEnd > cursor) {
      cursor = evEnd;
    }
  }

  if (cursor < dayEnd.getTime()) {
    const mins = Math.round((dayEnd.getTime() - cursor) / 60_000);
    if (mins >= 30) {
      const s = new Date(cursor);
      freeWindows.push({
        startIsoUtc: s.toISOString(),
        endIsoUtc: dayEnd.toISOString(),
        durationMinutes: mins,
        labelJakarta: `${formatJakartaTime(s)}–${formatJakartaTime(dayEnd)} WIB`,
      });
    }
  }

  return {
    targetDateJakarta,
    totalEvents: dayEvents.length,
    totalScheduledMinutes,
    conflicts,
    freeWindows,
  };
}
