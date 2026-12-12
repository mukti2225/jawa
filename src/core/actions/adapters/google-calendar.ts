import { createHash } from "node:crypto";
import { and, eq } from "drizzle-orm";
import { db } from "@/db";
import { externalEvents } from "@/db/schema";
import {
  getGoogleCalendarCapabilityStatus,
  getValidGoogleAccessToken,
} from "@/core/integrations/google-oauth";
import {
  CALENDAR_READ_SCOPE,
  CALENDAR_WRITE_SCOPE,
  UNIVERSAL_ACTION_REGISTRY,
  computeActionParamsHash,
} from "@/core/actions/registry";
import type {
  ActionAdapter,
  ActionAdapterContext,
  ActionCapabilityStatus,
} from "@/core/actions/adapter";
import type {
  ActionExecutionResult,
  ActionPreviewPayload,
} from "@/core/actions/types";

const CALENDAR_API_BASE =
  "https://www.googleapis.com/calendar/v3/calendars/primary/events";

interface GoogleCalendarEventResource {
  id: string;
  etag?: string;
  status?: string;
  summary?: string;
  description?: string;
  location?: string;
  htmlLink?: string;
  start?: { dateTime?: string; date?: string; timeZone?: string };
  end?: { dateTime?: string; date?: string; timeZone?: string };
  reminders?: {
    useDefault?: boolean;
    overrides?: Array<{ method: string; minutes: number }>;
  };
}

function buildGoogleCalendarEventsUrl(calendarId?: unknown): string {
  const safeId =
    typeof calendarId === "string" && calendarId.trim()
      ? calendarId.trim()
      : "primary";
  return `https://www.googleapis.com/calendar/v3/calendars/${encodeURIComponent(
    safeId
  )}/events`;
}

function buildRemindersPayload(reminderMinutes: unknown) {
  if (reminderMinutes === undefined) return undefined;
  if (reminderMinutes === null || reminderMinutes === "none") {
    return { useDefault: false, overrides: [] };
  }
  const mins = Number(reminderMinutes);
  if (!Number.isFinite(mins) || mins < 0 || mins > 40320) {
    return undefined;
  }
  return {
    useDefault: false,
    overrides: [{ method: "popup", minutes: Math.round(mins) }],
  };
}

async function parseGoogleApiError(res: Response, fallback: string): Promise<string> {
  const raw = await res.text().catch(() => "");
  try {
    const parsed = JSON.parse(raw) as { error?: { message?: string } };
    if (parsed?.error?.message) {
      return `HTTP ${res.status}: ${parsed.error.message}`;
    }
  } catch {
    // ignore JSON parse failure
  }
  return raw ? `HTTP ${res.status}: ${raw.slice(0, 160)}` : `${fallback} (HTTP ${res.status})`;
}

/**
 * Generates a deterministic Google Calendar-compliant eventId ([a-v0-9]{5,1024})
 * from idempotencyKey so duplicate creations are prevented at the Google API layer.
 * Note: Google base32hex strictly allows a-v and 0-9 (letters w-z are rejected with HTTP 400).
 */
export function buildDeterministicCalendarEventId(idempotencyKey: string): string {
  const hex = createHash("sha256").update(idempotencyKey).digest("hex").slice(0, 30);
  return `ev${hex}`;
}

export class GoogleCalendarActionAdapter implements ActionAdapter {
  readonly provider = "google_calendar" as const;

  async detectCapability(ownerId: string): Promise<ActionCapabilityStatus> {
    const cap = await getGoogleCalendarCapabilityStatus(ownerId);
    const missingScopes: string[] = [];
    if (!cap.readGranted) missingScopes.push(CALENDAR_READ_SCOPE);
    if (!cap.writeScopeGranted) missingScopes.push(CALENDAR_WRITE_SCOPE);

    return {
      provider: this.provider,
      connected: cap.connected,
      readEnabled: cap.readGranted,
      writeEnabled: cap.writeCapabilityEnabled,
      missingScopes,
      accountLabel: cap.accountEmail,
    };
  }

  async validatePermissions(
    ownerId: string,
    actionId: string
  ): Promise<{ ok: true } | { ok: false; reason: string; missingScope?: string }> {
    const def = UNIVERSAL_ACTION_REGISTRY[actionId];
    if (!def || def.provider !== this.provider) {
      return { ok: false, reason: `Aksi kalender tidak dikenal: ${actionId}` };
    }
    const cap = await getGoogleCalendarCapabilityStatus(ownerId);
    if (!cap.connected) {
      return {
        ok: false,
        reason: "Google Calendar belum terhubung. Hubungkan terlebih dahulu di Pengaturan.",
      };
    }
    if (def.riskClassification === "read_only" && !cap.readGranted) {
      return {
        ok: false,
        reason: "Izin membaca Google Calendar belum aktif.",
        missingScope: CALENDAR_READ_SCOPE,
      };
    }
    if (def.riskClassification !== "read_only" && !cap.writeCapabilityEnabled) {
      return {
        ok: false,
        reason: cap.writeScopeGranted
          ? "Hak tulis Google Calendar sedang dinonaktifkan di Pengaturan."
          : "Izin mengelola agenda (calendar.events.owned) belum diaktifkan.",
        missingScope: cap.writeScopeGranted ? undefined : CALENDAR_WRITE_SCOPE,
      };
    }
    return { ok: true };
  }

  async prepareAction(
    ctx: ActionAdapterContext,
    actionId: string,
    params: Record<string, unknown>
  ): Promise<ActionPreviewPayload> {
    const def = UNIVERSAL_ACTION_REGISTRY[actionId];
    let conflicts: ActionPreviewPayload["conflicts"] = [];
    const warnings: string[] = [];

    if (
      (actionId === "calendar.create_event" || actionId === "calendar.update_event") &&
      typeof params.startAtUtc === "string" &&
      typeof params.endAtUtc === "string"
    ) {
      const conflictRes = await this.execute(ctx, "calendar.check_conflicts", {
        startAtUtc: params.startAtUtc,
        endAtUtc: params.endAtUtc,
        excludeEventId: typeof params.eventId === "string" ? params.eventId : undefined,
      });
      const found = (conflictRes.data?.conflicts as Array<{ title: string; windowLabelJakarta: string }>) ?? [];
      conflicts = found;
      if (found.length > 0) {
        warnings.push(`Terdapat ${found.length} agenda lain yang bertabrakan pada rentang waktu ini.`);
      }
    }

    const startStr = typeof params.startAtUtc === "string" ? params.startAtUtc : null;
    const endStr = typeof params.endAtUtc === "string" ? params.endAtUtc : null;
    let timeRangeLabelJakarta: string | null = null;
    if (startStr && endStr) {
      const s = new Date(startStr);
      const e = new Date(endStr);
      if (!Number.isNaN(s.getTime()) && !Number.isNaN(e.getTime())) {
        const dFmt = new Intl.DateTimeFormat("id-ID", {
          timeZone: "Asia/Jakarta",
          day: "numeric",
          month: "long",
          year: "numeric",
        }).format(s);
        const tFmt = new Intl.DateTimeFormat("id-ID", {
          timeZone: "Asia/Jakarta",
          hour: "2-digit",
          minute: "2-digit",
          hour12: false,
        });
        timeRangeLabelJakarta = `${dFmt}, ${tFmt.format(s)}–${tFmt.format(e)} WIB`;
      }
    }

    const title =
      typeof params.title === "string" && params.title.trim()
        ? params.title.trim()
        : def.displayName;

    return {
      actionId,
      provider: this.provider,
      title,
      summary: `${def.displayName}: ${title}`,
      targetResource: "Google Calendar (Kalender Utama)",
      timeRangeLabelJakarta,
      riskClassification: def.riskClassification,
      params,
      paramsHash: computeActionParamsHash(params),
      conflicts,
      warnings,
    };
  }

  async execute(
    ctx: ActionAdapterContext,
    actionId: string,
    params: Record<string, unknown>
  ): Promise<ActionExecutionResult> {
    const startedAt = Date.now();
    const { accessToken, accountEmail } = await getValidGoogleAccessToken(
      ctx.ownerId,
      "google_calendar"
    );

    if (actionId === "calendar.list_events") {
      const now = new Date();
      const timeMin =
        typeof params.timeMinIso === "string"
          ? params.timeMinIso
          : now.toISOString();
      const timeMax =
        typeof params.timeMaxIso === "string"
          ? params.timeMaxIso
          : new Date(now.getTime() + 7 * 86_400_000).toISOString();
      const qs = new URLSearchParams({
        timeMin,
        timeMax,
        singleEvents: "true",
        orderBy: "startTime",
        maxResults: String(typeof params.maxResults === "number" ? params.maxResults : 20),
      });
      const res = await fetch(`${CALENDAR_API_BASE}?${qs.toString()}`, {
        headers: { Authorization: `Bearer ${accessToken}` },
        cache: "no-store",
        signal: ctx.signal ?? AbortSignal.timeout(8000),
      });
      if (!res.ok) throw new Error(`Google Calendar HTTP ${res.status}`);
      const json = (await res.json()) as { items?: GoogleCalendarEventResource[] };
      const items = json.items ?? [];
      return {
        actionId,
        provider: this.provider,
        state: "succeeded",
        summary: `Berhasil membaca ${items.length} agenda dari Google Calendar.`,
        verified: true,
        data: { count: items.length, events: items },
        durationMs: Date.now() - startedAt,
      };
    }

    if (actionId === "calendar.get_event") {
      const eventId = String(params.eventId ?? "");
      const res = await fetch(`${CALENDAR_API_BASE}/${encodeURIComponent(eventId)}`, {
        headers: { Authorization: `Bearer ${accessToken}` },
        cache: "no-store",
        signal: ctx.signal ?? AbortSignal.timeout(8000),
      });
      if (!res.ok) throw new Error(`Google Calendar HTTP ${res.status}`);
      const ev = (await res.json()) as GoogleCalendarEventResource;
      return {
        actionId,
        provider: this.provider,
        state: "succeeded",
        summary: `Detail agenda "${ev.summary ?? eventId}" berhasil diambil.`,
        verified: true,
        resourceId: ev.id,
        resourceUrl: ev.htmlLink ?? null,
        etag: ev.etag ?? null,
        data: { event: ev },
        durationMs: Date.now() - startedAt,
      };
    }

    if (actionId === "calendar.check_conflicts") {
      const startAtUtc = String(params.startAtUtc);
      const endAtUtc = String(params.endAtUtc);
      const excludeId = typeof params.excludeEventId === "string" ? params.excludeEventId : null;
      const listRes = await this.execute(ctx, "calendar.list_events", {
        timeMinIso: startAtUtc,
        timeMaxIso: endAtUtc,
        maxResults: 15,
      });
      const events = (listRes.data?.events as GoogleCalendarEventResource[]) ?? [];
      const tFmt = new Intl.DateTimeFormat("id-ID", {
        timeZone: "Asia/Jakarta",
        hour: "2-digit",
        minute: "2-digit",
        hour12: false,
      });
      const conflicts = events
        .filter((ev) => ev.id !== excludeId && ev.status !== "cancelled")
        .map((ev) => {
          const s = new Date(ev.start?.dateTime ?? ev.start?.date ?? startAtUtc);
          const e = new Date(ev.end?.dateTime ?? ev.end?.date ?? endAtUtc);
          return {
            eventId: ev.id,
            title: ev.summary ?? "Agenda tanpa judul",
            windowLabelJakarta: `${tFmt.format(s)}–${tFmt.format(e)} WIB`,
          };
        });

      return {
        actionId,
        provider: this.provider,
        state: "succeeded",
        summary:
          conflicts.length > 0
            ? `Ditemukan ${conflicts.length} konflik jadwal.`
            : "Tidak ditemukan konflik jadwal pada rentang waktu ini.",
        verified: true,
        data: { hasConflict: conflicts.length > 0, conflicts },
        durationMs: Date.now() - startedAt,
      };
    }

    if (actionId === "calendar.create_event") {
      const eventId = buildDeterministicCalendarEventId(ctx.idempotencyKey);
      const eventsUrl = buildGoogleCalendarEventsUrl(params.calendarId);
      const isAllDay = Boolean(params.allDay);

      let startPayload: Record<string, string>;
      let endPayload: Record<string, string>;
      let occurredAt: Date;

      if (isAllDay) {
        const startDate = String(params.startDate ?? "");
        const endDate = String(params.endDate ?? "");
        if (!/^\d{4}-\d{2}-\d{2}$/.test(startDate) || !/^\d{4}-\d{2}-\d{2}$/.test(endDate)) {
          throw new Error("Tanggal agenda sepanjang hari harus berformat YYYY-MM-DD.");
        }
        if (endDate <= startDate) {
          throw new Error("Tanggal selesai agenda sepanjang hari harus setelah tanggal mulai.");
        }
        startPayload = { date: startDate };
        endPayload = { date: endDate };
        occurredAt = new Date(`${startDate}T00:00:00+07:00`);
      } else {
        const startStr = String(params.startAtUtc ?? "");
        const endStr = String(params.endAtUtc ?? "");
        const startDt = new Date(startStr);
        const endDt = new Date(endStr);
        if (Number.isNaN(startDt.getTime()) || Number.isNaN(endDt.getTime())) {
          throw new Error("Format waktu mulai atau selesai tidak valid (RFC3339).");
        }
        if (endDt.getTime() <= startDt.getTime()) {
          throw new Error("Waktu selesai harus lebih besar dari waktu mulai.");
        }
        startPayload = { dateTime: startDt.toISOString(), timeZone: "Asia/Jakarta" };
        endPayload = { dateTime: endDt.toISOString(), timeZone: "Asia/Jakarta" };
        occurredAt = startDt;
      }

      const reminders = buildRemindersPayload(params.reminderMinutes);
      const body: Record<string, unknown> = {
        id: eventId,
        summary: String(params.title).trim(),
        description:
          typeof params.description === "string" && params.description.trim()
            ? params.description.trim()
            : undefined,
        location:
          typeof params.location === "string" && params.location.trim()
            ? params.location.trim()
            : undefined,
        start: startPayload,
        end: endPayload,
        guestsCanInviteOthers: false,
      };
      if (reminders) {
        body.reminders = reminders;
      }

      const res = await fetch(eventsUrl, {
        method: "POST",
        headers: {
          Authorization: `Bearer ${accessToken}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify(body),
        signal: ctx.signal ?? AbortSignal.timeout(10000),
      });

      if (!res.ok && res.status !== 409) {
        const errMsg = await parseGoogleApiError(res, "Gagal membuat agenda Google Calendar");
        throw new Error(errMsg);
      }

      const ev =
        res.status === 409
          ? ((await (
              await fetch(`${eventsUrl}/${encodeURIComponent(eventId)}`, {
                headers: { Authorization: `Bearer ${accessToken}` },
                signal: AbortSignal.timeout(6000),
              })
            ).json()) as GoogleCalendarEventResource)
          : ((await res.json()) as GoogleCalendarEventResource);

      await db
        .insert(externalEvents)
        .values({
          ownerId: ctx.ownerId,
          provider: "google_calendar",
          externalId: `cal:${ev.id}`,
          eventType: "calendar_event",
          repoFullName:
            typeof params.calendarId === "string" && params.calendarId.trim()
              ? params.calendarId.trim()
              : accountEmail || "primary",
          title: (ev.summary || String(params.title)).slice(0, 160),
          summary: ev.location
            ? `Location: ${ev.location.slice(0, 120)}`
            : isAllDay
              ? "Agenda sepanjang hari"
              : "Agenda JAWIR",
          url: ev.htmlLink ?? null,
          payload: {
            start: ev.start?.dateTime ?? ev.start?.date ?? occurredAt.toISOString(),
            end: ev.end?.dateTime ?? ev.end?.date ?? occurredAt.toISOString(),
            allDay: isAllDay,
          },
          occurredAt,
        })
        .onConflictDoUpdate({
          target: [
            externalEvents.ownerId,
            externalEvents.provider,
            externalEvents.externalId,
          ],
          set: {
            title: (ev.summary || String(params.title)).slice(0, 160),
            summary: ev.location
              ? `Location: ${ev.location.slice(0, 120)}`
              : isAllDay
                ? "Agenda sepanjang hari"
                : "Agenda JAWIR",
            url: ev.htmlLink ?? null,
            occurredAt,
          },
        });

      return {
        actionId,
        provider: this.provider,
        state: "verifying",
        summary: `Agenda "${ev.summary ?? params.title}" dibuat; memverifikasi...`,
        verified: false,
        resourceId: ev.id,
        resourceUrl: ev.htmlLink ?? null,
        etag: ev.etag ?? null,
        data: { event: ev, calendarId: params.calendarId ?? "primary" },
        durationMs: Date.now() - startedAt,
      };
    }

    if (actionId === "calendar.update_event") {
      const eventId = String(params.eventId);
      const eventsUrl = buildGoogleCalendarEventsUrl(params.calendarId);
      const patchBody: Record<string, unknown> = {};
      if (typeof params.title === "string") patchBody.summary = params.title.trim();
      if (typeof params.description === "string") patchBody.description = params.description;
      if (typeof params.location === "string") patchBody.location = params.location;

      if (params.allDay === true && typeof params.startDate === "string" && typeof params.endDate === "string") {
        if (params.endDate <= params.startDate) {
          throw new Error("Tanggal selesai harus setelah tanggal mulai.");
        }
        patchBody.start = { date: params.startDate, dateTime: null };
        patchBody.end = { date: params.endDate, dateTime: null };
      } else {
        if (typeof params.startAtUtc === "string" && typeof params.endAtUtc === "string") {
          const s = new Date(params.startAtUtc);
          const e = new Date(params.endAtUtc);
          if (Number.isNaN(s.getTime()) || Number.isNaN(e.getTime()) || e.getTime() <= s.getTime()) {
            throw new Error("Waktu selesai harus lebih besar dari waktu mulai.");
          }
          patchBody.start = { dateTime: s.toISOString(), timeZone: "Asia/Jakarta", date: null };
          patchBody.end = { dateTime: e.toISOString(), timeZone: "Asia/Jakarta", date: null };
        }
      }

      const reminders = buildRemindersPayload(params.reminderMinutes);
      if (reminders) {
        patchBody.reminders = reminders;
      }

      const headers: Record<string, string> = {
        Authorization: `Bearer ${accessToken}`,
        "Content-Type": "application/json",
      };
      if (typeof params.etag === "string" && params.etag) {
        headers["If-Match"] = params.etag;
      }

      const res = await fetch(`${eventsUrl}/${encodeURIComponent(eventId)}`, {
        method: "PATCH",
        headers,
        body: JSON.stringify(patchBody),
        signal: ctx.signal ?? AbortSignal.timeout(10000),
      });

      if (!res.ok) {
        const errMsg = await parseGoogleApiError(res, "Gagal memperbarui agenda Google Calendar");
        throw new Error(errMsg);
      }
      const ev = (await res.json()) as GoogleCalendarEventResource;
      const startRaw = ev.start?.dateTime ?? ev.start?.date;
      await db
        .update(externalEvents)
        .set({
          title: (ev.summary ?? eventId).slice(0, 160),
          summary: ev.location ? `Location: ${ev.location.slice(0, 120)}` : "Agenda JAWIR",
          url: ev.htmlLink ?? null,
          ...(startRaw ? { occurredAt: new Date(startRaw) } : {}),
        })
        .where(
          and(
            eq(externalEvents.ownerId, ctx.ownerId),
            eq(externalEvents.provider, "google_calendar"),
            eq(externalEvents.externalId, `cal:${ev.id}`)
          )
        );

      return {
        actionId,
        provider: this.provider,
        state: "verifying",
        summary: `Agenda "${ev.summary ?? eventId}" diperbarui; memverifikasi...`,
        verified: false,
        resourceId: ev.id,
        resourceUrl: ev.htmlLink ?? null,
        etag: ev.etag ?? null,
        data: { event: ev, calendarId: params.calendarId ?? "primary" },
        durationMs: Date.now() - startedAt,
      };
    }

    if (actionId === "calendar.delete_event") {
      const eventId = String(params.eventId);
      const eventsUrl = buildGoogleCalendarEventsUrl(params.calendarId);
      const headers: Record<string, string> = {
        Authorization: `Bearer ${accessToken}`,
      };
      if (typeof params.etag === "string" && params.etag) {
        headers["If-Match"] = params.etag;
      }

      const res = await fetch(`${eventsUrl}/${encodeURIComponent(eventId)}`, {
        method: "DELETE",
        headers,
        signal: ctx.signal ?? AbortSignal.timeout(10000),
      });

      if (!res.ok && res.status !== 404 && res.status !== 410) {
        const errMsg = await parseGoogleApiError(res, "Gagal menghapus agenda Google Calendar");
        throw new Error(errMsg);
      }

      await db
        .delete(externalEvents)
        .where(
          and(
            eq(externalEvents.ownerId, ctx.ownerId),
            eq(externalEvents.provider, "google_calendar"),
            eq(externalEvents.externalId, `cal:${eventId}`)
          )
        );

      return {
        actionId,
        provider: this.provider,
        state: "verifying",
        summary: "Agenda dihapus; memverifikasi...",
        verified: false,
        resourceId: eventId,
        durationMs: Date.now() - startedAt,
      };
    }

    throw new Error(`Action kalender tidak didukung: ${actionId}`);
  }

  async verify(
    ctx: ActionAdapterContext,
    actionId: string,
    result: ActionExecutionResult
  ): Promise<ActionExecutionResult> {
    if (!result.resourceId) {
      return { ...result, state: "failed", verified: false };
    }
    const { accessToken } = await getValidGoogleAccessToken(
      ctx.ownerId,
      "google_calendar"
    );
    const eventsUrl = buildGoogleCalendarEventsUrl(
      (result.data as { calendarId?: string } | undefined)?.calendarId
    );
    const res = await fetch(
      `${eventsUrl}/${encodeURIComponent(result.resourceId)}`,
      {
        headers: { Authorization: `Bearer ${accessToken}` },
        cache: "no-store",
        signal: AbortSignal.timeout(6000),
      }
    );

    if (actionId === "calendar.delete_event") {
      if (res.status === 404 || res.status === 410) {
        return {
          ...result,
          state: "succeeded",
          verified: true,
          summary: "Agenda berhasil dihapus dan terverifikasi pada Google Calendar.",
        };
      }
      const ev = (await res.json().catch(() => null)) as GoogleCalendarEventResource | null;
      if (ev?.status === "cancelled") {
        return {
          ...result,
          state: "succeeded",
          verified: true,
          summary: "Agenda berhasil dihapus dan terverifikasi pada Google Calendar.",
        };
      }
      return {
        ...result,
        state: "outcome_unknown",
        verified: false,
        summary: "Penghapusan agenda belum dapat dipastikan saat verifikasi ulang.",
      };
    }

    if (!res.ok) {
      return {
        ...result,
        state: "outcome_unknown",
        verified: false,
        summary: `Verifikasi Google Calendar gagal (HTTP ${res.status}).`,
      };
    }

    const verifiedEv = (await res.json()) as GoogleCalendarEventResource;
    return {
      ...result,
      state: "succeeded",
      verified: true,
      resourceId: verifiedEv.id,
      resourceUrl: verifiedEv.htmlLink ?? result.resourceUrl,
      etag: verifiedEv.etag ?? result.etag,
      summary:
        actionId === "calendar.create_event"
          ? `Agenda "${verifiedEv.summary ?? "Agenda"}" berhasil dibuat dan terverifikasi di Google Calendar.`
          : `Agenda "${verifiedEv.summary ?? "Agenda"}" berhasil diperbarui dan terverifikasi di Google Calendar.`,
    };
  }

  async reconcile(
    ctx: ActionAdapterContext,
    actionId: string,
    params: Record<string, unknown>
  ): Promise<ActionExecutionResult> {
    const startedAt = Date.now();
    const targetId =
      actionId === "calendar.create_event"
        ? buildDeterministicCalendarEventId(ctx.idempotencyKey)
        : String(params.eventId ?? "");
    if (!targetId) {
      return {
        actionId,
        provider: this.provider,
        state: "outcome_unknown",
        summary: "ID agenda tidak tersedia untuk rekonsiliasi.",
        verified: false,
        reconciled: true,
        durationMs: Date.now() - startedAt,
      };
    }

    try {
      const check = await this.verify(ctx, actionId, {
        actionId,
        provider: this.provider,
        state: "verifying",
        summary: "",
        verified: false,
        resourceId: targetId,
        durationMs: 0,
      });
      return { ...check, reconciled: true };
    } catch {
      return {
        actionId,
        provider: this.provider,
        state: "outcome_unknown",
        summary: "Hasil eksekusi Google Calendar belum dapat dipastikan karena koneksi terputus.",
        verified: false,
        reconciled: true,
        durationMs: Date.now() - startedAt,
      };
    }
  }

  normalizeError(err: unknown): {
    category: string;
    message: string;
    state: "failed" | "outcome_unknown";
  } {
    const msg = err instanceof Error ? err.message : String(err);
    const lower = msg.toLowerCase();
    if (lower.includes("timeout") || lower.includes("abort")) {
      return {
        category: "timeout",
        message: "Permintaan ke Google Calendar melebihi batas waktu; status perlu direkonsiliasi.",
        state: "outcome_unknown",
      };
    }
    if (lower.includes("400") || lower.includes("bad request")) {
      return {
        category: "bad_request",
        message: "Parameter agenda ditolak oleh Google Calendar (HTTP 400). Periksa format waktu dan judul.",
        state: "failed",
      };
    }
    if (lower.includes("401") || lower.includes("expired") || lower.includes("revoked")) {
      return {
        category: "auth_expired",
        message: "Token Google Calendar kedaluwarsa atau dicabut (HTTP 401). Silakan hubungkan ulang di Pengaturan.",
        state: "failed",
      };
    }
    if (lower.includes("403") || lower.includes("scope") || lower.includes("insufficient")) {
      return {
        category: "missing_scope",
        message: "Izin tulis Google Calendar belum diberikan atau ditolak (HTTP 403).",
        state: "failed",
      };
    }
    if (lower.includes("404") || lower.includes("not found")) {
      return {
        category: "not_found",
        message: "Agenda target tidak ditemukan di Google Calendar (HTTP 404).",
        state: "failed",
      };
    }
    if (lower.includes("409") || lower.includes("412") || lower.includes("conflict")) {
      return {
        category: "concurrency_conflict",
        message: "Agenda telah berubah di Google Calendar sebelum diperbarui (HTTP 409/412).",
        state: "failed",
      };
    }
    if (lower.includes("429") || lower.includes("rate limit") || lower.includes("quota")) {
      return {
        category: "rate_limited",
        message: "Batas permintaan Google Calendar API sementara tercapai (HTTP 429). Coba beberapa saat lagi.",
        state: "failed",
      };
    }
    return {
      category: "provider_error",
      message: msg.slice(0, 200),
      state: "failed",
    };
  }
}
