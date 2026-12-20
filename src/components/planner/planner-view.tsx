"use client";

import { useMemo, useState, useTransition } from "react";
import Link from "next/link";
import {
  AlertTriangle,
  ArrowDown,
  ArrowLeft,
  ArrowUp,
  CalendarCheck,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Flag,
  MoreHorizontal,
  RefreshCw,
  SlidersHorizontal,
  Sparkles,
  X,
  XCircle,
} from "lucide-react";
import { PageContainer } from "@/components/layout/page-container";
import { PageHint } from "@/components/guide/page-hint";
import { Button } from "@/components/ui/button";
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
} from "@/components/ui/sheet";
import { cn } from "@/lib/utils";
import { ID_TERMS } from "@/lib/i18n/id";
import { shiftJakartaDateKey } from "@/core/tasks/daily-tasks-pure";
import { toggleTaskAction } from "@/lib/workspace/actions";
import {
  applyDailyPlanAction,
  getDailyPlanAction,
  getAdaptivePlanPreviewAction,
  savePlannerPreferencesAction,
} from "@/lib/workspace/planner-actions";
import type {
  FocusPreference,
  AdaptiveAdjustmentRecommendation,
  PlannerPreferences,
  SuggestedTimeBlock,
} from "@/core/planner/daily-planner-pure";
import type {
  ApplyPlanBatchResult,
  FullDailyPlanData,
} from "@/core/planner/service";

interface EditableBlockState extends SuggestedTimeBlock {
  selected: boolean;
  scheduleToCalendar: boolean;
  startTimeInput: string;
  endTimeInput: string;
}

function toJakartaTimeInput(isoUtc: string): string {
  const parts = new Intl.DateTimeFormat("en-GB", {
    timeZone: "Asia/Jakarta",
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
  }).formatToParts(new Date(isoUtc));
  const h = parts.find((p) => p.type === "hour")?.value ?? "09";
  const m = parts.find((p) => p.type === "minute")?.value ?? "00";
  return `${h}:${m}`;
}

function formatDueJakarta(isoUtc: string): string {
  return (
    new Intl.DateTimeFormat("id-ID", {
      timeZone: "Asia/Jakarta",
      day: "numeric",
      month: "short",
      hour: "2-digit",
      minute: "2-digit",
      hour12: false,
    }).format(new Date(isoUtc)) + " WIB"
  );
}

function timeInputToUtcIso(dateKey: string, hhmm: string): string {
  const [hStr = "09", mStr = "00"] = hhmm.split(":");
  const h = String(
    Math.min(23, Math.max(0, Number.parseInt(hStr, 10) || 0))
  ).padStart(2, "0");
  const m = String(
    Math.min(59, Math.max(0, Number.parseInt(mStr, 10) || 0))
  ).padStart(2, "0");
  return new Date(`${dateKey}T${h}:${m}:00+07:00`).toISOString();
}

function addMinutesToTimeInput(hhmm: string, deltaMinutes: number): string {
  const [hStr = "09", mStr = "00"] = hhmm.split(":");
  const total =
    (Number.parseInt(hStr, 10) || 0) * 60 +
    (Number.parseInt(mStr, 10) || 0) +
    Math.max(15, deltaMinutes);
  const clamped = Math.min(23 * 60 + 59, total);
  const nh = String(Math.floor(clamped / 60)).padStart(2, "0");
  const nm = String(clamped % 60).padStart(2, "0");
  return `${nh}:${nm}`;
}

function toEditableBlocks(
  blocks: SuggestedTimeBlock[],
  calendarWriteEnabled: boolean
): EditableBlockState[] {
  return blocks.map((b) => ({
    ...b,
    selected: true,
    scheduleToCalendar: calendarWriteEnabled,
    startTimeInput: toJakartaTimeInput(b.startUtc),
    endTimeInput: toJakartaTimeInput(b.endUtc),
  }));
}

const DAY_LABELS = [
  { day: 1, label: "Sen" },
  { day: 2, label: "Sel" },
  { day: 3, label: "Rab" },
  { day: 4, label: "Kam" },
  { day: 5, label: "Jum" },
  { day: 6, label: "Sab" },
  { day: 0, label: "Min" },
];

export function PlannerView({
  initialData,
  todayDateKey,
  tomorrowDateKey,
}: {
  initialData: FullDailyPlanData;
  todayDateKey: string;
  tomorrowDateKey: string;
}) {
  const [data, setData] = useState<FullDailyPlanData>(initialData);
  const [activeDay, setActiveDay] = useState<"today" | "tomorrow">(
    initialData.plan.targetDateKey === tomorrowDateKey ? "tomorrow" : "today"
  );
  const [blocks, setBlocks] = useState<EditableBlockState[]>(() =>
    toEditableBlocks(
      initialData.plan.suggestedBlocks,
      initialData.calendarWriteEnabled
    )
  );
  const [completedTaskIds, setCompletedTaskIds] = useState<Set<string>>(
    () => new Set()
  );
  const [optionsOpen, setOptionsOpen] = useState(false);
  const [previewOpen, setPreviewOpen] = useState(false);
  const [adjustMode, setAdjustMode] = useState(false);
  const [conflictsExpanded, setConflictsExpanded] = useState(false);
  const [unscheduledExpanded, setUnscheduledExpanded] = useState(false);
  const [prefsOpen, setPrefsOpen] = useState(false);
  const [prefsDraft, setPrefsDraft] = useState<PlannerPreferences>(
    initialData.preferences
  );
  const [applyResult, setApplyResult] = useState<ApplyPlanBatchResult | null>(
    null
  );
  const [statusMessage, setStatusMessage] = useState<string | null>(null);
  const [adaptivePreview, setAdaptivePreview] = useState<{
    reason: string;
    sourceDate: string;
    targetDate: string;
    unavailableTitles: string[];
  } | null>(null);
  const [isPending, startTransition] = useTransition();
  const adaptiveCopy = ID_TERMS.plannerAdaptive;

  const handleAdaptivePreview = (recommendation: AdaptiveAdjustmentRecommendation) => {
    setStatusMessage(null);
    const source = data;
    const moveToTomorrow = recommendation.kind === "reschedule_unfinished";
    const targetDate = moveToTomorrow
      ? shiftJakartaDateKey(source.plan.targetDateKey, 1)
      : source.plan.targetDateKey;
    startTransition(async () => {
      const response = await getAdaptivePlanPreviewAction({ sourceDate: source.plan.targetDateKey, kind: recommendation.kind });
      if (!response.ok) {
        setStatusMessage(response.error);
        return;
      }
      const affected = moveToTomorrow
        ? source.plan.unscheduledTasks
        : source.plan.suggestedBlocks.filter((block) => !recommendation.taskId || block.taskId === recommendation.taskId);
      const ids = new Set(affected.map((task) => task.taskId));
      const suggestions = response.data.plan.suggestedBlocks.filter((block) => ids.has(block.taskId));
      const availableIds = new Set(suggestions.map((block) => block.taskId));
      setAdaptivePreview({
        reason: recommendation.detail,
        sourceDate: source.plan.targetDateKey,
        targetDate,
        unavailableTitles: affected.filter((task) => !availableIds.has(task.taskId)).map((task) => task.title),
      });
      setBlocks(toEditableBlocks(suggestions, response.data.calendarWriteEnabled).map((block) => ({ ...block, selected: false })));
      setData(response.data);
      setAdjustMode(false);
      setApplyResult(null);
      setPreviewOpen(true);
    });
  };

  const closePlanPreview = (open: boolean) => {
    if (isPending) return;
    setPreviewOpen(open);
    if (!open && adaptivePreview) {
      const sourceDate = adaptivePreview.sourceDate;
      setAdaptivePreview(null);
      startTransition(async () => {
        const refreshed = await getDailyPlanAction(sourceDate);
        if (refreshed.ok) {
          setData(refreshed.data);
          setBlocks(toEditableBlocks(refreshed.data.plan.suggestedBlocks, refreshed.data.calendarWriteEnabled));
        } else setStatusMessage(refreshed.error);
      });
    }
  };

  const handleSwitchDay = (day: "today" | "tomorrow") => {
    setActiveDay(day);
    setOptionsOpen(false);
    setApplyResult(null);
    setStatusMessage(null);
    const targetDateKey = day === "today" ? todayDateKey : tomorrowDateKey;
    startTransition(async () => {
      const res = await getDailyPlanAction(targetDateKey);
      if (res.ok) {
        setData(res.data);
        setBlocks(
          toEditableBlocks(
            res.data.plan.suggestedBlocks,
            res.data.calendarWriteEnabled
          )
        );
      } else {
        setStatusMessage(res.error);
      }
    });
  };

  const handleRefresh = () => {
    setOptionsOpen(false);
    handleSwitchDay(activeDay);
  };

  const handleTogglePriorityTask = (taskId: string) => {
    const nextCompleted = !completedTaskIds.has(taskId);
    setCompletedTaskIds((prev) => {
      const copy = new Set(prev);
      if (nextCompleted) copy.add(taskId);
      else copy.delete(taskId);
      return copy;
    });
    startTransition(async () => {
      const res = await toggleTaskAction({ taskId });
      if (!res.ok) {
        setStatusMessage(res.error);
        return;
      }
      const refreshed = await getDailyPlanAction(data.plan.targetDateKey);
      if (refreshed.ok) {
        setData(refreshed.data);
        setBlocks(
          toEditableBlocks(
            refreshed.data.plan.suggestedBlocks,
            refreshed.data.calendarWriteEnabled
          )
        );
      }
    });
  };

  const handleMoveBlock = (index: number, dir: -1 | 1) => {
    const nextIndex = index + dir;
    if (nextIndex < 0 || nextIndex >= blocks.length) return;
    setBlocks((prev) => {
      const copy = [...prev];
      const [item] = copy.splice(index, 1);
      copy.splice(nextIndex, 0, item);
      return copy;
    });
  };

  const handleDismissBlock = (taskId: string) => {
    setBlocks((prev) => prev.filter((b) => b.taskId !== taskId));
  };

  const handleApplyPlan = () => {
    if (isPending) return;
    const selected = blocks.filter((b) => b.selected);
    if (selected.length === 0) {
      setStatusMessage("Pilih minimal satu blok tugas sebelum menerapkan rencana.");
      return;
    }
    setStatusMessage(null);
    setApplyResult(null);

    startTransition(async () => {
      const res = await applyDailyPlanAction({
        blocks: selected.map((b) => ({
          taskId: b.taskId,
          title: b.title,
          startAtUtc: timeInputToUtcIso(
            data.plan.targetDateKey,
            b.startTimeInput
          ),
          endAtUtc: timeInputToUtcIso(data.plan.targetDateKey, b.endTimeInput),
          scheduleToCalendar: data.calendarWriteEnabled && b.scheduleToCalendar,
          targetDateKey: data.plan.targetDateKey,
        })),
      });
      if (!res.ok) {
        setStatusMessage(res.error);
        return;
      }
      setApplyResult(res.result);
      setPreviewOpen(false);
      const refreshDate = adaptivePreview?.sourceDate ?? data.plan.targetDateKey;
      setAdaptivePreview(null);
      const refreshed = await getDailyPlanAction(refreshDate);
      if (refreshed.ok) {
        setData(refreshed.data);
        setBlocks(
          toEditableBlocks(
            refreshed.data.plan.suggestedBlocks,
            refreshed.data.calendarWriteEnabled
          )
        );
      }
    });
  };

  const handleSavePrefs = () => {
    setStatusMessage(null);
    startTransition(async () => {
      const res = await savePlannerPreferencesAction(prefsDraft);
      if (!res.ok) {
        setStatusMessage(res.error);
        return;
      }
      setPrefsOpen(false);
      const refreshed = await getDailyPlanAction(data.plan.targetDateKey);
      if (refreshed.ok) {
        setData(refreshed.data);
        setBlocks(
          toEditableBlocks(
            refreshed.data.plan.suggestedBlocks,
            refreshed.data.calendarWriteEnabled
          )
        );
        setPrefsDraft(refreshed.data.preferences);
      }
      setStatusMessage("Preferensi planner disimpan.");
    });
  };

  // Merge confirmed Google Calendar events & JAWIR suggested blocks chronologically
  const timelineItems = useMemo(() => {
    type TimelineEntry =
      | {
          kind: "confirmed";
          key: string;
          sortMs: number;
          startLabel: string;
          endLabel: string;
          title: string;
          location: string | null;
          allDay: boolean;
        }
      | {
          kind: "suggested";
          key: string;
          sortMs: number;
          startLabel: string;
          endLabel: string;
          title: string;
          durationMinutes: number;
          isTemporaryEstimate: boolean;
          projectName: string | null;
        };

    const entries: TimelineEntry[] = [];

    for (const ev of data.plan.confirmedEvents) {
      entries.push({
        kind: "confirmed",
        key: `conf-${ev.eventId}`,
        sortMs: new Date(ev.startUtc).getTime(),
        startLabel: ev.allDay ? "Seharian" : toJakartaTimeInput(ev.startUtc),
        endLabel: ev.allDay ? "" : toJakartaTimeInput(ev.endUtc),
        title: ev.title,
        location: ev.location,
        allDay: ev.allDay,
      });
    }

    for (const block of blocks) {
      const startIso = timeInputToUtcIso(
        data.plan.targetDateKey,
        block.startTimeInput
      );
      entries.push({
        kind: "suggested",
        key: `sug-${block.taskId}`,
        sortMs: new Date(startIso).getTime(),
        startLabel: block.startTimeInput,
        endLabel: block.endTimeInput,
        title: block.title,
        durationMinutes: block.durationMinutes,
        isTemporaryEstimate: block.isTemporaryEstimate,
        projectName: block.projectName,
      });
    }

    return entries.sort((a, b) => a.sortMs - b.sortMs);
  }, [blocks, data.plan.confirmedEvents, data.plan.targetDateKey]);

  const selectedCount = blocks.filter((b) => b.selected).length;
  const hasTemporaryEstimates = data.plan.topPriorities.some(
    (t) => t.isTemporaryEstimate
  );

  return (
    <PageContainer className="space-y-4 pb-6">
      {/* Header: Back button, Judul, More options, Tanggal */}
      <header className="space-y-1">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <Link
              href="/"
              aria-label="Kembali ke Beranda"
              className="flex size-10 items-center justify-center rounded-full border border-border bg-surface text-foreground transition-colors hover:bg-surface-subtle"
            >
              <ArrowLeft className="size-4" />
            </Link>
            <h1 className="text-lg font-semibold text-foreground">
              Rencana Hari Ini
            </h1>
          </div>
          <Button
            type="button"
            variant="ghost"
            size="icon"
            onClick={() => setOptionsOpen(true)}
            aria-label="Opsi rencana"
            className="size-10 rounded-full"
          >
            <MoreHorizontal className="size-4" />
          </Button>
        </div>
        <p className="pl-12 text-xs text-muted-foreground">
          {data.plan.dateLabelJakarta}
        </p>
      </header>
      <PageHint feature="planner" />

      {/* Main Planning Card */}
      <section
        aria-label="Rencana dari JAWIR"
        className="space-y-3.5 rounded-[24px] bg-primary p-5 text-primary-foreground shadow-sm"
      >
        <div className="flex items-center gap-2">
          <Sparkles className="size-4 shrink-0 text-[#F0E9E1]" />
          <h2 className="text-sm font-semibold">Rencana dari JAWIR</h2>
        </div>

        <p className="line-clamp-3 text-xs leading-relaxed text-white/90">
          {data.plan.summaryText}
        </p>

        <div className="grid grid-cols-3 gap-2 border-t border-white/15 pt-3">
          <div>
            <div className="text-[11px] text-white/75">Tugas</div>
            <div className="text-base font-semibold tabular-nums">
              {data.plan.totalTasksCount}
            </div>
          </div>
          <div>
            <div className="text-[11px] text-white/75">Agenda</div>
            <div className="text-base font-semibold tabular-nums">
              {data.plan.confirmedEventsCount}
            </div>
          </div>
          <div>
            <div className="text-[11px] text-white/75">Estimasi</div>
            <div className="text-base font-semibold tabular-nums">
              {data.plan.totalEstimatedMinutes}m
              {hasTemporaryEstimates ? "*" : ""}
            </div>
          </div>
        </div>
      </section>

      {/* Status & Apply Result */}
      {statusMessage && (
        <div
          role="status"
          className="rounded-[16px] border border-border bg-surface-subtle px-3.5 py-2.5 text-xs text-foreground"
        >
          {statusMessage}
        </div>
      )}

      {applyResult && (
        <section
          aria-label="Hasil penerapan rencana"
          className={cn(
            "rounded-[18px] border p-4 space-y-2",
            applyResult.failedCount > 0
              ? "border-amber-500/40 bg-amber-500/5"
              : "border-emerald-500/40 bg-emerald-500/5"
          )}
        >
          <div className="flex items-center justify-between gap-2">
            <h2 className="text-sm font-semibold text-foreground">
              {applyResult.partialFailure
                ? "Sebagian Rencana Diterapkan"
                : applyResult.failedCount === 0
                  ? "Rencana Diterapkan"
                  : "Gagal Menerapkan Rencana"}
            </h2>
            <span className="text-xs tabular-nums text-muted-foreground">
              {applyResult.succeededCount}/{applyResult.totalRequested} berhasil
            </span>
          </div>
          <ul className="space-y-1.5 text-xs">
            {applyResult.results.map((item) => (
              <li key={item.taskId} className="flex items-start gap-2">
                {item.ok ? (
                  <CheckCircle2 className="mt-0.5 size-3.5 shrink-0 text-emerald-600" />
                ) : (
                  <XCircle className="mt-0.5 size-3.5 shrink-0 text-destructive" />
                )}
                <div className="min-w-0 flex-1">
                  <span className="font-medium text-foreground">
                    {item.title}
                  </span>
                  <span className="text-muted-foreground">
                    {" "}
                    — {item.message}
                  </span>
                  {item.htmlLink && (
                    <a
                      href={item.htmlLink}
                      target="_blank"
                      rel="noreferrer"
                      className="ml-1.5 text-primary underline"
                    >
                      Buka
                    </a>
                  )}
                </div>
              </li>
            ))}
          </ul>
        </section>
      )}

      {data.adaptive.needsAdjustment && (
        <section aria-labelledby="planner-adaptive" className="space-y-3 rounded-2xl border border-border bg-surface p-4">
          <h2 id="planner-adaptive" className="text-base font-semibold">{adaptiveCopy.title}</h2>
          <ul className="divide-y divide-border">
            {data.adaptive.recommendations.map((recommendation) => (
              <li key={recommendation.kind} className="space-y-2 py-3">
                <h3 className="text-sm font-medium">{recommendation.title}</h3>
                <p className="text-sm text-muted-foreground">{recommendation.detail}</p>
                <Button type="button" variant="outline" disabled={isPending} onClick={() => handleAdaptivePreview(recommendation)} className="min-h-11">
                  {adaptiveCopy.review}
                </Button>
              </li>
            ))}
          </ul>
        </section>
      )}

      {/* Prioritas Utama (max 3 tasks in one bordered card with dividers) */}
      <section aria-label="Prioritas utama" className="space-y-2">
        <div className="flex items-center justify-between">
          <h2 className="text-sm font-semibold text-foreground">
            Prioritas Utama
          </h2>
          {data.plan.totalTasksCount > 3 && (
            <Link
              href="/tasks"
              className="text-xs font-medium text-[#43291C] hover:underline dark:text-primary"
            >
              Lihat semua ({data.plan.totalTasksCount})
            </Link>
          )}
        </div>

        <div className="overflow-hidden rounded-[18px] border border-border bg-surface">
          {data.plan.topPriorities.length === 0 ? (
            <div className="p-4 text-xs text-muted-foreground">
              Belum ada tugas prioritas untuk tanggal ini.
            </div>
          ) : (
            <div className="divide-y divide-border">
              {data.plan.topPriorities.slice(0, 3).map((task) => {
                const isDone = completedTaskIds.has(task.taskId);
                return (
                  <div
                    key={task.taskId}
                    className="flex items-start gap-3 px-4 py-3"
                  >
                    <input
                      type="checkbox"
                      checked={isDone}
                      disabled={isPending}
                      onChange={() => handleTogglePriorityTask(task.taskId)}
                      aria-label={`Tandai selesai ${task.title}`}
                      className="mt-0.5 size-4 shrink-0 accent-[#43291C]"
                    />
                    <div className="min-w-0 flex-1 space-y-0.5">
                      <div className="flex items-center justify-between gap-2">
                        <span
                          className={cn(
                            "truncate text-sm font-medium text-foreground",
                            isDone && "line-through text-muted-foreground"
                          )}
                        >
                          {task.title}
                        </span>
                        {task.isPriority && (
                          <Flag className="size-3.5 shrink-0 text-[#43291C] dark:text-primary" />
                        )}
                      </div>
                      <div className="flex flex-wrap items-center gap-2 text-[11px] text-muted-foreground">
                        {task.projectName && <span>{task.projectName}</span>}
                        {task.dueAtIso && (
                          <span>· {formatDueJakarta(task.dueAtIso)}</span>
                        )}
                        <span>
                          · {task.estimatedMinutes}m
                          {task.isTemporaryEstimate ? "*" : ""}
                        </span>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </section>

      {/* Compact Conflict Warning Card (Expandable) */}
      {data.plan.conflicts.length > 0 && (
        <section
          aria-label="Peringatan konflik jadwal"
          className="rounded-[18px] border border-amber-500/40 bg-amber-500/5"
        >
          <button
            type="button"
            onClick={() => setConflictsExpanded((v) => !v)}
            className="flex w-full items-center justify-between gap-2 p-3.5 text-left"
          >
            <div className="flex items-center gap-2 text-xs font-medium text-foreground">
              <AlertTriangle className="size-4 shrink-0 text-amber-600" />
              <span>
                {data.plan.conflicts.length} konflik atau catatan jadwal terdeteksi
              </span>
            </div>
            {conflictsExpanded ? (
              <ChevronUp className="size-4 text-muted-foreground" />
            ) : (
              <ChevronDown className="size-4 text-muted-foreground" />
            )}
          </button>
          {conflictsExpanded && (
            <div className="space-y-2 border-t border-amber-500/20 px-3.5 pb-3.5 pt-2.5">
              {data.plan.conflicts.map((conflict) => (
                <div key={conflict.id} className="text-xs space-y-0.5">
                  <div className="font-medium text-foreground">
                    {conflict.title}
                  </div>
                  <p className="text-muted-foreground">{conflict.detail}</p>
                  <p className="text-[#43291C] dark:text-primary">
                    {conflict.recommendation}
                  </p>
                </div>
              ))}
            </div>
          )}
        </section>
      )}

      {/* Jadwal yang Disarankan (Vertical Timeline: waktu kiri, card kanan) */}
      <section aria-label="Jadwal yang disarankan" className="space-y-2.5">
        <h2 className="text-sm font-semibold text-foreground">
          Jadwal yang Disarankan
        </h2>

        {timelineItems.length === 0 ? (
          <div className="rounded-[18px] border border-border bg-surface p-4 text-xs text-muted-foreground">
            Belum ada agenda atau blok waktu disarankan pada tanggal ini.
          </div>
        ) : (
          <div className="space-y-2.5">
            {timelineItems.map((entry) => (
              <div key={entry.key} className="flex items-stretch gap-3">
                {/* Left Time Column */}
                <div className="w-14 shrink-0 pt-2.5 text-right font-mono text-[11px] leading-tight text-muted-foreground tabular-nums">
                  <div className="font-medium text-foreground">
                    {entry.startLabel}
                  </div>
                  {entry.endLabel && <div>{entry.endLabel}</div>}
                </div>

                {/* Right Activity Card */}
                {entry.kind === "confirmed" ? (
                  <div className="min-w-0 flex-1 rounded-[16px] border border-border bg-surface p-3 space-y-1">
                    <div className="flex items-center justify-between gap-2">
                      <span className="truncate text-sm font-medium text-foreground">
                        {entry.title}
                      </span>
                      <span className="shrink-0 rounded-full border border-border bg-surface-subtle px-2 py-0.5 text-[10px] font-medium text-muted-foreground">
                        Agenda terjadwal
                      </span>
                    </div>
                    {entry.location && (
                      <p className="truncate text-[11px] text-muted-foreground">
                        {entry.location}
                      </p>
                    )}
                  </div>
                ) : (
                  <div className="min-w-0 flex-1 rounded-[16px] border border-[#594236]/20 bg-[#F0E9E1] p-3 space-y-1 dark:border-border dark:bg-surface-subtle">
                    <div className="flex items-center justify-between gap-2">
                      <span className="truncate text-sm font-medium text-[#24211E] dark:text-foreground">
                        {entry.title}
                      </span>
                      <span className="shrink-0 rounded-full bg-[#43291C]/10 px-2 py-0.5 text-[10px] font-medium text-[#43291C] dark:bg-primary/15 dark:text-primary">
                        Saran JAWIR
                      </span>
                    </div>
                    <div className="flex flex-wrap items-center gap-2 text-[11px] text-[#594236] dark:text-muted-foreground">
                      <span>
                        {entry.durationMinutes} menit
                        {entry.isTemporaryEstimate ? " (sementara)" : ""}
                      </span>
                      {entry.projectName && <span>· {entry.projectName}</span>}
                    </div>
                  </div>
                )}
              </div>
            ))}
          </div>
        )}
      </section>

      {/* Expandable Unscheduled Tasks */}
      {data.plan.unscheduledTasks.length > 0 && (
        <section
          aria-label="Tugas belum terjadwal"
          className="rounded-[18px] border border-border bg-surface"
        >
          <button
            type="button"
            onClick={() => setUnscheduledExpanded((v) => !v)}
            className="flex w-full items-center justify-between gap-2 p-3.5 text-left"
          >
            <span className="text-xs font-medium text-foreground">
              Tugas belum mendapat slot ({data.plan.unscheduledTasks.length})
            </span>
            {unscheduledExpanded ? (
              <ChevronUp className="size-4 text-muted-foreground" />
            ) : (
              <ChevronDown className="size-4 text-muted-foreground" />
            )}
          </button>
          {unscheduledExpanded && (
            <div className="space-y-2 border-t border-border px-3.5 pb-3.5 pt-2.5">
              {data.plan.unscheduledTasks.map((u) => (
                <div
                  key={u.taskId}
                  className="flex items-center justify-between gap-2 text-xs"
                >
                  <div className="min-w-0">
                    <div className="truncate font-medium text-foreground">
                      {u.title}
                    </div>
                    <div className="text-muted-foreground">
                      {u.unscheduledReason}
                    </div>
                  </div>
                  <span className="shrink-0 font-mono text-muted-foreground">
                    {u.estimatedMinutes}m
                  </span>
                </div>
              ))}
            </div>
          )}
        </section>
      )}

      {/* Bottom Actions (Never obscured by bottom nav) */}
      <div className="flex flex-col gap-2.5 pt-2 sm:flex-row">
        <Button
          type="button"
          onClick={() => {
            setAdjustMode(false);
            setPreviewOpen(true);
          }}
          disabled={isPending || blocks.length === 0}
          className="min-h-11 flex-1 rounded-[16px] bg-[#43291C] text-white hover:bg-[#594236]"
        >
          Terapkan rencana
        </Button>
        <Button
          type="button"
          variant="outline"
          onClick={() => {
            setAdjustMode(true);
            setPreviewOpen(true);
          }}
          disabled={isPending}
          className="min-h-11 flex-1 rounded-[16px]"
        >
          Sesuaikan rencana
        </Button>
      </div>

      {/* Sheet: Preview & Persetujuan Rencana */}
      <Sheet open={previewOpen} onOpenChange={closePlanPreview}>
        <SheetContent
          side="bottom"
          className="max-h-[85dvh] overflow-y-auto rounded-t-2xl"
        >
          <SheetHeader className="text-left">
            <SheetTitle>
              {adaptivePreview ? adaptiveCopy.previewTitle : adjustMode
                ? "Sesuaikan Rencana Hari Ini"
                : "Preview & Persetujuan Rencana"}
            </SheetTitle>
            <SheetDescription>
              Pilih tugas, ubah urutan atau durasi, lalu setujui sebelum
              menyimpan atau menulis ke Google Calendar.
            </SheetDescription>
          </SheetHeader>

          <fieldset disabled={isPending} className="mt-4 min-w-0 space-y-3 pb-6 disabled:opacity-70">
            {statusMessage && <p role="alert" className="rounded-xl bg-destructive/10 p-3 text-sm text-destructive">{statusMessage}</p>}
            {adaptivePreview && (
              <div className="space-y-2 rounded-xl bg-surface-subtle p-3 text-sm">
                <p>{adaptivePreview.reason}</p>
                <p className="font-medium">{adaptiveCopy.dateChange(adaptivePreview.sourceDate, adaptivePreview.targetDate)}</p>
                <p className="text-muted-foreground">{adaptiveCopy.chooseTasks}</p>
                {adaptivePreview.unavailableTitles.length > 0 && (
                  <div role="status">
                    <p>{adaptiveCopy.unavailable}</p>
                    <ul className="list-inside list-disc">
                      {adaptivePreview.unavailableTitles.map((title, index) => <li key={index}>{title}</li>)}
                    </ul>
                  </div>
                )}
              </div>
            )}
            {blocks.length === 0 ? (
              <p className="text-xs text-muted-foreground">
                Tidak ada blok waktu yang tersedia untuk disesuaikan.
              </p>
            ) : (
              blocks.map((block, index) => (
                <div
                  key={block.taskId}
                  className={cn(
                    "rounded-[16px] border p-3 space-y-2",
                    block.selected
                      ? "border-[#43291C]/40 bg-surface-subtle"
                      : "border-border bg-background opacity-70"
                  )}
                >
                  <div className="flex items-start gap-2.5">
                    <input
                      type="checkbox"
                      checked={block.selected}
                      aria-label={`Pilih ${block.title}`}
                      onChange={(e) => {
                        const checked = e.target.checked;
                        setBlocks((prev) =>
                          prev.map((b) =>
                            b.taskId === block.taskId
                              ? { ...b, selected: checked }
                              : b
                          )
                        );
                      }}
                      className="mt-1 size-4 accent-[#43291C]"
                    />
                    <div className="min-w-0 flex-1 space-y-1">
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-sm font-medium text-foreground">
                          {block.title}
                        </span>
                        <div className="flex items-center gap-1">
                          <button
                            type="button"
                            onClick={() => handleMoveBlock(index, -1)}
                            disabled={index === 0}
                            aria-label={`Naikkan ${block.title}`}
                            className="rounded p-1 text-muted-foreground hover:bg-muted disabled:opacity-30"
                          >
                            <ArrowUp className="size-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => handleMoveBlock(index, 1)}
                            disabled={index === blocks.length - 1}
                            aria-label={`Turunkan ${block.title}`}
                            className="rounded p-1 text-muted-foreground hover:bg-muted disabled:opacity-30"
                          >
                            <ArrowDown className="size-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => handleDismissBlock(block.taskId)}
                            aria-label={`Abaikan ${block.title}`}
                            className="rounded p-1 text-muted-foreground hover:bg-muted"
                          >
                            <X className="size-3.5" />
                          </button>
                        </div>
                      </div>

                      <div className="grid grid-cols-3 gap-2 pt-1">
                        <label className="space-y-1 text-[11px] text-muted-foreground">
                          <span>Mulai</span>
                          <input
                            type="time"
                            value={block.startTimeInput}
                            onChange={(e) => {
                              const nextStart = e.target.value;
                              const nextEnd = addMinutesToTimeInput(
                                nextStart,
                                block.durationMinutes
                              );
                              setBlocks((prev) =>
                                prev.map((b) =>
                                  b.taskId === block.taskId
                                    ? {
                                        ...b,
                                        startTimeInput: nextStart,
                                        endTimeInput: nextEnd,
                                      }
                                    : b
                                )
                              );
                            }}
                            className="min-h-11 w-full min-w-0 rounded-md border border-border bg-background px-2 py-1 text-base text-foreground"
                          />
                        </label>
                        <label className="space-y-1 text-[11px] text-muted-foreground">
                          <span>Selesai</span>
                          <input
                            type="time"
                            value={block.endTimeInput}
                            onChange={(e) => {
                              const nextEnd = e.target.value;
                              setBlocks((prev) =>
                                prev.map((b) =>
                                  b.taskId === block.taskId
                                    ? { ...b, endTimeInput: nextEnd }
                                    : b
                                )
                              );
                            }}
                            className="w-full rounded-md border border-border bg-background px-2 py-1 text-xs text-foreground"
                          />
                        </label>
                        <label className="space-y-1 text-[11px] text-muted-foreground">
                          <span>Durasi (mnt)</span>
                          <input
                            type="number"
                            min={15}
                            max={240}
                            step={15}
                            value={block.durationMinutes}
                            onChange={(e) => {
                              const dur = Math.max(
                                15,
                                Math.min(
                                  240,
                                  Number.parseInt(e.target.value, 10) || 45
                                )
                              );
                              const nextEnd = addMinutesToTimeInput(
                                block.startTimeInput,
                                dur
                              );
                              setBlocks((prev) =>
                                prev.map((b) =>
                                  b.taskId === block.taskId
                                    ? {
                                        ...b,
                                        durationMinutes: dur,
                                        isTemporaryEstimate: false,
                                        endTimeInput: nextEnd,
                                      }
                                    : b
                                )
                              );
                            }}
                            className="w-full rounded-md border border-border bg-background px-2 py-1 text-xs text-foreground"
                          />
                        </label>
                      </div>

                      <label className="flex items-center gap-1.5 pt-1 text-[11px] text-muted-foreground">
                        <input
                          type="checkbox"
                          checked={
                            data.calendarWriteEnabled &&
                            block.scheduleToCalendar
                          }
                          disabled={!data.calendarWriteEnabled}
                          onChange={(e) => {
                            const checked = e.target.checked;
                            setBlocks((prev) =>
                              prev.map((b) =>
                                b.taskId === block.taskId
                                  ? { ...b, scheduleToCalendar: checked }
                                  : b
                              )
                            );
                          }}
                          className="size-3.5 accent-[#43291C]"
                        />
                        <CalendarCheck className="size-3" />
                        {data.calendarWriteEnabled
                          ? "Tulis ke Google Calendar saat disetujui"
                          : "Google Calendar read-only (hanya simpan di JAWIR)"}
                      </label>
                    </div>
                  </div>
                </div>
              ))
            )}

            <div className="flex gap-2 pt-2">
              <Button
                type="button"
                variant="outline"
                onClick={() => closePlanPreview(false)}
                disabled={isPending}
                className="min-h-11 flex-1 rounded-[16px]"
              >
                Tutup
              </Button>
              <Button
                type="button"
                onClick={handleApplyPlan}
                disabled={isPending || selectedCount === 0}
                className="min-h-11 flex-1 rounded-[16px] bg-[#43291C] text-white hover:bg-[#594236]"
              >
                Setujui & Terapkan ({selectedCount})
              </Button>
            </div>
          </fieldset>
        </SheetContent>
      </Sheet>

      {/* Sheet: More Options */}
      <Sheet open={optionsOpen} onOpenChange={setOptionsOpen}>
        <SheetContent
          side="bottom"
          className="rounded-t-2xl"
        >
          <SheetHeader className="text-left">
            <SheetTitle>Opsi Rencana</SheetTitle>
            <SheetDescription>
              Pilih hari rencana, segarkan data, atau ubah preferensi kerja.
            </SheetDescription>
          </SheetHeader>
          <div className="mt-4 space-y-2 pb-6">
            <Button
              type="button"
              variant={activeDay === "today" ? "default" : "outline"}
              onClick={() => handleSwitchDay("today")}
              className="min-h-11 w-full justify-start rounded-[14px]"
            >
              Rencana Hari Ini
            </Button>
            <Button
              type="button"
              variant={activeDay === "tomorrow" ? "default" : "outline"}
              onClick={() => handleSwitchDay("tomorrow")}
              className="min-h-11 w-full justify-start rounded-[14px]"
            >
              Persiapan Besok
            </Button>
            <Button
              type="button"
              variant="outline"
              onClick={handleRefresh}
              className="min-h-11 w-full justify-start gap-2 rounded-[14px]"
            >
              <RefreshCw className="size-4" />
              Segarkan Rencana & Kalender
            </Button>
            <Button
              type="button"
              variant="outline"
              onClick={() => {
                setOptionsOpen(false);
                setPrefsOpen(true);
              }}
              className="min-h-11 w-full justify-start gap-2 rounded-[14px]"
            >
              <SlidersHorizontal className="size-4" />
              Preferensi Jam Kerja & Buffer
            </Button>
          </div>
        </SheetContent>
      </Sheet>

      {/* Sheet: Preferensi Planner */}
      <Sheet open={prefsOpen} onOpenChange={setPrefsOpen}>
        <SheetContent
          side="bottom"
          className="max-h-[85dvh] overflow-y-auto rounded-t-2xl"
        >
          <SheetHeader className="text-left">
            <SheetTitle>Preferensi Planner Harian</SheetTitle>
            <SheetDescription>
              Atur jam kerja, istirahat, buffer, dan waktu fokus (Asia/Jakarta).
            </SheetDescription>
          </SheetHeader>
          <div className="mt-4 space-y-4 pb-6">
            <div className="grid grid-cols-2 gap-3">
              <label className="space-y-1 text-xs">
                <span className="text-muted-foreground">Jam Mulai Kerja</span>
                <input
                  type="time"
                  value={`${String(prefsDraft.workStartHour).padStart(2, "0")}:${String(prefsDraft.workStartMinute).padStart(2, "0")}`}
                  onChange={(e) => {
                    const [h = "9", m = "0"] = e.target.value.split(":");
                    setPrefsDraft((p) => ({
                      ...p,
                      workStartHour: Number.parseInt(h, 10) || 0,
                      workStartMinute: Number.parseInt(m, 10) || 0,
                    }));
                  }}
                  className="w-full rounded-lg border border-border bg-background px-3 py-2 text-sm"
                />
              </label>
              <label className="space-y-1 text-xs">
                <span className="text-muted-foreground">Jam Selesai Kerja</span>
                <input
                  type="time"
                  value={`${String(prefsDraft.workEndHour).padStart(2, "0")}:${String(prefsDraft.workEndMinute).padStart(2, "0")}`}
                  onChange={(e) => {
                    const [h = "17", m = "0"] = e.target.value.split(":");
                    setPrefsDraft((p) => ({
                      ...p,
                      workEndHour: Number.parseInt(h, 10) || 0,
                      workEndMinute: Number.parseInt(m, 10) || 0,
                    }));
                  }}
                  className="w-full rounded-lg border border-border bg-background px-3 py-2 text-sm"
                />
              </label>
            </div>

            <div className="space-y-1.5">
              <span className="text-xs text-muted-foreground">Hari Kerja</span>
              <div className="flex flex-wrap gap-1.5">
                {DAY_LABELS.map((d) => {
                  const active = prefsDraft.workingDays.includes(d.day);
                  return (
                    <button
                      key={d.day}
                      type="button"
                      onClick={() => {
                        setPrefsDraft((p) => {
                          const exists = p.workingDays.includes(d.day);
                          const next = exists
                            ? p.workingDays.filter((x) => x !== d.day)
                            : [...p.workingDays, d.day];
                          return {
                            ...p,
                            workingDays: next.length > 0 ? next : [d.day],
                          };
                        });
                      }}
                      className={cn(
                        "min-h-8 rounded-md border px-2.5 text-xs font-medium transition-colors",
                        active
                          ? "border-[#43291C] bg-[#43291C] text-white"
                          : "border-border bg-background text-muted-foreground"
                      )}
                    >
                      {d.label}
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <label className="space-y-1 text-xs">
                <span className="text-muted-foreground">Jam Istirahat</span>
                <input
                  type="time"
                  value={`${String(prefsDraft.breakStartHour).padStart(2, "0")}:${String(prefsDraft.breakStartMinute).padStart(2, "0")}`}
                  onChange={(e) => {
                    const [h = "12", m = "0"] = e.target.value.split(":");
                    setPrefsDraft((p) => ({
                      ...p,
                      breakStartHour: Number.parseInt(h, 10) || 0,
                      breakStartMinute: Number.parseInt(m, 10) || 0,
                    }));
                  }}
                  className="w-full rounded-lg border border-border bg-background px-3 py-2 text-sm"
                />
              </label>
              <label className="space-y-1 text-xs">
                <span className="text-muted-foreground">
                  Durasi Istirahat (mnt)
                </span>
                <input
                  type="number"
                  min={0}
                  max={180}
                  step={15}
                  value={prefsDraft.breakDurationMinutes}
                  onChange={(e) =>
                    setPrefsDraft((p) => ({
                      ...p,
                      breakDurationMinutes: Math.max(
                        0,
                        Math.min(180, Number.parseInt(e.target.value, 10) || 0)
                      ),
                    }))
                  }
                  className="w-full rounded-lg border border-border bg-background px-3 py-2 text-sm"
                />
              </label>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <label className="space-y-1 text-xs">
                <span className="text-muted-foreground">
                  Buffer Antaraktivitas (mnt)
                </span>
                <input
                  type="number"
                  min={0}
                  max={60}
                  step={5}
                  value={prefsDraft.bufferMinutes}
                  onChange={(e) =>
                    setPrefsDraft((p) => ({
                      ...p,
                      bufferMinutes: Math.max(
                        0,
                        Math.min(60, Number.parseInt(e.target.value, 10) || 0)
                      ),
                    }))
                  }
                  className="w-full rounded-lg border border-border bg-background px-3 py-2 text-sm"
                />
              </label>
              <label className="space-y-1 text-xs">
                <span className="text-muted-foreground">
                  Durasi Default Tugas (mnt)
                </span>
                <input
                  type="number"
                  min={15}
                  max={240}
                  step={15}
                  value={prefsDraft.defaultTaskDurationMinutes}
                  onChange={(e) =>
                    setPrefsDraft((p) => ({
                      ...p,
                      defaultTaskDurationMinutes: Math.max(
                        15,
                        Math.min(240, Number.parseInt(e.target.value, 10) || 45)
                      ),
                    }))
                  }
                  className="w-full rounded-lg border border-border bg-background px-3 py-2 text-sm"
                />
              </label>
            </div>

            <label className="block space-y-1 text-xs">
              <span className="text-muted-foreground">
                Preferensi Waktu Fokus
              </span>
              <select
                value={prefsDraft.focusPreference}
                onChange={(e) =>
                  setPrefsDraft((p) => ({
                    ...p,
                    focusPreference: e.target.value as FocusPreference,
                  }))
                }
                className="w-full rounded-lg border border-border bg-background px-3 py-2 text-sm"
              >
                <option value="morning">Pagi Hari</option>
                <option value="afternoon">Siang / Sore</option>
                <option value="balanced">Seimbang</option>
              </select>
            </label>

            <label className="flex items-center gap-2 text-xs text-foreground">
              <input
                type="checkbox"
                checked={prefsDraft.dailyPlanEnabled}
                onChange={(e) =>
                  setPrefsDraft((p) => ({
                    ...p,
                    dailyPlanEnabled: e.target.checked,
                  }))
                }
                className="size-4 accent-[#43291C]"
              />
              Aktifkan rekomendasi rencana harian di Briefing & Evaluasi Siang
            </label>

            <div className="flex justify-end gap-2 pt-2">
              <Button
                type="button"
                variant="outline"
                onClick={() => setPrefsOpen(false)}
              >
                Batal
              </Button>
              <Button
                type="button"
                onClick={handleSavePrefs}
                disabled={isPending}
                className="bg-[#43291C] text-white hover:bg-[#594236]"
              >
                Simpan Preferensi
              </Button>
            </div>
          </div>
        </SheetContent>
      </Sheet>
    </PageContainer>
  );
}
