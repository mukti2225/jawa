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
    const twoWeeksLater = new Date(now.getTime() + 14 * 24 * 60 * 60 * 1000);

    const params = new URLSearchParams({
      timeMin: now.toISOString(),
      timeMax: twoWeeksLater.toISOString(),
      singleEvents: "true",
      orderBy: "startTime",
      maxResults: "25",
    });

    const res = await fetch(
      `https://www.googleapis.com/calendar/v3/calendars/primary/events?${params.toString()}`,
      {
        headers: { Authorization: `Bearer ${accessToken}` },
        cache: "no-store",
        signal: AbortSignal.timeout(10000),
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
