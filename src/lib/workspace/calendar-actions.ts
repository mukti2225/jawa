"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { GoogleCalendarActionAdapter } from "@/core/actions/adapters/google-calendar";
import { syncGoogleCalendar } from "@/core/integrations/google-calendar";
import { shiftJakartaDateKey } from "@/core/tasks/daily-tasks-pure";
import { requireOwnerForAction } from "@/lib/auth/owner";
import type { ActionResult } from "@/lib/workspace/validation";

const CreateAgendaSchema = z.object({
  title: z.string().trim().min(1, "Nama agenda wajib diisi.").max(200),
  date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Tanggal tidak valid."),
  startTime: z.string().regex(/^\d{2}:\d{2}$/).optional(),
  endTime: z.string().regex(/^\d{2}:\d{2}$/).optional(),
  allDay: z.boolean().default(false),
  location: z.string().max(300).optional(),
  description: z.string().max(2000).optional(),
  reminderMinutes: z.number().int().min(0).max(40320).nullable(),
  calendarId: z.string().trim().min(1).max(200).default("primary"),
  clientRequestId: z.string().min(4).max(120).optional(),
});

const UpdateAgendaSchema = z.object({
  eventId: z.string().trim().min(1, "ID agenda tidak valid."),
  etag: z.string().optional().nullable(),
  calendarId: z.string().trim().min(1).max(200).default("primary"),
  title: z.string().trim().min(1, "Nama agenda wajib diisi.").max(200),
  date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Tanggal tidak valid."),
  startTime: z.string().regex(/^\d{2}:\d{2}$/).optional(),
  endTime: z.string().regex(/^\d{2}:\d{2}$/).optional(),
  allDay: z.boolean().default(false),
  location: z.string().max(300).optional(),
  description: z.string().max(2000).optional(),
  reminderMinutes: z.number().int().min(0).max(40320).nullable(),
});

function revalidateCalendarViews() {
  revalidatePath("/");
  revalidatePath("/agenda");
  revalidatePath("/activity");
}

function buildTimedRangeUtc(
  date: string,
  startTime?: string,
  endTime?: string
): { startAtUtc: string; endAtUtc: string } {
  const sTime = startTime || "09:00";
  const eTime = endTime || "10:00";
  const startDt = new Date(`${date}T${sTime}:00+07:00`);
  const endDt = new Date(`${date}T${eTime}:00+07:00`);
  if (Number.isNaN(startDt.getTime()) || Number.isNaN(endDt.getTime())) {
    throw new Error("Format tanggal atau waktu tidak valid.");
  }
  if (endDt.getTime() <= startDt.getTime()) {
    throw new Error("Waktu selesai harus lebih besar dari waktu mulai.");
  }
  return {
    startAtUtc: startDt.toISOString(),
    endAtUtc: endDt.toISOString(),
  };
}

export async function createManualAgendaAction(
  input: z.infer<typeof CreateAgendaSchema>
): Promise<ActionResult<{ eventId: string; htmlLink: string | null }>> {
  try {
    const owner = await requireOwnerForAction();
    const parsed = CreateAgendaSchema.safeParse(input);
    if (!parsed.success) {
      return {
        ok: false,
        error: parsed.error.issues[0]?.message ?? "Data agenda tidak valid.",
      };
    }

    const adapter = new GoogleCalendarActionAdapter();
    const perm = await adapter.validatePermissions(
      owner.userId,
      "calendar.create_event"
    );
    if (!perm.ok) {
      return { ok: false, error: perm.reason };
    }

    const data = parsed.data;
    const params: Record<string, unknown> = {
      title: data.title,
      description: data.description ?? "",
      location: data.location ?? "",
      allDay: data.allDay,
      reminderMinutes: data.reminderMinutes,
      calendarId: data.calendarId || "primary",
    };

    if (data.allDay) {
      params.startDate = data.date;
      params.endDate = shiftJakartaDateKey(data.date, 1);
    } else {
      const range = buildTimedRangeUtc(data.date, data.startTime, data.endTime);
      params.startAtUtc = range.startAtUtc;
      params.endAtUtc = range.endAtUtc;
    }

    const idempotencyKey =
      data.clientRequestId ||
      `manual:${owner.userId}:${data.title}:${data.date}:${data.startTime ?? "allday"}`;

    const ctx = {
      ownerId: owner.userId,
      timezone: owner.profile.timezone || "Asia/Jakarta",
      idempotencyKey,
    };

    const execRes = await adapter.execute(ctx, "calendar.create_event", params);
    const verified = await adapter.verify(ctx, "calendar.create_event", execRes);

    if (verified.state !== "succeeded" || !verified.resourceId) {
      return {
        ok: false,
        error: verified.summary || "Agenda gagal diverifikasi di Google Calendar.",
      };
    }

    revalidateCalendarViews();
    return {
      ok: true,
      data: {
        eventId: verified.resourceId,
        htmlLink: verified.resourceUrl ?? null,
      },
    };
  } catch (err) {
    return {
      ok: false,
      error:
        err instanceof Error
          ? err.message
          : "Gagal menyimpan agenda ke Google Calendar.",
    };
  }
}

export async function updateManualAgendaAction(
  input: z.infer<typeof UpdateAgendaSchema>
): Promise<ActionResult<{ eventId: string; htmlLink: string | null }>> {
  try {
    const owner = await requireOwnerForAction();
    const parsed = UpdateAgendaSchema.safeParse(input);
    if (!parsed.success) {
      return {
        ok: false,
        error: parsed.error.issues[0]?.message ?? "Data perubahan agenda tidak valid.",
      };
    }

    const adapter = new GoogleCalendarActionAdapter();
    const perm = await adapter.validatePermissions(
      owner.userId,
      "calendar.update_event"
    );
    if (!perm.ok) {
      return { ok: false, error: perm.reason };
    }

    const data = parsed.data;
    const params: Record<string, unknown> = {
      eventId: data.eventId,
      etag: data.etag ?? undefined,
      calendarId: data.calendarId || "primary",
      title: data.title,
      description: data.description ?? "",
      location: data.location ?? "",
      allDay: data.allDay,
      reminderMinutes: data.reminderMinutes,
    };

    if (data.allDay) {
      params.startDate = data.date;
      params.endDate = shiftJakartaDateKey(data.date, 1);
    } else {
      const range = buildTimedRangeUtc(data.date, data.startTime, data.endTime);
      params.startAtUtc = range.startAtUtc;
      params.endAtUtc = range.endAtUtc;
    }

    const ctx = {
      ownerId: owner.userId,
      timezone: owner.profile.timezone || "Asia/Jakarta",
      idempotencyKey: `manual-upd:${owner.userId}:${data.eventId}:${Date.now()}`,
    };

    const execRes = await adapter.execute(ctx, "calendar.update_event", params);
    const verified = await adapter.verify(ctx, "calendar.update_event", execRes);

    if (verified.state !== "succeeded") {
      return {
        ok: false,
        error: verified.summary || "Perubahan agenda gagal diverifikasi.",
      };
    }

    revalidateCalendarViews();
    return {
      ok: true,
      data: {
        eventId: verified.resourceId ?? data.eventId,
        htmlLink: verified.resourceUrl ?? null,
      },
    };
  } catch (err) {
    return {
      ok: false,
      error:
        err instanceof Error
          ? err.message
          : "Gagal memperbarui agenda Google Calendar.",
    };
  }
}

export async function deleteManualAgendaAction(input: {
  eventId: string;
  etag?: string | null;
  calendarId?: string;
}): Promise<ActionResult> {
  try {
    const owner = await requireOwnerForAction();
    if (!input.eventId.trim()) {
      return { ok: false, error: "ID agenda tidak valid." };
    }

    const adapter = new GoogleCalendarActionAdapter();
    const perm = await adapter.validatePermissions(
      owner.userId,
      "calendar.delete_event"
    );
    if (!perm.ok) {
      return { ok: false, error: perm.reason };
    }

    const ctx = {
      ownerId: owner.userId,
      timezone: owner.profile.timezone || "Asia/Jakarta",
      idempotencyKey: `manual-del:${owner.userId}:${input.eventId}`,
    };

    const execRes = await adapter.execute(ctx, "calendar.delete_event", {
      eventId: input.eventId,
      etag: input.etag ?? undefined,
      calendarId: input.calendarId || "primary",
    });
    const verified = await adapter.verify(ctx, "calendar.delete_event", execRes);

    if (verified.state !== "succeeded") {
      return {
        ok: false,
        error: verified.summary || "Penghapusan agenda gagal diverifikasi.",
      };
    }

    revalidateCalendarViews();
    return { ok: true, data: undefined };
  } catch (err) {
    return {
      ok: false,
      error:
        err instanceof Error
          ? err.message
          : "Gagal menghapus agenda Google Calendar.",
    };
  }
}

export async function syncManualAgendaAction(): Promise<
  ActionResult<{ syncedEvents: number }>
> {
  try {
    const owner = await requireOwnerForAction();
    const res = await syncGoogleCalendar(owner.userId);
    revalidateCalendarViews();
    return { ok: true, data: { syncedEvents: res.syncedEvents } };
  } catch (err) {
    return {
      ok: false,
      error:
        err instanceof Error
          ? err.message
          : "Gagal menyinkronkan Google Calendar.",
    };
  }
}
