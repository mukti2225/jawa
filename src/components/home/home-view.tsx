"use client";

import * as React from "react";
import Link from "next/link";
import {
  ArrowRight,
  ArrowUpRight,
  Bell,
  Bookmark,
  BookmarkPlus,
  Calendar,
  CalendarPlus,
  Check,
  CircleHelp,
  ClipboardList,
  ExternalLink,
  FolderPlus,
  GitCommitHorizontal,
  ListPlus,
  Mail,
  Plus,
  Sparkles,
} from "lucide-react";
import { PageContainer } from "@/components/layout/page-container";
import { OnboardingCard } from "@/components/guide/onboarding-card";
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
import { ID_TERMS } from "@/lib/i18n/id";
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
  timeLabel: string | null;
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
  todayCalendarEvents: HomeCalendarSignal[];
  insights: HomeInsightItem[];
  lastCheckAt: string | null;
  persistedBriefings: HomePersistedBriefing[];
  recommendations: HomeRecommendationItem[];
  pendingProposals: HomeActionProposalItem[];
  activeGoals: HomeGoalItem[];
}

const quickActionClass = "group flex min-h-[74px] min-w-0 flex-col items-center justify-center gap-1.5 rounded-2xl px-1 py-2 text-center text-xs font-medium text-foreground transition-colors hover:bg-muted focus-visible:outline-2 focus-visible:outline-ring";
const quickActionIconClass = "grid size-10 place-items-center rounded-[15px] bg-secondary text-primary transition-colors group-hover:bg-primary group-hover:text-primary-foreground";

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
  todayCalendarEvents,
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
  const ownerInitials =
    ownerName
      .trim()
      .split(/\s+/)
      .slice(0, 2)
      .map((p) => p[0] ?? "")
      .join("")
      .toUpperCase() || "RM";

  const latestRecap = persistedBriefings[0] ?? null;
  const fullSummaryContent =
    latestRecap?.aiSummary ??
    latestRecap?.deterministicSummary ??
    briefing.summary;

  const notificationBadgeCount =
    attentionItems.length + pendingProposals.length;
  const copy = ID_TERMS.home;
  const visibleTasks = localTodayTasks.filter((task) => task.status !== "cancelled").slice(0, 3);

  return (
    <PageContainer size="wide" className="space-y-4 pb-32 md:space-y-6 md:pb-12">
      <header className="flex items-center justify-between gap-3 pb-1">
        <div className="flex min-w-0 items-center gap-3">
          <div aria-hidden="true" className="grid size-11 shrink-0 place-items-center rounded-2xl border border-border bg-secondary text-sm font-semibold text-secondary-foreground">
            {ownerInitials}
          </div>
          <div className="min-w-0">
            <p className="text-xs text-muted-foreground">{dateLabel}</p>
            <h1 className="mt-0.5 text-xl leading-tight font-semibold tracking-tight text-foreground sm:text-2xl">
              {greeting}, {ownerName}
            </h1>
          </div>
        </div>
        <div className="flex shrink-0 items-center gap-2 md:hidden">
          <Link
            href="/guide"
            aria-label="Panduan penggunaan JAWIR"
            className="grid size-11 place-items-center rounded-full border border-border bg-surface text-foreground hover:bg-muted focus-visible:outline-2 focus-visible:outline-ring"
          >
            <CircleHelp className="size-5" aria-hidden="true" />
          </Link>
          <Link
            href="/notifications"
            aria-label={
              notificationBadgeCount > 0
                ? `Notifikasi, ${notificationBadgeCount} perlu perhatian`
                : "Notifikasi"
            }
            className="relative grid size-11 shrink-0 place-items-center rounded-full border border-border bg-surface text-foreground hover:bg-muted focus-visible:outline-2 focus-visible:outline-ring"
          >
            <Bell className="size-5" aria-hidden="true" />
            {notificationBadgeCount > 0 && (
              <span aria-hidden="true" className="absolute -top-1 -right-1 rounded-full bg-primary px-1.5 py-0.5 text-xs font-medium text-primary-foreground tabular-nums">
                {notificationBadgeCount > 99 ? "99+" : notificationBadgeCount}
              </span>
            )}
          </Link>
        </div>
        <Link
          href="/assistant"
          className="hidden min-h-11 shrink-0 items-center gap-2 rounded-xl border border-border px-4 text-sm font-medium text-primary hover:bg-muted focus-visible:outline-2 focus-visible:outline-ring md:inline-flex"
        >
          <Sparkles className="size-4" aria-hidden="true" />
          Tanya JAWIR
        </Link>
      </header>

      <OnboardingCard />

      <section
        aria-labelledby="home-summary"
        className="relative isolate overflow-hidden rounded-[28px] bg-primary bg-linear-to-br from-primary to-primary/80 p-5 text-primary-foreground shadow-sm sm:p-6"
      >
        <div aria-hidden="true" className="pointer-events-none absolute -top-14 -right-14 -z-10 size-56 rounded-full border border-primary-foreground/10 shadow-[0_0_0_24px] shadow-primary-foreground/5" />

        <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1">
          <div className="flex min-h-11 items-center gap-2.5">
            <span className="grid size-9 shrink-0 place-items-center rounded-xl bg-primary-foreground/12">
              <Sparkles className="size-4" aria-hidden="true" />
            </span>
            <h2 id="home-summary" className="text-sm font-semibold">{copy.summary}</h2>
          </div>
          {notificationBadgeCount > 0 && (
            <Link
              href="/notifications"
              className="inline-flex min-h-11 items-center gap-1 rounded-full px-2 text-xs font-medium hover:bg-primary-foreground/10 focus-visible:outline-2 focus-visible:outline-primary-foreground"
            >
              {notificationBadgeCount} perlu perhatian
              <ArrowUpRight className="size-3.5" aria-hidden="true" />
            </Link>
          )}
        </div>

        <p className="mt-3 max-w-xl text-2xl leading-tight font-semibold tracking-tight text-pretty sm:text-3xl">
          {briefing.headline}
        </p>

        <div className="mt-4 flex flex-wrap items-center gap-x-3 gap-y-1">
          <button
            type="button"
            aria-haspopup="dialog"
            onClick={() => setSummaryOpen(true)}
            className="inline-flex min-h-11 items-center gap-2 rounded-full bg-primary-foreground px-4 text-sm font-medium text-primary hover:opacity-90 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary-foreground"
          >
            {copy.openSummary}
            <ArrowRight className="size-4" aria-hidden="true" />
          </button>
          <Link
            href="/productivity"
            className="inline-flex min-h-11 items-center gap-1.5 rounded-full px-2 text-sm font-medium hover:bg-primary-foreground/10 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary-foreground"
          >
            {ID_TERMS.productivity.title}
            <ArrowUpRight className="size-3.5" aria-hidden="true" />
          </Link>
        </div>
      </section>

      <div role="group" aria-label="Aksi cepat" className="grid grid-cols-4 gap-1 rounded-[24px] border border-border bg-surface p-1.5 shadow-sm sm:gap-3">
        <button
          type="button"
          aria-haspopup="dialog"
          onClick={() => {
            setQtNotice(null);
            setQuickTaskOpen(true);
          }}
          className={quickActionClass}
        >
          <span className={quickActionIconClass}><ListPlus className="size-[19px]" aria-hidden="true" /></span>
          Tugas
        </button>
        <Link href="/agenda?new=1" className={quickActionClass}>
          <span className={quickActionIconClass}><CalendarPlus className="size-[19px]" aria-hidden="true" /></span>
          Agenda
        </Link>
        <button type="button" aria-haspopup="dialog" onClick={() => setQuickProjOpen(true)} className={quickActionClass}>
          <span className={quickActionIconClass}><FolderPlus className="size-[19px]" aria-hidden="true" /></span>
          Proyek
        </button>
        <button type="button" aria-haspopup="dialog" onClick={() => setQuickMemOpen(true)} className={quickActionClass}>
          <span className={quickActionIconClass}><BookmarkPlus className="size-[19px]" aria-hidden="true" /></span>
          Ingatan
        </button>
      </div>

      <div className="grid min-w-0 items-start gap-4 md:grid-cols-2">
        <section aria-labelledby="home-agenda" className="min-w-0 space-y-2 rounded-[24px] border border-border bg-surface px-4 py-3.5 shadow-sm sm:px-5">
          <div className="flex items-center justify-between gap-2">
            <div className="flex min-w-0 items-center gap-2.5">
              <span className="grid size-8 shrink-0 place-items-center rounded-xl bg-secondary text-primary"><Calendar className="size-4" aria-hidden="true" /></span>
              <h2 id="home-agenda" className="text-base font-semibold text-foreground">{copy.agenda}</h2>
            </div>
            <Link
              href="/agenda?new=1"
              aria-label={copy.addAgenda}
              className="grid size-11 shrink-0 place-items-center rounded-xl border border-border bg-surface-subtle text-primary hover:bg-muted focus-visible:outline-2 focus-visible:outline-ring"
            >
              <Plus className="size-4" aria-hidden="true" />
            </Link>
          </div>
          {todayCalendarEvents.length > 0 ? (
            <>
              <ul className="divide-y divide-border">
                {todayCalendarEvents.map((agenda) => (
                  <li key={agenda.id} className="grid grid-cols-[5.75rem_minmax(0,1fr)] items-center gap-3 py-2.5">
                    <span className="w-fit rounded-lg bg-secondary px-2 py-1 text-xs font-medium tabular-nums text-secondary-foreground">{agenda.timeLabel ?? copy.allDay}</span>
                    <span className="text-sm leading-snug font-medium wrap-break-word text-foreground">{agenda.title}</span>
                  </li>
                ))}
              </ul>
              <p className="text-xs text-muted-foreground">{copy.agendaSource}</p>
            </>
          ) : (
            <p className="rounded-xl bg-surface-subtle p-3 text-sm text-muted-foreground">
              {googleCalendarConnected ? copy.emptyAgenda : copy.calendarDisconnected}
            </p>
          )}
          <Link
            href="/agenda"
            className="inline-flex min-h-11 items-center gap-2 rounded-lg text-sm font-medium text-primary hover:underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
          >
            {copy.openAgenda}
            <ArrowUpRight className="size-4" aria-hidden="true" />
          </Link>
        </section>

        <section aria-labelledby="home-tasks" className="min-w-0 space-y-2 rounded-[24px] border border-border bg-surface px-4 py-3.5 shadow-sm sm:px-5">
          <div className="flex items-center justify-between gap-2">
            <div className="flex min-w-0 items-center gap-2.5">
              <span className="grid size-8 shrink-0 place-items-center rounded-xl bg-secondary text-primary"><ClipboardList className="size-4" aria-hidden="true" /></span>
              <h2 id="home-tasks" className="text-base font-semibold text-foreground">{copy.tasks}</h2>
            </div>
            <Link
              href="/tasks"
              className="inline-flex min-h-11 shrink-0 items-center gap-1 rounded-lg text-sm font-medium text-primary hover:underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
            >
              {copy.openTasks}
              <ArrowUpRight className="size-3.5" aria-hidden="true" />
            </Link>
          </div>
          {localProgress.total > 0 && (
            <div className="space-y-2">
              <p className="text-sm tabular-nums text-muted-foreground">
                {copy.taskProgress(localProgress.completed, localProgress.total)}
              </p>
              <div aria-hidden="true" className="h-2 overflow-hidden rounded-full bg-muted">
                <div className="h-full rounded-full bg-primary motion-safe:transition-all" style={{ width: `${localProgress.percent}%` }} />
              </div>
            </div>
          )}

          {visibleTasks.length > 0 ? (
            <ul className="divide-y divide-border">
              {visibleTasks.map((task) => (
                <li key={task.id}>
                  <button
                    type="button"
                    aria-pressed={task.completed}
                    disabled={togglingId === task.id}
                    onClick={() => handleToggleTodayTask(task.id)}
                    className="flex min-h-11 w-full min-w-0 items-center gap-3 rounded-lg px-1 py-2 text-left hover:bg-surface-subtle focus-visible:outline-2 focus-visible:outline-ring"
                  >
                    <span
                      aria-hidden="true"
                      className={cn(
                        "grid size-5 shrink-0 place-items-center rounded border",
                        task.completed ? "border-primary bg-primary text-primary-foreground" : "border-border bg-background"
                      )}
                    >
                      {task.completed && <Check className="size-3" />}
                    </span>
                    <span className="min-w-0">
                      <span className={cn("block text-sm leading-snug wrap-break-word", task.completed ? "text-muted-foreground line-through" : "font-medium text-foreground")}>
                        {task.title}
                      </span>
                      {(task.projectName || task.dueLabel) && (
                        <span className="mt-0.5 flex flex-wrap gap-x-2 text-xs text-muted-foreground">
                          {task.projectName && <span className="wrap-break-word">{task.projectName}</span>}
                          {task.dueLabel && <span>{task.dueLabel}</span>}
                        </span>
                      )}
                    </span>
                  </button>
                </li>
              ))}
            </ul>
          ) : (
            <p className="rounded-xl bg-surface-subtle px-3 py-2.5 text-sm text-muted-foreground">{copy.emptyTasks}</p>
          )}

          <form
            onSubmit={handleQuickAddSubmit}
            className="flex items-center gap-2"
          >
            <Input
              value={quickInput}
              onChange={(e) => setQuickInput(e.target.value)}
              placeholder={copy.quickTask}
              aria-label={copy.quickTask}
              disabled={quickSaving}
              className="h-11 min-w-0 flex-1 bg-surface-subtle text-base"
            />
            <Button
              type="submit"
              size="icon"
              disabled={quickSaving || !quickInput.trim()}
              aria-label="Tambah tugas"
              className="size-11 shrink-0 rounded-xl bg-primary text-primary-foreground hover:opacity-90"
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

          {carryoverTasksCount > 0 && (
            <Link
              href="/tasks"
              className="flex min-h-11 items-center justify-between gap-2 rounded-xl border border-border bg-surface-subtle px-3 py-2 text-xs text-muted-foreground transition-colors hover:text-foreground focus-visible:outline-2 focus-visible:outline-ring"
            >
              <span>
                {carryoverTasksCount} tugas tertunda dari hari sebelumnya
              </span>
              <span className="font-medium text-primary">Kelola</span>
            </Link>
          )}
        </section>
      </div>

      {/* Unified Quick Action Pills */}
      <section aria-label="Fokus hari ini" className="flex flex-col gap-3">
        <div className="flex items-center justify-between">
          <h2 className="text-base font-semibold text-foreground">
            Fokus Hari Ini
          </h2>
          <Link
            href="/activity"
            className="-my-3 inline-flex min-h-11 items-center px-1 text-xs font-medium text-muted-foreground transition-colors hover:text-primary"
          >
            Lihat Semua
          </Link>
        </div>

        <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 [&>*:last-child:nth-child(odd)]:col-span-2 sm:[&>*:last-child:nth-child(odd)]:col-span-1">
          {/* Card 1: Pesan */}
          <button
            type="button"
            onClick={() => setMessagesOpen(true)}
            className="flex flex-col justify-between gap-4 rounded-2xl border border-border bg-surface p-4 text-left transition-colors hover:bg-surface-subtle"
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
            className="flex flex-col justify-between gap-4 rounded-2xl border border-border bg-surface p-4 transition-colors hover:bg-surface-subtle"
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

          {/* Card 4: Ingatan */}
          <Link
            href="/memory"
            className="flex flex-col justify-between gap-4 rounded-2xl border border-border bg-surface p-4 transition-colors hover:bg-surface-subtle"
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
            className="-my-3 inline-flex min-h-11 items-center px-1 text-xs font-medium text-muted-foreground transition-colors hover:text-primary"
          >
            Riwayat
          </Link>
        </div>

        <Link
          href="/briefings"
          className="flex items-center gap-3.5 rounded-2xl border border-border bg-surface p-4 transition-colors hover:bg-surface-subtle"
        >
          <div className="flex size-12 shrink-0 items-center justify-center rounded-lg bg-secondary text-primary">
            <Sparkles className="size-5" aria-hidden="true" />
          </div>
          <div className="flex min-w-0 flex-1 flex-col gap-0.5">
            <div className="flex items-center justify-between gap-2">
              <span className="line-clamp-2 text-sm font-medium text-foreground">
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
                : "Dari aturan"}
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
