import { and, desc, eq } from "drizzle-orm";
import { db } from "@/db";
import { activityLogs, externalEvents, integrations } from "@/db/schema";
import { getValidGoogleAccessToken } from "@/core/integrations/google-oauth";

export async function syncGoogleCalendar(ownerId: string): Promise<{
  syncedEvents: number;
  insertedEvents: number;
}> {
  try {
    const { accessToken, accountEmail } = await getValidGoogleAccessToken(
      ownerId,
      "google_calendar"
    );

    const now = new Date();
    const startWindow = new Date(now.getTime() - 24 * 60 * 60 * 1000);
    const thirtyDaysLater = new Date(now.getTime() + 30 * 24 * 60 * 60 * 1000);

    const params = new URLSearchParams({
      timeMin: startWindow.toISOString(),
      timeMax: thirtyDaysLater.toISOString(),
      singleEvents: "true",
      orderBy: "startTime",
      maxResults: "50",
    });

    const res = await fetch(
      `https://www.googleapis.com/calendar/v3/calendars/primary/events?${params.toString()}`,
      {
        headers: { Authorization: `Bearer ${accessToken}` },
        cache: "no-store",
        signal: AbortSignal.timeout(5000),
      }
    );

    if (!res.ok) {
      throw new Error(`Google Calendar API error (HTTP ${res.status}).`);
    }

    const json = (await res.json()) as {
      items?: {
        id: string;
        summary?: string;
        htmlLink?: string;
        location?: string;
        start?: { dateTime?: string; date?: string };
      }[];
    };

    const items = json.items ?? [];
    const candidates = items
      .filter((item) => Boolean(item.id))
      .map((item) => {
        const startRaw =
          item.start?.dateTime ?? item.start?.date ?? now.toISOString();
        return {
          ownerId,
          provider: "google_calendar",
          externalId: `cal:${item.id}`,
          eventType: "calendar_event",
          repoFullName: accountEmail || "primary",
          title: (item.summary || "Untitled event").slice(0, 160),
          summary: item.location
            ? `Location: ${item.location.slice(0, 120)}`
            : "Upcoming calendar event",
          url: item.htmlLink ?? null,
          payload: { start: startRaw },
          occurredAt: new Date(startRaw),
        };
      });

    let insertedEvents = 0;
    if (candidates.length > 0) {
      const inserted = await db
        .insert(externalEvents)
        .values(candidates)
        .onConflictDoNothing({
          target: [
            externalEvents.ownerId,
            externalEvents.provider,
            externalEvents.externalId,
          ],
        })
        .returning({ id: externalEvents.id });
      insertedEvents = inserted.length;
    }

    await db
      .update(integrations)
      .set({
        status: "connected",
        lastSyncAt: new Date(),
        lastError: null,
        updatedAt: new Date(),
      })
      .where(
        and(
          eq(integrations.ownerId, ownerId),
          eq(integrations.provider, "google_calendar")
        )
      );

    await db.insert(activityLogs).values({
      ownerId,
      title: "Synced Google Calendar",
      detail: `${insertedEvents} new event${insertedEvents === 1 ? "" : "s"} recorded (${candidates.length} checked).`,
      category: "update",
      engine: "Calendar Sync",
      status: "ok",
      aiCallsUsed: 0,
    });

    return { syncedEvents: candidates.length, insertedEvents };
  } catch (error) {
    const message =
      error instanceof Error ? error.message : "Google Calendar sync failed.";
    await db
      .update(integrations)
      .set({
        status: "error",
        lastError: message.slice(0, 240),
        updatedAt: new Date(),
      })
      .where(
        and(
          eq(integrations.ownerId, ownerId),
          eq(integrations.provider, "google_calendar")
        )
      );
    throw error;
  }
}

export interface LiveCalendarEventItem {
  id: string;
  etag: string | null;
  title: string;
  description: string | null;
  location: string | null;
  htmlLink: string | null;
  startRaw: string;
  endRaw: string;
  allDay: boolean;
  reminderMinutes: number | null;
  calendarId: string;
  canManage: boolean;
}

export interface WritableCalendarOption {
  id: string;
  summary: string;
  primary: boolean;
}

export async function listGoogleCalendarEventsForRange(
  ownerId: string,
  timeMinIso: string,
  timeMaxIso: string,
  calendarId = "primary"
): Promise<{
  ok: true;
  accountEmail: string | null;
  events: LiveCalendarEventItem[];
} | {
  ok: false;
  error: string;
}> {
  try {
    const { accessToken, accountEmail } = await getValidGoogleAccessToken(
      ownerId,
      "google_calendar"
    );

    const params = new URLSearchParams({
      timeMin: timeMinIso,
      timeMax: timeMaxIso,
      singleEvents: "true",
      orderBy: "startTime",
      maxResults: "100",
    });

    const res = await fetch(
      `https://www.googleapis.com/calendar/v3/calendars/${encodeURIComponent(
        calendarId
      )}/events?${params.toString()}`,
      {
        headers: { Authorization: `Bearer ${accessToken}` },
        cache: "no-store",
        signal: AbortSignal.timeout(6000),
      }
    );

    if (!res.ok) {
      const errText = await res.text().catch(() => "");
      return {
        ok: false,
        error: `Google Calendar API HTTP ${res.status}${errText ? `: ${errText.slice(0, 120)}` : ""}`,
      };
    }

    const json = (await res.json()) as {
      items?: Array<{
        id: string;
        etag?: string;
        status?: string;
        summary?: string;
        description?: string;
        location?: string;
        htmlLink?: string;
        organizer?: { self?: boolean };
        creator?: { self?: boolean };
        start?: { dateTime?: string; date?: string };
        end?: { dateTime?: string; date?: string };
        reminders?: {
          useDefault?: boolean;
          overrides?: Array<{ method?: string; minutes?: number }>;
        };
      }>;
    };

    const events: LiveCalendarEventItem[] = (json.items ?? [])
      .filter((ev) => Boolean(ev.id) && ev.status !== "cancelled")
      .map((ev) => {
        const allDay = Boolean(ev.start?.date && !ev.start?.dateTime);
        const startRaw = ev.start?.dateTime ?? ev.start?.date ?? timeMinIso;
        const endRaw = ev.end?.dateTime ?? ev.end?.date ?? startRaw;
        const firstOverride = ev.reminders?.overrides?.[0];
        const reminderMinutes =
          typeof firstOverride?.minutes === "number"
            ? firstOverride.minutes
            : ev.reminders?.useDefault
              ? 30
              : null;

        return {
          id: ev.id,
          etag: ev.etag ?? null,
          title: ev.summary?.trim() || "Agenda tanpa judul",
          description: ev.description ?? null,
          location: ev.location ?? null,
          htmlLink: ev.htmlLink ?? null,
          startRaw,
          endRaw,
          allDay,
          reminderMinutes,
          calendarId,
          canManage: Boolean(
            ev.creator?.self ||
              ev.organizer?.self ||
              ev.id.startsWith("ev") ||
              ev.id.startsWith("jawir")
          ),
        };
      });

    return { ok: true, accountEmail, events };
  } catch (err) {
    return {
      ok: false,
      error:
        err instanceof Error
          ? err.message
          : "Gagal mengambil agenda dari Google Calendar.",
    };
  }
}

export async function listWritableGoogleCalendars(
  ownerId: string
): Promise<WritableCalendarOption[]> {
  try {
    const { accessToken } = await getValidGoogleAccessToken(
      ownerId,
      "google_calendar"
    );
    const res = await fetch(
      "https://www.googleapis.com/calendar/v3/users/me/calendarList?minAccessRole=writer",
      {
        headers: { Authorization: `Bearer ${accessToken}` },
        cache: "no-store",
        signal: AbortSignal.timeout(5000),
      }
    );
    if (!res.ok) {
      return [{ id: "primary", summary: "Kalender Utama", primary: true }];
    }
    const json = (await res.json()) as {
      items?: Array<{ id?: string; summary?: string; primary?: boolean }>;
    };
    const list = (json.items ?? [])
      .filter((c) => Boolean(c.id))
      .map((c) => ({
        id: c.primary ? "primary" : c.id!,
        summary: c.summary?.trim() || (c.primary ? "Kalender Utama" : c.id!),
        primary: Boolean(c.primary),
      }));
    return list.length > 0
      ? list
      : [{ id: "primary", summary: "Kalender Utama", primary: true }];
  } catch {
    return [{ id: "primary", summary: "Kalender Utama", primary: true }];
  }
}

export async function getRecentCalendarEvents(ownerId: string, limitCount = 10) {
  return db
    .select()
    .from(externalEvents)
    .where(
      and(
        eq(externalEvents.ownerId, ownerId),
        eq(externalEvents.provider, "google_calendar")
      )
    )
    .orderBy(desc(externalEvents.occurredAt))
    .limit(limitCount);
}
