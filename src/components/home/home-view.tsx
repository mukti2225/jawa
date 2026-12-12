"use client";

import * as React from "react";
import Link from "next/link";
import {
  ArrowRight,
  ArrowUpRight,
  Bell,
  Bookmark,
  Calendar,
  Check,
  ExternalLink,
  GitCommitHorizontal,
  Mail,
  Plus,
  Sparkles,
} from "lucide-react";
import { PageContainer } from "@/components/layout/page-container";
import { PageHeader } from "@/components/shared/page-header";
import { MarkdownContent } from "@/components/shared/markdown-content";
import { type ActivityItemData } from "@/components/shared/activity-item";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
} from "@/components/ui/sheet";
import { Input } from "@/components/ui/input";
import {
  createBatchTasksAction,
  createMemoryAction,
  createProjectAction,
  createTaskAction,
  scheduleTaskToCalendarAction,
  toggleTaskAction,
} from "@/lib/workspace/actions";
import {
  computeDailyProgress,
  getJakartaDateKey,
  parseSmartTaskInput,
  type DailyProgressMetrics,
  type ParsedSmartTaskItem,
} from "@/core/tasks/daily-tasks-pure";
import { getGmailDetailAction } from "@/lib/workspace/integration-actions";
import {
  type SourceFreshnessItem,
  type SourceReferenceItem,
} from "@/core/intelligence/types";
import type {
  DeterministicBriefing,
  HomeAttentionTask,
} from "@/lib/workspace/queries";
import { cn } from "cn";

export interface HomePriorityTask {
  id: string;
  title: string;
  projectName: string | null;
  dueLabel: string;
  completed: boolean;
  isPriority: boolean;
}

export interface HomeGitHubEvent {
  id: string;
  eventType: string;
  repoFullName: string;
  title: string;
  summary: string;
  url: string | null;
  timestamp: string;
}

export interface HomeEmailSignal {
  messageId: string;
  sender: string;
  subject: string;
  isUnread: boolean;
  isImportant: boolean;
  isStarred: boolean;
  webUrl: string;
  timestamp: string;
}

export interface HomeDriveSignal {
  id: string;
  name: string;
  mimeType: string;
  webUrl: string;
  timestamp: string;
}

export interface HomeCalendarSignal {
  id: string;
  title: string;
  summary: string;
  url: string | null;
  timestamp: string;
}

export interface HomeInsightItem {
  id: string;
  source: string;
  ruleId: string;
  title: string;
  description: string;
  priority: string;
  status: string;
  relatedUrl: string | null;
  timestamp: string;
}

export interface HomePersistedBriefing {
  id: string;
  briefingType: string;
  reportingPeriod: string;
  headline: string;
  deterministicSummary: string;
  aiSummary: string | null;
  mode: string;
  aiCallsUsed: number;
  generatedAt: string;
  sourceReferences: SourceReferenceItem[];
  dataFreshness: SourceFreshnessItem[];
}

export interface HomeRecommendationItem {
  id: string;
  category: string;
  title: string;
  description: string;
  priority: string;
  rankScore: number;
  generationMethod: string;
  supportingEvidence: {
    facts: string[];
    indicators: string[];
    connections: string[];
  };
  sourceReferences: SourceReferenceItem[];
  dataFreshness: SourceFreshnessItem[];
  updatedAt: string;
}

export interface HomeActionProposalItem {
  id: string;
  actionType: string;
  title: string;
  previewSummary: string;
  paramsHash: string;
  createdAt: string;
}

export interface HomeGoalItem {
  id: string;
  title: string;
  progressPercent: number;
  targetDate: string | null;
}

export interface HomeTodayTaskItem {
  id: string;
  title: string;
  completed: boolean;
  status: string;
  isPriority: boolean;
  projectName: string | null;
  dueLabel: string | null;
}

interface HomeViewProps {
  ownerName: string;
  timezone: string;
  dateLabel: string;
  greeting: string;
  briefing: DeterministicBriefing;
  recentMemoriesCount: number;
  todayTasks: HomeTodayTaskItem[];
  todayProgress: DailyProgressMetrics;
  carryoverTasksCount: number;
  projects: Array<{ id: string; name: string; status: string }>;
  googleCalendarConnected: boolean;
  attentionItems: HomeAttentionTask[];
  priorityTasks: HomePriorityTask[];
  recentActivities: ActivityItemData[];
  recentGitHubEvents: HomeGitHubEvent[];
  unreadEmailCount: number;
  importantEmails: HomeEmailSignal[];
  recentDriveFiles: HomeDriveSignal[];
  recentCalendarEvents: HomeCalendarSignal[];
  insights: HomeInsightItem[];
  lastCheckAt: string | null;
  persistedBriefings: HomePersistedBriefing[];
  recommendations: HomeRecommendationItem[];
  pendingProposals: HomeActionProposalItem[];
  activeGoals: HomeGoalItem[];
}

export function HomeView({
  ownerName,
  timezone,
  dateLabel,
  greeting,
  briefing,
  recentMemoriesCount,
  todayTasks,
  todayProgress,
  carryoverTasksCount,
  projects,
  googleCalendarConnected,
  attentionItems,
  priorityTasks,
  recentGitHubEvents,
  unreadEmailCount,
  importantEmails,
  recentCalendarEvents,
  persistedBriefings,
  recommendations,
  pendingProposals,
}: HomeViewProps) {
  const [summaryOpen, setSummaryOpen] = React.useState(false);
  const [messagesOpen, setMessagesOpen] = React.useState(false);
  const [togglingId, setTogglingId] = React.useState<string | null>(null);
  const [emailDetail, setEmailDetail] = React.useState<{
    subject: string;
    sender: string;
    snippet: string;
    webUrl: string;
  } | null>(null);
  const [emailDetailLoading, setEmailDetailLoading] = React.useState(false);

  const [localTodayTasks, setLocalTodayTasks] =
    React.useState<HomeTodayTaskItem[]>(todayTasks);
  const [prevTodayTasks, setPrevTodayTasks] =
    React.useState<HomeTodayTaskItem[]>(todayTasks);
  if (todayTasks !== prevTodayTasks) {
    setPrevTodayTasks(todayTasks);
    setLocalTodayTasks(todayTasks);
  }
  const [quickInput, setQuickInput] = React.useState("");
  const [quickSaving, setQuickSaving] = React.useState(false);
  const [quickError, setQuickError] = React.useState<string | null>(null);
  const [pendingConfirm, setPendingConfirm] = React.useState<{
    items: ParsedSmartTaskItem[];
    reason: "multiple_tasks" | "ambiguous_time" | null;
  } | null>(null);

  // Unified Quick Action Sheets
  const [quickTaskOpen, setQuickTaskOpen] = React.useState(false);
  const [qtTitle, setQtTitle] = React.useState("");
  const [qtProjectId, setQtProjectId] = React.useState("");
  const [qtDate, setQtDate] = React.useState(() => getJakartaDateKey());
  const [qtPriority, setQtPriority] = React.useState(false);
  const [qtDueAt, setQtDueAt] = React.useState("");
  const [qtReminderAt, setQtReminderAt] = React.useState("");
  const [qtAddCal, setQtAddCal] = React.useState(false);
  const [qtCalStart, setQtCalStart] = React.useState("09:00");
  const [qtCalEnd, setQtCalEnd] = React.useState("10:00");
  const [qtNotice, setQtNotice] = React.useState<string | null>(null);

  const [quickProjOpen, setQuickProjOpen] = React.useState(false);
  const [qpName, setQpName] = React.useState("");
  const [qpSummary, setQpSummary] = React.useState("");

  const [quickMemOpen, setQuickMemOpen] = React.useState(false);
  const [qmTitle, setQmTitle] = React.useState("");
  const [qmContent, setQmContent] = React.useState("");
  const [qmProjectId, setQmProjectId] = React.useState("");

  const localProgress = React.useMemo(
    () =>
      localTodayTasks.length > 0 || todayTasks.length === 0
        ? computeDailyProgress(localTodayTasks)
        : todayProgress,
    [localTodayTasks, todayProgress, todayTasks.length]
  );

  const handleToggleTodayTask = async (taskId: string) => {
    setTogglingId(taskId);
    setLocalTodayTasks((prev) =>
      prev.map((t) =>
        t.id === taskId
          ? { ...t, completed: !t.completed, status: !t.completed ? "done" : "todo" }
          : t
      )
    );
    const res = await toggleTaskAction({ taskId });
    if (!res.ok) {
      setLocalTodayTasks(todayTasks);
      setQuickError(res.error);
    }
    setTogglingId(null);
  };

  const handleQuickAddSubmit = async (
    event: React.FormEvent<HTMLFormElement>
  ) => {
    event.preventDefault();
    const raw = quickInput.trim();
    if (!raw || quickSaving) return;
    setQuickError(null);

    const parsed = parseSmartTaskInput(raw);
    if (parsed.items.length === 0) return;

    if (parsed.needsConfirmation) {
      setPendingConfirm({ items: parsed.items, reason: parsed.reason });
      return;
    }

    const item = parsed.items[0];
    setQuickSaving(true);
    const res = await createTaskAction({
      title: item.title,
      scheduledDate: item.scheduledDate,
      dueAt: item.dueAtIso,
      reminderAt: item.reminderAtIso,
      isPriority: item.isPriority,
    });
    setQuickSaving(false);

    if (!res.ok) {
      setQuickError(res.error);
      return;
    }

    setQuickInput("");
    if (item.scheduledDate === getJakartaDateKey()) {
      setLocalTodayTasks((prev) => [
        {
          id: res.data.id,
          title: item.title,
          completed: false,
          status: "todo",
          isPriority: item.isPriority,
          projectName: null,
          dueLabel: item.timeLabel,
        },
        ...prev,
      ]);
    }
  };

  const handleConfirmQuickBatch = async () => {
    if (!pendingConfirm || quickSaving) return;
    setQuickSaving(true);
    setQuickError(null);
    const res = await createBatchTasksAction({
      items: pendingConfirm.items.map((item) => ({
        title: item.title,
        scheduledDate: item.scheduledDate,
        dueAt: item.dueAtIso,
        reminderAt: item.reminderAtIso,
        isPriority: item.isPriority,
      })),
    });
    setQuickSaving(false);

    if (!res.ok) {
      setQuickError(res.error);
      return;
    }

    setQuickInput("");
    setPendingConfirm(null);
  };

  const handleAdjustAmbiguousPeriod = (idx: number, period: "am" | "pm") => {
    setPendingConfirm((prev) => {
      if (!prev) return null;
      const next = prev.items.map((item, i) => {
        if (i !== idx || item.ambiguousTimeHour === null) return item;
        const baseHour = item.ambiguousTimeHour;
        const hour = period === "pm" && baseHour < 12 ? baseHour + 12 : baseHour;
        const iso = new Date(
          `${item.scheduledDate}T${String(hour).padStart(2, "0")}:00:00+07:00`
        ).toISOString();
        return {
          ...item,
          dueAtIso: item.dueAtIso ? iso : null,
          reminderAtIso: item.dueAtIso ? null : iso,
          timeLabel: `${String(hour).padStart(2, "0")}:00 WIB`,
        };
      });
      return { ...prev, items: next };
    });
  };

  const handleTogglePriority = async (taskId: string) => {
    setTogglingId(taskId);
    await toggleTaskAction({ taskId });
    setTogglingId(null);
  };

  const handleOpenEmailDetail = async (messageId: string) => {
    setEmailDetailLoading(true);
    const res = await getGmailDetailAction({ messageId });
    setEmailDetailLoading(false);
    if (res.ok) {
      setEmailDetail(res.data);
    }
  };

  const doneTasksCount = priorityTasks.filter((t) => t.completed).length;
  const hasTasks = priorityTasks.length > 0;
  const taskProgressPct = hasTasks
    ? Math.round((doneTasksCount / priorityTasks.length) * 100)
    : 0;

  const ownerInitials =
    ownerName
      .trim()
      .split(/\s+/)
      .slice(0, 2)
      .map((p) => p[0] ?? "")
      .join("")
      .toUpperCase() || "RM";

  const latestRecap = persistedBriefings[0] ?? null;
  const heroHeadline = latestRecap?.headline ?? briefing.headline;
  const fullSummaryContent =
    latestRecap?.aiSummary ??
    latestRecap?.deterministicSummary ??
    briefing.summary;

  const notificationBadgeCount =
    attentionItems.length + pendingProposals.length;
  const jawirStatusLabel =
    pendingProposals.length > 0 ? "Perlu Aksi" : "Aktif";

  return (
    <PageContainer size="wide" className="space-y-4 px-4 pb-28 md:space-y-6 md:px-6 md:pb-12">
      {/* 1. Header Profil & Notifikasi */}
      <header className="flex items-center justify-between pt-1 md:hidden">
        <div className="flex items-center gap-3">
          <div className="flex size-11 shrink-0 items-center justify-center rounded-full bg-primary text-base font-semibold text-primary-foreground">
            {ownerInitials}
          </div>
          <div className="flex flex-col">
            <span className="text-xs font-medium text-muted-foreground">
              {greeting}
            </span>
            <h1 className="text-base font-semibold tracking-tight text-foreground">
              {ownerName}
            </h1>
          </div>
        </div>
        <Link
          href="/notifications"
          aria-label={
            notificationBadgeCount > 0
              ? `Notifikasi, ${notificationBadgeCount} perlu perhatian`
              : "Notifikasi"
          }
          className="relative inline-flex size-11 items-center justify-center rounded-full border border-border bg-surface text-foreground transition-colors hover:bg-surface-subtle"
        >
          <Bell className="size-5" aria-hidden="true" />
          {notificationBadgeCount > 0 && (
            <span
              aria-hidden="true"
              className="absolute -top-1 -right-1 inline-flex h-5 min-w-5 items-center justify-center rounded-full bg-primary px-1 font-mono text-[11px] font-medium text-primary-foreground tabular-nums"
            >
              {notificationBadgeCount > 99 ? "99+" : notificationBadgeCount}
            </span>
          )}
        </Link>
      </header>

      <div className="hidden md:block">
        <PageHeader
          meta={`${dateLabel} · ${timezone}`}
          badge={jawirStatusLabel}
          title={`${greeting}, ${ownerName}`}
          description="Ringkasan personal, fokus hari ini, dan rekap terbaru."
          actions={
            <Link
              href="/assistant"
              className="inline-flex min-h-11 items-center gap-2 rounded-full bg-primary px-4 text-sm font-medium text-primary-foreground transition-opacity hover:opacity-90"
            >
              <Sparkles className="size-4" aria-hidden="true" />
              <span>Tanya JAWIR</span>
            </Link>
          }
        />
      </div>

      {/* 2. Ringkasan Hari Ini (1 Card Utama Interaktif) */}
      <section aria-label="Ringkasan hari ini">
        <button
          type="button"
          onClick={() => setSummaryOpen(true)}
          className="grid w-full grid-cols-12 items-center gap-3 rounded-xl border border-border bg-surface p-4 text-left transition-colors hover:bg-surface-subtle sm:gap-5 sm:p-5"
        >
          <div className="col-span-8 flex flex-col gap-2 sm:col-span-9">
            <div className="flex items-center justify-between gap-2">
              <h2 className="text-base font-semibold text-foreground">
                Ringkasan Hari Ini
              </h2>
              <span className="font-mono text-xs font-medium text-primary tabular-nums">
                {hasTasks
                  ? `${doneTasksCount}/${priorityTasks.length} tugas`
                  : `${attentionItems.length} prioritas`}
              </span>
            </div>

            <div className="text-xs text-muted-foreground tabular-nums">
              {unreadEmailCount} pesan · {recentGitHubEvents.length} aktivitas ·{" "}
              {recentCalendarEvents.length} agenda
            </div>

            {hasTasks && (
              <div
                className="h-2 w-full overflow-hidden rounded-full bg-muted"
                role="progressbar"
                aria-valuenow={taskProgressPct}
                aria-valuemin={0}
                aria-valuemax={100}
              >
                <div
                  className="h-full rounded-full bg-primary transition-all"
                  style={{ width: `${Math.max(8, taskProgressPct)}%` }}
                />
              </div>
            )}

            <p className="line-clamp-2 text-sm text-muted-foreground text-pretty">
              {heroHeadline}
            </p>
          </div>

          <div className="col-span-4 flex h-full flex-col items-center justify-center gap-2 rounded-lg border border-border bg-surface-subtle p-3 sm:col-span-3">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src="/icons/Icon%20Jawir%20app.png"
              alt="JAWIR"
              className="size-12 rounded-xl object-contain"
            />
            <span
              role="status"
              className={cn(
                "inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-xs font-medium",
                pendingProposals.length > 0
                  ? "bg-secondary text-primary"
                  : "bg-success-container text-success"
              )}
            >
              <span
                className={cn(
                  "size-1.5 rounded-full",
                  pendingProposals.length > 0 ? "bg-primary" : "bg-success"
                )}
                aria-hidden="true"
              />
              {jawirStatusLabel}
            </span>
          </div>
        </button>
      </section>

      {/* 3. Tugas Hari Ini + Quick Capture */}
      <section aria-label="Tugas hari ini" className="flex flex-col gap-3">
        <div className="rounded-xl border border-border bg-surface p-4">
          <div className="flex items-center justify-between gap-3">
            <div className="flex items-center gap-3">
              <div className="relative flex size-10 shrink-0 items-center justify-center">
                <svg
                  className="size-10 -rotate-90"
                  viewBox="0 0 36 36"
                  aria-hidden="true"
                >
                  <circle
                    cx="18"
                    cy="18"
                    r="15"
                    fill="none"
                    className="stroke-muted"
                    strokeWidth="3"
                  />
                  <circle
                    cx="18"
                    cy="18"
                    r="15"
                    fill="none"
                    className="stroke-primary transition-all duration-300"
                    strokeWidth="3"
                    strokeDasharray="94.2"
                    strokeDashoffset={
                      94.2 - (94.2 * localProgress.percent) / 100
                    }
                    strokeLinecap="round"
                  />
                </svg>
                <span className="absolute font-mono text-[10px] font-semibold text-foreground tabular-nums">
                  {localProgress.percent}%
                </span>
              </div>
              <div className="flex flex-col">
                <h2 className="text-base font-semibold text-foreground">
                  Tugas Hari Ini
                </h2>
                <span className="text-xs text-muted-foreground tabular-nums">
                  {localProgress.total === 0
                    ? "Belum ada tugas hari ini"
                    : `${localProgress.completed}/${localProgress.total} selesai`}
                </span>
              </div>
            </div>

            <Link
              href="/tasks"
              className="text-xs font-medium text-muted-foreground transition-colors hover:text-primary"
            >
              Lihat Semua
            </Link>
          </div>

          <form
            onSubmit={handleQuickAddSubmit}
            className="mt-3 flex items-center gap-2"
          >
            <Input
              value={quickInput}
              onChange={(e) => setQuickInput(e.target.value)}
              placeholder="Apa tugasmu hari ini?"
              aria-label="Apa tugasmu hari ini?"
              disabled={quickSaving}
              className="h-10 flex-1 bg-surface-subtle text-sm"
            />
            <Button
              type="submit"
              size="icon"
              disabled={quickSaving || !quickInput.trim()}
              aria-label="Tambah tugas"
              className="size-10 shrink-0 rounded-lg bg-primary text-primary-foreground hover:opacity-90"
            >
              <Plus className="size-4" aria-hidden="true" />
            </Button>
          </form>

          {quickError && (
            <p className="mt-2 text-xs text-destructive">{quickError}</p>
          )}

          {pendingConfirm && (
            <div className="mt-3 space-y-2 rounded-lg border border-border bg-surface-subtle p-3">
              <p className="text-xs font-medium text-foreground">
                {pendingConfirm.reason === "multiple_tasks"
                  ? `Simpan ${pendingConfirm.items.length} tugas?`
                  : "Konfirmasi waktu tugas:"}
              </p>
              <ul className="space-y-1.5">
                {pendingConfirm.items.map((item, idx) => (
                  <li
                    key={`${item.title}-${idx}`}
                    className="flex flex-wrap items-center justify-between gap-2 text-xs"
                  >
                    <span className="font-medium text-foreground">
                      {item.title}{" "}
                      <span className="font-normal text-muted-foreground">
                        ({item.scheduledDate}
                        {item.timeLabel ? ` · ${item.timeLabel}` : ""})
                      </span>
                    </span>
                    {item.ambiguousTimeHour !== null && (
                      <div className="flex gap-1">
                        <button
                          type="button"
                          onClick={() => handleAdjustAmbiguousPeriod(idx, "am")}
                          className="rounded border border-border bg-surface px-2 py-0.5 text-[11px] hover:bg-muted"
                        >
                          Pagi
                        </button>
                        <button
                          type="button"
                          onClick={() => handleAdjustAmbiguousPeriod(idx, "pm")}
                          className="rounded border border-border bg-surface px-2 py-0.5 text-[11px] hover:bg-muted"
                        >
                          Sore/Malam
                        </button>
                      </div>
                    )}
                  </li>
                ))}
              </ul>
              <div className="flex justify-end gap-2 pt-1">
                <Button
                  type="button"
                  size="sm"
                  variant="ghost"
                  onClick={() => setPendingConfirm(null)}
                  className="h-8 text-xs"
                >
                  Batal
                </Button>
                <Button
                  type="button"
                  size="sm"
                  disabled={quickSaving}
                  onClick={handleConfirmQuickBatch}
                  className="h-8 bg-primary text-xs text-primary-foreground"
                >
                  Simpan
                </Button>
              </div>
            </div>
          )}

          {localTodayTasks.filter((t) => t.status !== "cancelled").length > 0 && (
            <ul className="mt-3 divide-y divide-border border-t border-border">
              {localTodayTasks
                .filter((t) => t.status !== "cancelled")
                .slice(0, 3)
                .map((task) => (
                  <li
                    key={task.id}
                    className="flex items-center justify-between gap-2 py-2.5 first:pt-3 last:pb-0"
                  >
                    <button
                      type="button"
                      disabled={togglingId === task.id}
                      onClick={() => handleToggleTodayTask(task.id)}
                      className="flex min-w-0 flex-1 items-center gap-2.5 text-left"
                    >
                      <span
                        className={cn(
                          "flex size-5 shrink-0 items-center justify-center rounded border transition-colors",
                          task.completed
                            ? "border-primary bg-primary text-primary-foreground"
                            : "border-border bg-background"
                        )}
                      >
                        {task.completed && (
                          <Check className="size-3" aria-hidden="true" />
                        )}
                      </span>
                      <span
                        className={cn(
                          "truncate text-sm",
                          task.completed
                            ? "text-muted-foreground line-through"
                            : "font-medium text-foreground"
                        )}
                      >
                        {task.title}
                      </span>
                    </button>
                    <div className="flex shrink-0 items-center gap-1.5">
                      {task.projectName && (
                        <span className="max-w-24 truncate rounded-full bg-surface-subtle px-2 py-0.5 text-[10px] font-medium text-muted-foreground">
                          {task.projectName}
                        </span>
                      )}
                      {task.dueLabel && (
                        <span className="font-mono text-[11px] text-muted-foreground">
                          {task.dueLabel}
                        </span>
                      )}
                    </div>
                  </li>
                ))}
            </ul>
          )}

          {carryoverTasksCount > 0 && (
            <Link
              href="/tasks"
              className="mt-3 flex items-center justify-between rounded-lg border border-border bg-surface-subtle px-3 py-2 text-xs text-muted-foreground transition-colors hover:text-foreground"
            >
              <span>
                {carryoverTasksCount} tugas tertunda dari hari sebelumnya
              </span>
              <span className="font-medium text-primary">Kelola</span>
            </Link>
          )}
        </div>

        {/* Unified Quick Action Pills */}
        <div
          aria-label="Aksi cepat"
          className="grid grid-cols-4 gap-2"
        >
          <button
            type="button"
            onClick={() => {
              setQtNotice(null);
              setQuickTaskOpen(true);
            }}
            className="flex min-h-10 items-center justify-center gap-1 rounded-xl border border-border bg-surface px-2 text-xs font-medium text-foreground transition-colors hover:bg-surface-subtle"
          >
            <Plus className="size-3.5 text-primary" aria-hidden="true" />
            <span>Tugas</span>
          </button>
          <Link
            href="/agenda?new=1"
            className="flex min-h-10 items-center justify-center gap-1 rounded-xl border border-border bg-surface px-2 text-xs font-medium text-foreground transition-colors hover:bg-surface-subtle"
          >
            <Plus className="size-3.5 text-primary" aria-hidden="true" />
            <span>Agenda</span>
          </Link>
          <button
            type="button"
            onClick={() => setQuickProjOpen(true)}
            className="flex min-h-10 items-center justify-center gap-1 rounded-xl border border-border bg-surface px-2 text-xs font-medium text-foreground transition-colors hover:bg-surface-subtle"
          >
            <Plus className="size-3.5 text-primary" aria-hidden="true" />
            <span>Proyek</span>
          </button>
          <button
            type="button"
            onClick={() => setQuickMemOpen(true)}
            className="flex min-h-10 items-center justify-center gap-1 rounded-xl border border-border bg-surface px-2 text-xs font-medium text-foreground transition-colors hover:bg-surface-subtle"
          >
            <Plus className="size-3.5 text-primary" aria-hidden="true" />
            <span>Ingatan</span>
          </button>
        </div>
      </section>

      {/* 4. Fokus Hari Ini (Grid 2 Kolom Mobile / 4 Kolom Desktop) */}
      <section aria-label="Fokus hari ini" className="flex flex-col gap-3">
        <div className="flex items-center justify-between">
          <h2 className="text-base font-semibold text-foreground">
            Fokus Hari Ini
          </h2>
          <Link
            href="/activity"
            className="text-xs font-medium text-muted-foreground transition-colors hover:text-primary"
          >
            Lihat Semua
          </Link>
        </div>

        <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
          {/* Card 1: Pesan */}
          <button
            type="button"
            onClick={() => setMessagesOpen(true)}
            className="flex flex-col justify-between gap-4 rounded-xl border border-border bg-surface p-4 text-left transition-colors hover:bg-surface-subtle"
          >
            <div className="flex w-full items-center justify-between">
              <span className="flex size-9 items-center justify-center rounded-full bg-secondary text-primary">
                <Mail className="size-4" aria-hidden="true" />
              </span>
              <ArrowUpRight
                className="size-4 text-muted-foreground"
                aria-hidden="true"
              />
            </div>
            <div className="flex w-full items-end justify-between gap-2">
              <div className="flex min-w-0 flex-col">
                <span className="text-sm font-medium text-foreground">
                  Pesan
                </span>
                <span className="truncate text-xs text-muted-foreground">
                  {unreadEmailCount > 0
                    ? `${unreadEmailCount} belum dibaca`
                    : "Semua terbaca"}
                </span>
              </div>
              <span className="shrink-0 font-mono text-sm font-semibold text-foreground tabular-nums">
                {unreadEmailCount}
              </span>
            </div>
          </button>

          {/* Card 2: GitHub */}
          <Link
            href="/activity"
            className="flex flex-col justify-between gap-4 rounded-xl border border-border bg-surface p-4 transition-colors hover:bg-surface-subtle"
          >
            <div className="flex w-full items-center justify-between">
              <span className="flex size-9 items-center justify-center rounded-full bg-secondary text-primary">
                <GitCommitHorizontal className="size-4" aria-hidden="true" />
              </span>
              <ArrowUpRight
                className="size-4 text-muted-foreground"
                aria-hidden="true"
              />
            </div>
            <div className="flex w-full items-end justify-between gap-2">
              <div className="flex min-w-0 flex-col">
                <span className="text-sm font-medium text-foreground">
                  GitHub
                </span>
                <span className="truncate text-xs text-muted-foreground">
                  {recentGitHubEvents.length > 0
                    ? `${recentGitHubEvents.length} aktivitas baru`
                    : "Belum ada"}
                </span>
              </div>
              <span className="shrink-0 font-mono text-sm font-semibold text-foreground tabular-nums">
                {recentGitHubEvents.length}
              </span>
            </div>
          </Link>

          {/* Card 3: Agenda */}
          <div className="flex flex-col justify-between gap-4 rounded-xl border border-border bg-surface p-4 transition-colors hover:bg-surface-subtle">
            <div className="flex w-full items-center justify-between">
              <Link
                href="/agenda"
                aria-label="Buka halaman Agenda"
                className="flex size-9 items-center justify-center rounded-full bg-secondary text-primary"
              >
                <Calendar className="size-4" aria-hidden="true" />
              </Link>
              <Link
                href="/agenda?new=1"
                aria-label="Tambah agenda baru"
                title="Tambah agenda"
                className="flex size-7 items-center justify-center rounded-full border border-border bg-surface-subtle text-primary transition-colors hover:bg-secondary"
              >
                <Plus className="size-3.5" aria-hidden="true" />
              </Link>
            </div>
            <Link
              href="/agenda"
              className="flex w-full items-end justify-between gap-2"
            >
              <div className="flex min-w-0 flex-col">
                <span className="text-sm font-medium text-foreground">
                  Agenda
                </span>
                <span className="truncate text-xs text-muted-foreground">
                  {recentCalendarEvents.length > 0
                    ? `${recentCalendarEvents.length} jadwal`
                    : "Kosong"}
                </span>
              </div>
              <span className="shrink-0 font-mono text-sm font-semibold text-foreground tabular-nums">
                {recentCalendarEvents.length}
              </span>
            </Link>
          </div>

          {/* Card 4: Ingatan */}
          <Link
            href="/memory"
            className="flex flex-col justify-between gap-4 rounded-xl border border-border bg-surface p-4 transition-colors hover:bg-surface-subtle"
          >
            <div className="flex w-full items-center justify-between">
              <span className="flex size-9 items-center justify-center rounded-full bg-secondary text-primary">
                <Bookmark className="size-4" aria-hidden="true" />
              </span>
              <ArrowUpRight
                className="size-4 text-muted-foreground"
                aria-hidden="true"
              />
            </div>
            <div className="flex w-full items-end justify-between gap-2">
              <div className="flex min-w-0 flex-col">
                <span className="text-sm font-medium text-foreground">
                  Ingatan
                </span>
                <span className="truncate text-xs text-muted-foreground">
                  {recentMemoriesCount > 0
                    ? `${recentMemoriesCount} tersimpan`
                    : "Belum ada"}
                </span>
              </div>
              <span className="shrink-0 font-mono text-sm font-semibold text-foreground tabular-nums">
                {recentMemoriesCount}
              </span>
            </div>
          </Link>
        </div>
      </section>

      {/* 4. Rekap Harian AI (1 Card Horizontal Compact) */}
      <section aria-label="Rekap harian AI" className="flex flex-col gap-3">
        <div className="flex items-center justify-between">
          <h2 className="text-base font-semibold text-foreground">
            Rekap Harian AI
          </h2>
          <Link
            href="/briefings"
            className="text-xs font-medium text-muted-foreground transition-colors hover:text-primary"
          >
            Riwayat
          </Link>
        </div>

        <Link
          href="/briefings"
          className="flex items-center gap-3.5 rounded-xl border border-border bg-surface p-4 transition-colors hover:bg-surface-subtle"
        >
          <div className="flex size-12 shrink-0 items-center justify-center rounded-lg bg-secondary text-primary">
            <Sparkles className="size-5" aria-hidden="true" />
          </div>
          <div className="flex min-w-0 flex-1 flex-col gap-0.5">
            <div className="flex items-center justify-between gap-2">
              <span className="truncate text-sm font-medium text-foreground">
                {latestRecap?.headline ?? briefing.headline}
              </span>
              <ArrowRight
                className="size-4 shrink-0 text-muted-foreground"
                aria-hidden="true"
              />
            </div>
            <span className="truncate text-xs text-muted-foreground">
              {latestRecap ? latestRecap.generatedAt : briefing.generatedAt} ·{" "}
              {latestRecap?.mode === "ai_assisted"
                ? "Didukung AI"
                : "Deterministik"}
            </span>
          </div>
        </Link>
      </section>

      {/* Bottom Sheet: Detail Ringkasan Hari Ini */}
      <Sheet open={summaryOpen} onOpenChange={setSummaryOpen}>
        <SheetContent
          side="bottom"
          className="max-h-[85dvh] overflow-y-auto rounded-t-2xl px-4 pb-8 pt-6 sm:mx-auto sm:max-w-xl"
        >
          <SheetHeader className="text-left">
            <SheetTitle>Ringkasan Hari Ini</SheetTitle>
            <SheetDescription>
              {dateLabel} · {timezone}
            </SheetDescription>
          </SheetHeader>

          <div className="mt-4 space-y-5">
            <div className="flex items-center justify-between gap-3 rounded-xl border border-primary/25 bg-surface-subtle p-3.5">
              <div className="min-w-0">
                <p className="text-sm font-medium text-foreground">
                  Rencana Kerja Hari Ini
                </p>
                <p className="text-xs text-muted-foreground">
                  Susun prioritas, slot waktu, dan deteksi konflik jadwal.
                </p>
              </div>
              <Link
                href="/planner"
                onClick={() => setSummaryOpen(false)}
                className="shrink-0 rounded-lg bg-primary px-3 py-1.5 text-xs font-medium text-primary-foreground transition-colors hover:bg-primary/90"
              >
                Buka Rencana
              </Link>
            </div>

            <div className="rounded-xl border border-border bg-surface-subtle p-4">
              <MarkdownContent
                content={fullSummaryContent}
                className="text-sm text-foreground"
              />
            </div>

            {(attentionItems.length > 0 || pendingProposals.length > 0) && (
              <div className="space-y-2">
                <div className="flex items-center justify-between">
                  <h3 className="text-sm font-semibold text-foreground">
                    Perlu Perhatian ({notificationBadgeCount})
                  </h3>
                  <Link
                    href="/notifications"
                    className="text-xs font-medium text-primary hover:underline"
                    onClick={() => setSummaryOpen(false)}
                  >
                    Buka Notifikasi
                  </Link>
                </div>
                <ul className="space-y-1.5">
                  {pendingProposals.slice(0, 2).map((p) => (
                    <li
                      key={p.id}
                      className="rounded-lg border border-border bg-surface p-3 text-xs"
                    >
                      <p className="font-medium text-foreground">{p.title}</p>
                      <p className="mt-0.5 text-muted-foreground">
                        {p.previewSummary}
                      </p>
                    </li>
                  ))}
                  {attentionItems.slice(0, 3).map((item) => (
                    <li
                      key={item.id}
                      className="flex items-center justify-between gap-2 rounded-lg border border-border bg-surface p-3 text-xs"
                    >
                      <span className="truncate font-medium text-foreground">
                        {item.title}
                      </span>
                      <span className="shrink-0 font-mono text-[11px] text-muted-foreground">
                        {item.dueLabel}
                      </span>
                    </li>
                  ))}
                </ul>
              </div>
            )}

            {priorityTasks.length > 0 && (
              <div className="space-y-2">
                <div className="flex items-center justify-between">
                  <h3 className="text-sm font-semibold text-foreground">
                    Tugas Prioritas ({doneTasksCount}/{priorityTasks.length})
                  </h3>
                  <Link
                    href="/projects"
                    className="text-xs font-medium text-primary hover:underline"
                    onClick={() => setSummaryOpen(false)}
                  >
                    Semua Tugas
                  </Link>
                </div>
                <ul className="space-y-1.5">
                  {priorityTasks.slice(0, 4).map((task) => (
                    <li
                      key={task.id}
                      className="flex items-center justify-between gap-2 rounded-lg border border-border bg-surface p-2.5"
                    >
                      <button
                        type="button"
                        disabled={togglingId === task.id}
                        onClick={() => handleTogglePriority(task.id)}
                        className="flex min-w-0 flex-1 items-center gap-2.5 text-left"
                      >
                        <span
                          className={cn(
                            "flex size-5 shrink-0 items-center justify-center rounded border",
                            task.completed
                              ? "border-primary bg-primary text-primary-foreground"
                              : "border-border bg-background"
                          )}
                        >
                          {task.completed && <Check className="size-3" />}
                        </span>
                        <span
                          className={cn(
                            "truncate text-xs font-medium",
                            task.completed
                              ? "text-muted-foreground line-through"
                              : "text-foreground"
                          )}
                        >
                          {task.title}
                        </span>
                      </button>
                      <span className="shrink-0 font-mono text-[11px] text-muted-foreground">
                        {task.dueLabel}
                      </span>
                    </li>
                  ))}
                </ul>
              </div>
            )}

            {recommendations.length > 0 && (
              <div className="space-y-2">
                <div className="flex items-center justify-between">
                  <h3 className="text-sm font-semibold text-foreground">
                    Saran Proaktif
                  </h3>
                  <Link
                    href="/recommendations"
                    className="text-xs font-medium text-primary hover:underline"
                    onClick={() => setSummaryOpen(false)}
                  >
                    Lihat Semua
                  </Link>
                </div>
                <p className="rounded-lg border border-border bg-surface p-3 text-xs text-muted-foreground">
                  {recommendations[0]?.title}
                </p>
              </div>
            )}

            <div className="flex gap-2 pt-2">
              <Link
                href="/briefings"
                onClick={() => setSummaryOpen(false)}
                className="inline-flex min-h-11 flex-1 items-center justify-center rounded-full border border-border bg-surface px-4 text-xs font-medium text-foreground hover:bg-surface-subtle"
              >
                Buka Rekap Lengkap
              </Link>
              <Link
                href="/assistant"
                onClick={() => setSummaryOpen(false)}
                className="inline-flex min-h-11 flex-1 items-center justify-center rounded-full bg-primary px-4 text-xs font-medium text-primary-foreground hover:opacity-90"
              >
                Tanya JAWIR
              </Link>
            </div>
          </div>
        </SheetContent>
      </Sheet>

      {/* Bottom Sheet: Daftar Pesan Masuk */}
      <Sheet open={messagesOpen} onOpenChange={setMessagesOpen}>
        <SheetContent
          side="bottom"
          className="max-h-[85dvh] overflow-y-auto rounded-t-2xl px-4 pb-8 pt-6 sm:mx-auto sm:max-w-xl"
        >
          <SheetHeader className="text-left">
            <SheetTitle>Pesan Masuk ({unreadEmailCount} belum dibaca)</SheetTitle>
            <SheetDescription>
              Ringkasan pesan penting yang tersinkronisasi.
            </SheetDescription>
          </SheetHeader>

          <div className="mt-4 space-y-2.5">
            {importantEmails.length === 0 ? (
              <p className="rounded-xl border border-border bg-surface-subtle p-4 text-xs text-muted-foreground">
                Tidak ada pesan penting saat ini.
              </p>
            ) : (
              importantEmails.map((msg) => (
                <div
                  key={msg.messageId}
                  className="flex flex-col gap-2 rounded-xl border border-border bg-surface p-3.5"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <p className="truncate text-xs font-semibold text-foreground">
                        {msg.subject}
                      </p>
                      <p className="truncate text-[11px] text-muted-foreground">
                        {msg.sender} · {msg.timestamp}
                      </p>
                    </div>
                    {msg.isUnread && (
                      <span className="shrink-0 rounded-full bg-secondary px-2 py-0.5 text-[10px] font-medium text-primary">
                        Baru
                      </span>
                    )}
                  </div>
                  <div className="flex items-center gap-2">
                    <Button
                      type="button"
                      size="sm"
                      variant="outline"
                      disabled={emailDetailLoading}
                      onClick={() => handleOpenEmailDetail(msg.messageId)}
                      className="h-8 text-xs"
                    >
                      {emailDetailLoading ? "Memuat..." : "Pratinjau"}
                    </Button>
                    <a
                      href={msg.webUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex h-8 items-center gap-1 rounded-md px-2.5 text-xs font-medium text-primary hover:underline"
                    >
                      <span>Buka Gmail</span>
                      <ExternalLink className="size-3" aria-hidden="true" />
                    </a>
                  </div>
                </div>
              ))
            )}

            <Link
              href="/activity"
              onClick={() => setMessagesOpen(false)}
              className="mt-2 inline-flex min-h-11 w-full items-center justify-center rounded-full border border-border bg-surface px-4 text-xs font-medium text-foreground hover:bg-surface-subtle"
            >
              Lihat Semua di Aktivitas
            </Link>
          </div>
        </SheetContent>
      </Sheet>

      {/* Dialog Pratinjau Email */}
      <Dialog
        open={Boolean(emailDetail)}
        onOpenChange={(open) => {
          if (!open) setEmailDetail(null);
        }}
      >
        <DialogContent>
          <DialogHeader>
            <DialogTitle className="text-base">
              {emailDetail?.subject}
            </DialogTitle>
            <DialogDescription>{emailDetail?.sender}</DialogDescription>
          </DialogHeader>
          <p className="text-sm leading-relaxed text-foreground/90">
            {emailDetail?.snippet}
          </p>
          {emailDetail?.webUrl && (
            <a
              href={emailDetail.webUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex min-h-10 items-center justify-center gap-1.5 rounded-full bg-primary px-4 text-xs font-medium text-primary-foreground"
            >
              <span>Buka di Gmail</span>
              <ExternalLink className="size-3.5" aria-hidden="true" />
            </a>
          )}
        </DialogContent>
      </Dialog>

      {/* Bottom Sheet: Tambah Tugas Lengkap (+ Proyek & Google Calendar) */}
      <Sheet open={quickTaskOpen} onOpenChange={setQuickTaskOpen}>
        <SheetContent
          side="bottom"
          className="max-h-[90dvh] overflow-y-auto rounded-t-2xl px-4 pb-8 pt-6 sm:mx-auto sm:max-w-lg"
        >
          <SheetHeader className="text-left">
            <SheetTitle>Tambah Tugas</SheetTitle>
            <SheetDescription>
              Hubungkan dengan proyek atau jadwalkan ke Google Calendar.
            </SheetDescription>
          </SheetHeader>
          <form
            onSubmit={async (e) => {
              e.preventDefault();
              if (!qtTitle.trim() || quickSaving) return;
              setQuickSaving(true);
              setQtNotice(null);
              const res = await createTaskAction({
                title: qtTitle.trim(),
                projectId: qtProjectId || null,
                scheduledDate: qtDate,
                isPriority: qtPriority,
                dueAt: qtDueAt ? new Date(`${qtDueAt}:00+07:00`).toISOString() : null,
                reminderAt: qtReminderAt
                  ? new Date(`${qtReminderAt}:00+07:00`).toISOString()
                  : null,
              });
              if (!res.ok) {
                setQuickSaving(false);
                setQtNotice(res.error);
                return;
              }
              if (qtAddCal && googleCalendarConnected) {
                const calRes = await scheduleTaskToCalendarAction({
                  taskId: res.data.id,
                  date: qtDate,
                  startTime: qtCalStart,
                  endTime: qtCalEnd,
                  reminderMinutes: 30,
                });
                if (!calRes.ok) {
                  setQuickSaving(false);
                  setQtNotice(
                    `Tugas disimpan, tetapi gagal ke Google Calendar: ${calRes.error}`
                  );
                  return;
                }
              }
              setQuickSaving(false);
              setQtTitle("");
              setQtDueAt("");
              setQtReminderAt("");
              setQtAddCal(false);
              setQuickTaskOpen(false);
            }}
            className="mt-4 space-y-3"
          >
            {qtNotice && (
              <p className="rounded-lg border border-destructive/40 bg-destructive/5 px-3 py-2 text-xs text-destructive">
                {qtNotice}
              </p>
            )}
            <div>
              <label className="mb-1 block text-xs font-medium">Nama Tugas</label>
              <Input
                required
                value={qtTitle}
                onChange={(e) => setQtTitle(e.target.value)}
                placeholder="Contoh: Review desain landing page"
              />
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="mb-1 block text-xs font-medium">Proyek (Opsional)</label>
                <select
                  value={qtProjectId}
                  onChange={(e) => setQtProjectId(e.target.value)}
                  className="h-10 w-full rounded-lg border border-border bg-background px-2 text-xs"
                >
                  <option value="">Tanpa proyek</option>
                  {projects.map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.name}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="mb-1 block text-xs font-medium">Tanggal</label>
                <Input
                  type="date"
                  value={qtDate}
                  onChange={(e) => setQtDate(e.target.value)}
                />
              </div>
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="mb-1 block text-xs font-medium">Deadline (Opsional)</label>
                <Input
                  type="datetime-local"
                  value={qtDueAt}
                  onChange={(e) => setQtDueAt(e.target.value)}
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-medium">Pengingat (Opsional)</label>
                <Input
                  type="datetime-local"
                  value={qtReminderAt}
                  onChange={(e) => setQtReminderAt(e.target.value)}
                />
              </div>
            </div>
            <label className="flex items-center gap-2 text-xs font-medium">
              <input
                type="checkbox"
                checked={qtPriority}
                onChange={(e) => setQtPriority(e.target.checked)}
                className="size-4 accent-primary"
              />
              Tandai sebagai prioritas
            </label>
            {googleCalendarConnected && (
              <div className="space-y-2 rounded-lg border border-border bg-surface-subtle p-3">
                <label className="flex items-center gap-2 text-xs font-medium">
                  <input
                    type="checkbox"
                    checked={qtAddCal}
                    onChange={(e) => setQtAddCal(e.target.checked)}
                    className="size-4 accent-primary"
                  />
                  Jadwalkan ke Google Calendar
                </label>
                {qtAddCal && (
                  <div className="grid grid-cols-2 gap-2 pt-1">
                    <Input
                      type="time"
                      value={qtCalStart}
                      onChange={(e) => setQtCalStart(e.target.value)}
                    />
                    <Input
                      type="time"
                      value={qtCalEnd}
                      onChange={(e) => setQtCalEnd(e.target.value)}
                    />
                  </div>
                )}
              </div>
            )}
            <div className="flex justify-end gap-2 pt-2">
              <Button type="button" variant="outline" onClick={() => setQuickTaskOpen(false)}>
                Batal
              </Button>
              <Button type="submit" disabled={quickSaving} className="bg-primary text-primary-foreground">
                {quickSaving ? "Menyimpan..." : "Simpan Tugas"}
              </Button>
            </div>
          </form>
        </SheetContent>
      </Sheet>

      {/* Bottom Sheet: Tambah Proyek */}
      <Sheet open={quickProjOpen} onOpenChange={setQuickProjOpen}>
        <SheetContent
          side="bottom"
          className="max-h-[85dvh] overflow-y-auto rounded-t-2xl px-4 pb-8 pt-6 sm:mx-auto sm:max-w-lg"
        >
          <SheetHeader className="text-left">
            <SheetTitle>Tambah Proyek</SheetTitle>
            <SheetDescription>Buat ruang kerja proyek baru.</SheetDescription>
          </SheetHeader>
          <form
            onSubmit={async (e) => {
              e.preventDefault();
              if (!qpName.trim() || quickSaving) return;
              setQuickSaving(true);
              const res = await createProjectAction({
                name: qpName.trim(),
                summary: qpSummary.trim(),
                status: "Active",
              });
              setQuickSaving(false);
              if (res.ok) {
                setQpName("");
                setQpSummary("");
                setQuickProjOpen(false);
              }
            }}
            className="mt-4 space-y-3"
          >
            <Input
              required
              value={qpName}
              onChange={(e) => setQpName(e.target.value)}
              placeholder="Nama proyek (mis. SEVA, Tugas Akhir)"
            />
            <textarea
              rows={2}
              value={qpSummary}
              onChange={(e) => setQpSummary(e.target.value)}
              placeholder="Deskripsi singkat..."
              className="w-full rounded-lg border border-border bg-background px-3 py-2 text-sm"
            />
            <div className="flex justify-end gap-2">
              <Button type="button" variant="outline" onClick={() => setQuickProjOpen(false)}>
                Batal
              </Button>
              <Button type="submit" disabled={quickSaving} className="bg-primary text-primary-foreground">
                Simpan Proyek
              </Button>
            </div>
          </form>
        </SheetContent>
      </Sheet>

      {/* Bottom Sheet: Simpan Ingatan (+ Opsional Proyek) */}
      <Sheet open={quickMemOpen} onOpenChange={setQuickMemOpen}>
        <SheetContent
          side="bottom"
          className="max-h-[85dvh] overflow-y-auto rounded-t-2xl px-4 pb-8 pt-6 sm:mx-auto sm:max-w-lg"
        >
          <SheetHeader className="text-left">
            <SheetTitle>Simpan Ingatan</SheetTitle>
            <SheetDescription>Simpan sebagai ingatan global atau khusus proyek.</SheetDescription>
          </SheetHeader>
          <form
            onSubmit={async (e) => {
              e.preventDefault();
              if (!qmTitle.trim() || !qmContent.trim() || quickSaving) return;
              setQuickSaving(true);
              const res = await createMemoryAction({
                title: qmTitle.trim(),
                content: qmContent.trim(),
                projectId: qmProjectId || null,
                source: "Quick Capture",
              });
              setQuickSaving(false);
              if (res.ok) {
                setQmTitle("");
                setQmContent("");
                setQmProjectId("");
                setQuickMemOpen(false);
              }
            }}
            className="mt-4 space-y-3"
          >
            <Input
              required
              value={qmTitle}
              onChange={(e) => setQmTitle(e.target.value)}
              placeholder="Judul ingatan..."
            />
            <select
              value={qmProjectId}
              onChange={(e) => setQmProjectId(e.target.value)}
              className="h-10 w-full rounded-lg border border-border bg-background px-2.5 text-sm"
            >
              <option value="">Ingatan Global (Umum)</option>
              {projects.map((p) => (
                <option key={p.id} value={p.id}>
                  Proyek: {p.name}
                </option>
              ))}
            </select>
            <textarea
              rows={3}
              required
              value={qmContent}
              onChange={(e) => setQmContent(e.target.value)}
              placeholder="Isi catatan, preferensi, atau keputusan..."
              className="w-full rounded-lg border border-border bg-background px-3 py-2 text-sm"
            />
            <div className="flex justify-end gap-2">
              <Button type="button" variant="outline" onClick={() => setQuickMemOpen(false)}>
                Batal
              </Button>
              <Button type="submit" disabled={quickSaving} className="bg-primary text-primary-foreground">
                Simpan Ingatan
              </Button>
            </div>
          </form>
        </SheetContent>
      </Sheet>
    </PageContainer>
  );
}
