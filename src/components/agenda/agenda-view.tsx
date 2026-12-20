"use client";

import * as React from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  ArrowLeft,
  Bell,
  Calendar,
  ChevronLeft,
  ChevronRight,
  Clock,
  ExternalLink,
  MapPin,
  Pencil,
  Plus,
  RefreshCw,
  Trash2,
} from "lucide-react";
import { PageContainer } from "@/components/layout/page-container";
import { formatJakartaDateLabel as formatFullJakartaDate } from "@/core/planner/daily-planner-pure";
import { PageHint } from "@/components/guide/page-hint";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
} from "@/components/ui/sheet";
import type {
  LiveCalendarEventItem,
  WritableCalendarOption,
} from "@/core/integrations/google-calendar";
import {
  formatJakartaDateLabel,
  getJakartaDateKey,
  shiftJakartaDateKey,
} from "@/core/tasks/daily-tasks-pure";
import {
  createManualAgendaAction,
  deleteManualAgendaAction,
  syncManualAgendaAction,
  updateManualAgendaAction,
} from "@/lib/workspace/calendar-actions";
import { cn } from "cn";

interface AgendaViewProps {
  todayDateKey: string;
  selectedDateKey: string;
  weekStartKey: string;
  initialOpenCreate?: boolean;
  capability: {
    connected: boolean;
    readGranted: boolean;
    writeGranted: boolean;
    writeEnabled: boolean;
    accountEmail: string | null;
  };
  calendars: WritableCalendarOption[];
  events: LiveCalendarEventItem[];
  fetchError: string | null;
}

const REMINDER_PRESETS = [
  { value: "none", label: "Tanpa pengingat" },
  { value: "5", label: "5 menit sebelumnya" },
  { value: "10", label: "10 menit sebelumnya" },
  { value: "15", label: "15 menit sebelumnya" },
  { value: "30", label: "30 menit sebelumnya" },
  { value: "60", label: "1 jam sebelumnya" },
  { value: "1440", label: "1 hari sebelumnya" },
  { value: "custom", label: "Waktu khusus (menit)" },
];

const WEEKDAY_SHORT = ["Sen", "Sel", "Rab", "Kam", "Jum", "Sab", "Min"];

function getJakartaTimeHHMM(raw: string): string {
  const dt = new Date(raw);
  if (Number.isNaN(dt.getTime())) return "09:00";
  return new Intl.DateTimeFormat("sv-SE", {
    timeZone: "Asia/Jakarta",
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
  }).format(dt);
}

function getEventDateKeyJakarta(ev: LiveCalendarEventItem): string {
  if (ev.allDay) return ev.startRaw.slice(0, 10);
  const dt = new Date(ev.startRaw);
  return Number.isNaN(dt.getTime())
    ? ev.startRaw.slice(0, 10)
    : getJakartaDateKey(dt);
}

function formatMonthLabel(dateKey: string): string {
  const [y, m, d] = dateKey.split("-").map((v) => Number.parseInt(v, 10));
  const dt = new Date(Date.UTC(y, m - 1, d, 12, 0, 0));
  return new Intl.DateTimeFormat("id-ID", {
    timeZone: "Asia/Jakarta",
    month: "long",
    year: "numeric",
  }).format(dt);
}

export function AgendaView({
  todayDateKey,
  selectedDateKey,
  weekStartKey,
  initialOpenCreate = false,
  capability,
  calendars,
  events,
  fetchError,
}: AgendaViewProps) {
  const router = useRouter();
  const [syncing, setSyncing] = React.useState(false);
  const [saving, setSaving] = React.useState(false);
  const [statusFeedback, setStatusFeedback] = React.useState<{
    type: "ok" | "error";
    message: string;
  } | null>(fetchError ? { type: "error", message: fetchError } : null);

  // Create / Edit Sheet
  const [editorOpen, setEditorOpen] = React.useState(
    Boolean(initialOpenCreate && capability.connected && capability.writeEnabled)
  );
  const [editingEvent, setEditingEvent] =
    React.useState<LiveCalendarEventItem | null>(null);
  const [formTitle, setFormTitle] = React.useState("");
  const [formDate, setFormDate] = React.useState(selectedDateKey);
  const [formAllDay, setFormAllDay] = React.useState(false);
  const [formStartTime, setFormStartTime] = React.useState("09:00");
  const [formEndTime, setFormEndTime] = React.useState("10:00");
  const [formLocation, setFormLocation] = React.useState("");
  const [formDescription, setFormDescription] = React.useState("");
  const [formReminderPreset, setFormReminderPreset] = React.useState("30");
  const [formCustomMinutes, setFormCustomMinutes] = React.useState("45");
  const [formCalendarId, setFormCalendarId] = React.useState("primary");
  const [formError, setFormError] = React.useState<string | null>(null);

  // Detail & Delete confirmation
  const [detailEvent, setDetailEvent] =
    React.useState<LiveCalendarEventItem | null>(null);
  const [deleteTarget, setDeleteTarget] =
    React.useState<LiveCalendarEventItem | null>(null);

  const weekDays = React.useMemo(() => {
    return Array.from({ length: 7 }, (_, i) => {
      const dateKey = shiftJakartaDateKey(weekStartKey, i);
      const dayNum = Number.parseInt(dateKey.slice(8, 10), 10);
      return { dateKey, dayNum, label: WEEKDAY_SHORT[i] };
    });
  }, [weekStartKey]);

  const eventsByDate = React.useMemo(() => {
    const map = new Map<string, LiveCalendarEventItem[]>();
    for (const ev of events) {
      const key = getEventDateKeyJakarta(ev);
      const list = map.get(key) ?? [];
      list.push(ev);
      map.set(key, list);
    }
    return map;
  }, [events]);

  const dayEvents = eventsByDate.get(selectedDateKey) ?? [];

  const navigateToDate = (nextKey: string) => {
    router.push(`/agenda?date=${encodeURIComponent(nextKey)}`);
  };

  const openCreateSheet = () => {
    setEditingEvent(null);
    setFormTitle("");
    setFormDate(selectedDateKey);
    setFormAllDay(false);
    setFormStartTime("09:00");
    setFormEndTime("10:00");
    setFormLocation("");
    setFormDescription("");
    setFormReminderPreset("30");
    setFormCustomMinutes("45");
    setFormCalendarId("primary");
    setFormError(null);
    setEditorOpen(true);
  };

  const openEditSheet = (ev: LiveCalendarEventItem) => {
    setDetailEvent(null);
    setEditingEvent(ev);
    setFormTitle(ev.title);
    setFormDate(getEventDateKeyJakarta(ev));
    setFormAllDay(ev.allDay);
    setFormStartTime(ev.allDay ? "09:00" : getJakartaTimeHHMM(ev.startRaw));
    setFormEndTime(ev.allDay ? "10:00" : getJakartaTimeHHMM(ev.endRaw));
    setFormLocation(ev.location ?? "");
    setFormDescription(ev.description ?? "");
    if (ev.reminderMinutes === null) {
      setFormReminderPreset("none");
    } else if (
      ["5", "10", "15", "30", "60", "1440"].includes(String(ev.reminderMinutes))
    ) {
      setFormReminderPreset(String(ev.reminderMinutes));
    } else {
      setFormReminderPreset("custom");
      setFormCustomMinutes(String(ev.reminderMinutes));
    }
    setFormCalendarId(ev.calendarId || "primary");
    setFormError(null);
    setEditorOpen(true);
  };

  const resolveReminderMinutes = (): number | null => {
    if (formReminderPreset === "none") return null;
    if (formReminderPreset === "custom") {
      const n = Number.parseInt(formCustomMinutes, 10);
      return Number.isFinite(n) && n >= 0 ? n : 15;
    }
    const n = Number.parseInt(formReminderPreset, 10);
    return Number.isFinite(n) ? n : 30;
  };

  const handleSync = async () => {
    setSyncing(true);
    setStatusFeedback(null);
    const res = await syncManualAgendaAction();
    setSyncing(false);
    if (!res.ok) {
      setStatusFeedback({ type: "error", message: res.error });
    } else {
      setStatusFeedback({
        type: "ok",
        message: `Tersinkron (${res.data.syncedEvents} agenda diperiksa dari Google Calendar).`,
      });
      router.refresh();
    }
  };

  const handleSaveAgenda = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    if (!formTitle.trim() || saving) return;
    setSaving(true);
    setFormError(null);

    const reminderMinutes = resolveReminderMinutes();

    if (editingEvent) {
      const res = await updateManualAgendaAction({
        eventId: editingEvent.id,
        etag: editingEvent.etag,
        calendarId: formCalendarId,
        title: formTitle.trim(),
        date: formDate,
        startTime: formAllDay ? undefined : formStartTime,
        endTime: formAllDay ? undefined : formEndTime,
        allDay: formAllDay,
        location: formLocation.trim(),
        description: formDescription.trim(),
        reminderMinutes,
      });
      setSaving(false);
      if (!res.ok) {
        setFormError(res.error);
        return;
      }
      setEditorOpen(false);
      setStatusFeedback({
        type: "ok",
        message: "Agenda berhasil diperbarui di Google Calendar.",
      });
      router.refresh();
    } else {
      const res = await createManualAgendaAction({
        title: formTitle.trim(),
        date: formDate,
        startTime: formAllDay ? undefined : formStartTime,
        endTime: formAllDay ? undefined : formEndTime,
        allDay: formAllDay,
        location: formLocation.trim(),
        description: formDescription.trim(),
        reminderMinutes,
        calendarId: formCalendarId,
        clientRequestId: `ui-${Date.now()}`,
      });
      setSaving(false);
      if (!res.ok) {
        setFormError(res.error);
        return;
      }
      setEditorOpen(false);
      setStatusFeedback({
        type: "ok",
        message: "Agenda berhasil dibuat dan diverifikasi di Google Calendar.",
      });
      router.refresh();
    }
  };

  const handleConfirmDelete = async () => {
    if (!deleteTarget || saving) return;
    setSaving(true);
    const res = await deleteManualAgendaAction({
      eventId: deleteTarget.id,
      etag: deleteTarget.etag,
      calendarId: deleteTarget.calendarId,
    });
    setSaving(false);
    setDeleteTarget(null);
    setDetailEvent(null);
    if (!res.ok) {
      setStatusFeedback({ type: "error", message: res.error });
    } else {
      setStatusFeedback({
        type: "ok",
        message: "Agenda berhasil dihapus dari Google Calendar.",
      });
      router.refresh();
    }
  };

  return (
    <PageContainer
      size="wide"
      className="space-y-4 px-4 pb-28 md:space-y-6 md:px-6 md:pb-12"
    >
      {/* Header */}
      <header className="flex items-center justify-between pt-1">
        <div className="flex items-center gap-2.5">
          <Link
            href="/"
            aria-label="Kembali ke Beranda"
            className="inline-flex size-10 items-center justify-center rounded-full border border-border bg-surface text-foreground transition-colors hover:bg-surface-subtle"
          >
            <ArrowLeft className="size-4" aria-hidden="true" />
          </Link>
          <div>
            <h1 className="text-lg font-semibold tracking-tight text-foreground">
              Agenda
            </h1>
            <p className="text-xs text-muted-foreground">
              {formatJakartaDateLabel(selectedDateKey, todayDateKey)} ·{" "}
              {formatFullJakartaDate(selectedDateKey)}
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2">
          {capability.connected && (
            <Button
              type="button"
              size="icon"
              variant="outline"
              disabled={syncing}
              onClick={handleSync}
              aria-label="Sinkronkan Google Calendar"
              className="size-10 rounded-full"
            >
              <RefreshCw
                className={cn("size-4", syncing && "animate-spin")}
                aria-hidden="true"
              />
            </Button>
          )}
          <Button
            type="button"
            disabled={!capability.connected || !capability.writeEnabled}
            onClick={openCreateSheet}
            className="h-10 gap-1.5 rounded-full bg-primary px-4 text-xs font-medium text-primary-foreground"
          >
            <Plus className="size-4" aria-hidden="true" />
            <span>Tambah Agenda</span>
          </Button>
        </div>
      </header>
      <PageHint feature="agenda" />

      {/* Google Calendar Connection Status */}
      {!capability.connected ? (
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-border bg-surface p-4">
          <div>
            <p className="text-sm font-medium text-foreground">
              Google Calendar belum terhubung
            </p>
            <p className="text-xs text-muted-foreground">
              Hubungkan akun Google Anda untuk melihat dan mengelola agenda.
            </p>
          </div>
          <Link
            href="/settings?section=integrations"
            className="inline-flex h-10 items-center justify-center rounded-full bg-primary px-4 text-xs font-medium text-primary-foreground"
          >
            Hubungkan Google Calendar
          </Link>
        </div>
      ) : !capability.writeEnabled ? (
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-border bg-surface p-4">
          <div>
            <p className="text-sm font-medium text-foreground">
              Izin tulis Google Calendar belum aktif
            </p>
            <p className="text-xs text-muted-foreground">
              Akun ({capability.accountEmail ?? "Google"}) masih read-only.
              Aktifkan izin pengelolaan agenda di Pengaturan.
            </p>
          </div>
          <Link
            href="/settings?section=integrations"
            className="inline-flex h-10 items-center justify-center rounded-full bg-primary px-4 text-xs font-medium text-primary-foreground"
          >
            Aktifkan Izin Agenda
          </Link>
        </div>
      ) : (
        <div className="flex items-center justify-between rounded-xl border border-border bg-surface px-4 py-2.5 text-xs">
          <span className="truncate text-muted-foreground">
            Google Calendar:{" "}
            <strong className="font-medium text-foreground">
              {capability.accountEmail ?? "Terhubung"}
            </strong>
          </span>
          <span className="inline-flex items-center gap-1 rounded-full bg-success-container px-2 py-0.5 text-[11px] font-medium text-success">
            <span className="size-1.5 rounded-full bg-success" />
            Tersinkron
          </span>
        </div>
      )}

      {statusFeedback && (
        <p
          className={cn(
            "rounded-xl border px-3.5 py-2.5 text-xs",
            statusFeedback.type === "error"
              ? "border-destructive/40 bg-destructive/5 text-destructive"
              : "border-border bg-surface text-foreground"
          )}
        >
          {statusFeedback.message}
        </p>
      )}

      {/* Month Nav & Weekly Calendar Strip */}
      <section className="rounded-xl border border-border bg-surface p-4">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-1.5">
            <Button
              type="button"
              size="icon"
              variant="outline"
              aria-label="Bulan sebelumnya"
              onClick={() =>
                navigateToDate(shiftJakartaDateKey(selectedDateKey, -28))
              }
              className="size-10 rounded-xl"
            >
              <ChevronLeft className="size-4" />
            </Button>
            <span className="px-1 text-sm font-semibold text-foreground">
              {formatMonthLabel(selectedDateKey)}
            </span>
            <Button
              type="button"
              size="icon"
              variant="outline"
              aria-label="Bulan berikutnya"
              onClick={() =>
                navigateToDate(shiftJakartaDateKey(selectedDateKey, 28))
              }
              className="size-10 rounded-xl"
            >
              <ChevronRight className="size-4" />
            </Button>
          </div>

          <div className="flex items-center gap-1.5">
            {selectedDateKey !== todayDateKey && (
              <Button
                type="button"
                size="sm"
                variant="ghost"
                onClick={() => navigateToDate(todayDateKey)}
                className="h-10 text-sm text-primary"
              >
                Hari Ini
              </Button>
            )}
            <input
              type="date"
              value={selectedDateKey}
              onChange={(e) => {
                if (e.target.value) navigateToDate(e.target.value);
              }}
              aria-label="Pilih tanggal agenda"
              className="h-10 rounded-xl border border-border bg-surface-subtle px-2.5 text-sm text-foreground"
            />
          </div>
        </div>

        {/* Weekly Strip */}
        <div className="mt-3 flex items-center gap-1">
          <Button
            type="button"
            size="icon"
            variant="ghost"
            aria-label="Minggu sebelumnya"
            onClick={() =>
              navigateToDate(shiftJakartaDateKey(selectedDateKey, -7))
            }
            className="size-10 shrink-0"
          >
            <ChevronLeft className="size-4" />
          </Button>

          <div className="grid flex-1 grid-cols-7 gap-1">
            {weekDays.map((day) => {
              const isSelected = day.dateKey === selectedDateKey;
              const isToday = day.dateKey === todayDateKey;
              const hasEvents = (eventsByDate.get(day.dateKey)?.length ?? 0) > 0;
              return (
                <button
                  key={day.dateKey}
                  type="button"
                  onClick={() => navigateToDate(day.dateKey)}
                  className={cn(
                    "flex flex-col items-center justify-center gap-0.5 rounded-xl py-2 text-xs transition-colors",
                    isSelected
                      ? "bg-primary text-primary-foreground"
                      : isToday
                        ? "border border-primary/50 bg-surface-subtle text-foreground"
                        : "text-foreground hover:bg-surface-subtle"
                  )}
                >
                  <span
                    className={cn(
                      "text-[10px]",
                      isSelected
                        ? "text-primary-foreground/80"
                        : "text-muted-foreground"
                    )}
                  >
                    {day.label}
                  </span>
                  <span className="font-semibold tabular-nums">
                    {day.dayNum}
                  </span>
                  <span
                    className={cn(
                      "size-1.5 rounded-full",
                      hasEvents
                        ? isSelected
                          ? "bg-primary-foreground"
                          : "bg-primary"
                        : "bg-transparent"
                    )}
                    aria-hidden="true"
                  />
                </button>
              );
            })}
          </div>

          <Button
            type="button"
            size="icon"
            variant="ghost"
            aria-label="Minggu berikutnya"
            onClick={() =>
              navigateToDate(shiftJakartaDateKey(selectedDateKey, 7))
            }
            className="size-10 shrink-0"
          >
            <ChevronRight className="size-4" />
          </Button>
        </div>
      </section>

      {/* Agenda List for Selected Date */}
      <section className="space-y-2.5">
        <h2 className="text-sm font-semibold text-foreground">
          Jadwal {formatJakartaDateLabel(selectedDateKey, todayDateKey)} (
          {dayEvents.length})
        </h2>

        {dayEvents.length === 0 ? (
          <div className="rounded-xl border border-border bg-surface p-6 text-center">
            <Calendar
              className="mx-auto size-6 text-muted-foreground"
              aria-hidden="true"
            />
            <p className="mt-2 text-sm font-medium text-foreground">
              Tidak ada agenda pada tanggal ini
            </p>
            <p className="mt-1 text-xs text-muted-foreground">
              Tambahkan agenda baru langsung ke Google Calendar Anda.
            </p>
          </div>
        ) : (
          <ul className="space-y-2">
            {dayEvents.map((ev) => (
              <li key={ev.id}>
                <button
                  type="button"
                  onClick={() => setDetailEvent(ev)}
                  className="flex w-full items-start justify-between gap-3 rounded-xl border border-border bg-surface p-4 text-left transition-colors hover:bg-surface-subtle"
                >
                  <div className="min-w-0 flex-1 space-y-1">
                    <p className="truncate text-sm font-semibold text-foreground">
                      {ev.title}
                    </p>
                    <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-muted-foreground">
                      <span className="inline-flex items-center gap-1 tabular-nums">
                        <Clock className="size-3.5" aria-hidden="true" />
                        {ev.allDay
                          ? "Sepanjang hari"
                          : `${getJakartaTimeHHMM(ev.startRaw)}–${getJakartaTimeHHMM(ev.endRaw)} WIB`}
                      </span>
                      {ev.location && (
                        <span className="inline-flex items-center gap-1 truncate">
                          <MapPin className="size-3.5" aria-hidden="true" />
                          {ev.location}
                        </span>
                      )}
                      {ev.reminderMinutes !== null && (
                        <span className="inline-flex items-center gap-1 text-primary">
                          <Bell className="size-3.5" aria-hidden="true" />
                          {ev.reminderMinutes}m
                        </span>
                      )}
                    </div>
                  </div>
                  <ChevronRight
                    className="mt-1 size-4 shrink-0 text-muted-foreground"
                    aria-hidden="true"
                  />
                </button>
              </li>
            ))}
          </ul>
        )}
      </section>

      {/* Bottom Sheet: Detail Agenda */}
      <Sheet
        open={Boolean(detailEvent)}
        onOpenChange={(open) => {
          if (!open) setDetailEvent(null);
        }}
      >
        <SheetContent
          side="bottom"
          className="max-h-[85dvh] overflow-y-auto rounded-t-2xl px-4 pb-8 pt-6 sm:mx-auto sm:max-w-lg"
        >
          {detailEvent && (
            <>
              <SheetHeader className="text-left">
                <SheetTitle>{detailEvent.title}</SheetTitle>
                <SheetDescription>
                  {detailEvent.allDay
                    ? `${getEventDateKeyJakarta(detailEvent)} · Sepanjang hari`
                    : `${getEventDateKeyJakarta(detailEvent)} · ${getJakartaTimeHHMM(detailEvent.startRaw)}–${getJakartaTimeHHMM(detailEvent.endRaw)} WIB`}
                </SheetDescription>
              </SheetHeader>

              <div className="mt-4 space-y-3 text-sm">
                {detailEvent.location && (
                  <p className="flex items-center gap-2 text-muted-foreground">
                    <MapPin className="size-4 shrink-0" />
                    <span>{detailEvent.location}</span>
                  </p>
                )}
                <p className="flex items-center gap-2 text-muted-foreground">
                  <Bell className="size-4 shrink-0" />
                  <span>
                    {detailEvent.reminderMinutes === null
                      ? "Tanpa pengingat"
                      : `Pengingat ${detailEvent.reminderMinutes} menit sebelumnya`}
                  </span>
                </p>
                {detailEvent.description && (
                  <p className="rounded-lg border border-border bg-surface-subtle p-3 text-xs leading-relaxed text-foreground">
                    {detailEvent.description}
                  </p>
                )}

                <div className="flex flex-wrap gap-2 pt-2">
                  {detailEvent.htmlLink && (
                    <a
                      href={detailEvent.htmlLink}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex min-h-10 flex-1 items-center justify-center gap-1.5 rounded-full border border-border bg-surface px-4 text-xs font-medium text-foreground hover:bg-surface-subtle"
                    >
                      <span>Buka di Google Calendar</span>
                      <ExternalLink className="size-3.5" />
                    </a>
                  )}
                  {detailEvent.canManage && capability.writeEnabled && (
                    <>
                      <Button
                        type="button"
                        variant="outline"
                        onClick={() => openEditSheet(detailEvent)}
                        className="min-h-10 gap-1.5 rounded-full text-xs"
                      >
                        <Pencil className="size-3.5" />
                        <span>Edit</span>
                      </Button>
                      <Button
                        type="button"
                        variant="destructive"
                        onClick={() => setDeleteTarget(detailEvent)}
                        className="min-h-10 gap-1.5 rounded-full text-xs"
                      >
                        <Trash2 className="size-3.5" />
                        <span>Hapus</span>
                      </Button>
                    </>
                  )}
                </div>
              </div>
            </>
          )}
        </SheetContent>
      </Sheet>

      {/* Bottom Sheet: Create / Edit Agenda */}
      <Sheet open={editorOpen} onOpenChange={setEditorOpen}>
        <SheetContent
          side="bottom"
          className="max-h-[90dvh] overflow-y-auto rounded-t-2xl px-4 pb-8 pt-6 sm:mx-auto sm:max-w-lg"
        >
          <SheetHeader className="text-left">
            <SheetTitle>
              {editingEvent ? "Edit Agenda" : "Tambah Agenda"}
            </SheetTitle>
            <SheetDescription>
              Disimpan langsung ke Google Calendar (Asia/Jakarta).
            </SheetDescription>
          </SheetHeader>

          <form onSubmit={handleSaveAgenda} className="mt-4 space-y-3.5">
            {formError && (
              <p className="rounded-lg border border-destructive/40 bg-destructive/5 px-3 py-2 text-xs text-destructive">
                {formError}
              </p>
            )}

            <div>
              <label className="mb-1 block text-xs font-medium text-foreground">
                Nama Agenda
              </label>
              <Input
                required
                value={formTitle}
                onChange={(e) => setFormTitle(e.target.value)}
                placeholder="Contoh: Meeting Evaluasi Proyek"
              />
            </div>

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div>
                <label className="mb-1 block text-xs font-medium text-foreground">
                  Tanggal
                </label>
                <Input
                  required
                  type="date"
                  value={formDate}
                  onChange={(e) => setFormDate(e.target.value)}
                />
              </div>

              <div>
                <label className="mb-1 block text-xs font-medium text-foreground">
                  Kalender Tujuan
                </label>
                <select
                  value={formCalendarId}
                  onChange={(e) => setFormCalendarId(e.target.value)}
                  disabled={Boolean(editingEvent)}
                  className="h-10 w-full rounded-lg border border-border bg-background px-2.5 text-sm text-foreground"
                >
                  {calendars.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.summary}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <label className="flex items-center gap-2 text-xs font-medium text-foreground">
              <input
                type="checkbox"
                checked={formAllDay}
                onChange={(e) => setFormAllDay(e.target.checked)}
                className="size-4 rounded border-border accent-primary"
              />
              Agenda sepanjang hari
            </label>

            {!formAllDay && (
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="mb-1 block text-xs font-medium text-foreground">
                    Waktu Mulai (WIB)
                  </label>
                  <Input
                    required
                    type="time"
                    value={formStartTime}
                    onChange={(e) => setFormStartTime(e.target.value)}
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-medium text-foreground">
                    Waktu Selesai (WIB)
                  </label>
                  <Input
                    required
                    type="time"
                    value={formEndTime}
                    onChange={(e) => setFormEndTime(e.target.value)}
                  />
                </div>
              </div>
            )}

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div>
                <label className="mb-1 block text-xs font-medium text-foreground">
                  Pengingat Google Calendar
                </label>
                <select
                  value={formReminderPreset}
                  onChange={(e) => setFormReminderPreset(e.target.value)}
                  className="h-10 w-full rounded-lg border border-border bg-background px-2.5 text-sm text-foreground"
                >
                  {REMINDER_PRESETS.map((opt) => (
                    <option key={opt.value} value={opt.value}>
                      {opt.label}
                    </option>
                  ))}
                </select>
              </div>

              {formReminderPreset === "custom" && (
                <div>
                  <label className="mb-1 block text-xs font-medium text-foreground">
                    Menit Sebelumnya
                  </label>
                  <Input
                    type="number"
                    min={0}
                    max={40320}
                    value={formCustomMinutes}
                    onChange={(e) => setFormCustomMinutes(e.target.value)}
                  />
                </div>
              )}
            </div>

            <div>
              <label className="mb-1 block text-xs font-medium text-foreground">
                Lokasi (Opsional)
              </label>
              <Input
                value={formLocation}
                onChange={(e) => setFormLocation(e.target.value)}
                placeholder="Contoh: Google Meet / Kantor"
              />
            </div>

            <div>
              <label className="mb-1 block text-xs font-medium text-foreground">
                Catatan (Opsional)
              </label>
              <textarea
                rows={2}
                value={formDescription}
                onChange={(e) => setFormDescription(e.target.value)}
                placeholder="Detail atau tautan agenda..."
                className="w-full rounded-lg border border-border bg-background px-3 py-2 text-sm text-foreground focus:outline-none focus:ring-2 focus:ring-primary/30"
              />
            </div>

            <div className="flex justify-end gap-2 pt-2">
              <Button
                type="button"
                variant="outline"
                onClick={() => setEditorOpen(false)}
              >
                Batal
              </Button>
              <Button
                type="submit"
                disabled={saving || !formTitle.trim()}
                className="bg-primary text-primary-foreground"
              >
                {saving ? "Menyimpan..." : "Simpan Agenda"}
              </Button>
            </div>
          </form>
        </SheetContent>
      </Sheet>

      {/* Dialog: Delete Confirmation */}
      <Dialog
        open={Boolean(deleteTarget)}
        onOpenChange={(open) => {
          if (!open) setDeleteTarget(null);
        }}
      >
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Hapus Agenda?</DialogTitle>
            <DialogDescription>
              Agenda &ldquo;{deleteTarget?.title}&rdquo; akan dihapus dari
              Google Calendar Anda.
            </DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <Button
              type="button"
              variant="outline"
              onClick={() => setDeleteTarget(null)}
            >
              Batal
            </Button>
            <Button
              type="button"
              variant="destructive"
              disabled={saving}
              onClick={handleConfirmDelete}
            >
              {saving ? "Menghapus..." : "Hapus Agenda"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </PageContainer>
  );
}
