"use client";

import { useState, useTransition } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  AlertCircle,
  ArrowLeft,
  ArrowUpRight,
  BarChart3,
  CalendarDays,
  CheckCircle2,
  Clock,
  FolderKanban,
  Lightbulb,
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
import { createMemoryAction } from "@/lib/workspace/actions";
import type {
  AnalyticsPeriod,
  AnalyticsTaskListItem,
  ProductivityAnalyticsResult,
} from "@/core/analytics/productivity-pure";

type StatKey = "completed" | "delayed" | "overdue" | "projects";

function formatDue(iso: string | null): string | null {
  if (!iso) return null;
  return (
    new Intl.DateTimeFormat("id-ID", {
      timeZone: "Asia/Jakarta",
      day: "numeric",
      month: "short",
      hour: "2-digit",
      minute: "2-digit",
      hour12: false,
    }).format(new Date(iso)) + " WIB"
  );
}

export function ProductivityView({
  analytics,
  period,
  offset,
}: {
  analytics: ProductivityAnalyticsResult;
  period: AnalyticsPeriod;
  offset: 0 | -1;
}) {
  const router = useRouter();
  const [isPending, startTransition] = useTransition();
  const [openStat, setOpenStat] = useState<StatKey | null>(null);
  const [insightsOpen, setInsightsOpen] = useState(false);
  const [memoryDraft, setMemoryDraft] = useState(
    analytics.memoryPatternCandidate?.content ?? ""
  );
  const [memoryDismissed, setMemoryDismissed] = useState(false);
  const [memoryStatus, setMemoryStatus] = useState<string | null>(null);

  const navigate = (nextPeriod: AnalyticsPeriod, nextOffset: 0 | -1) => {
    startTransition(() => {
      router.push(`/productivity?period=${nextPeriod}&offset=${nextOffset}`);
    });
  };

  const { summary, completionSeries, projectDistribution, insights } = analytics;
  const maxCompleted = Math.max(1, ...completionSeries.map((p) => p.completedCount));
  const hasCompletions = completionSeries.some((point) => point.completedCount > 0);
  const { planningAccuracy } = analytics;
  const copy = ID_TERMS.productivity;

  const statCards: {
    key: StatKey;
    label: string;
    value: number;
    icon: typeof CheckCircle2;
  }[] = [
    { key: "completed", label: "Selesai", value: summary.completedTasks, icon: CheckCircle2 },
    { key: "delayed", label: "Tertunda", value: summary.delayedTasks, icon: Clock },
    { key: "overdue", label: "Lewat tenggat", value: summary.overdueTasks, icon: AlertCircle },
    { key: "projects", label: "Proyek aktif", value: summary.activeProjectsCount, icon: FolderKanban },
  ];

  const statLists: Record<Exclude<StatKey, "projects">, AnalyticsTaskListItem[]> = {
    completed: analytics.taskLists.completed,
    delayed: analytics.taskLists.delayed,
    overdue: analytics.taskLists.overdue,
  };

  const statTitles: Record<StatKey, string> = {
    completed: "Tugas selesai",
    delayed: "Tugas tertunda",
    overdue: "Tugas lewat tenggat",
    projects: "Proyek aktif",
  };

  const statDefinitions: Record<StatKey, string> = {
    completed:
      "Tugas dengan status selesai yang waktu penyelesaiannya (completedAt, Asia/Jakarta) berada di periode ini.",
    delayed:
      "Tugas belum selesai yang dijadwalkan sebelum hari ini.",
    overdue:
      "Tugas belum selesai yang tenggatnya sudah lewat.",
    projects: "Proyek dengan status aktif.",
  };

  const handleSaveMemory = () => {
    const candidate = analytics.memoryPatternCandidate;
    if (!candidate || !memoryDraft.trim()) return;
    setMemoryStatus(null);
    startTransition(async () => {
      const res = await createMemoryAction({
        title: candidate.title,
        content: memoryDraft.trim(),
        tags: ["pola-kerja"],
        memoryType: "procedural",
      });
      if (res.ok) {
        setMemoryStatus("Pola kerja disimpan ke Ingatan.");
        setMemoryDismissed(true);
      } else {
        setMemoryStatus(res.error);
      }
    });
  };

  return (
    <PageContainer size="wide" className="space-y-5 sm:space-y-6">
      <header className="space-y-4">
        <div className="flex items-center gap-3">
          <Link
            href="/"
            aria-label={copy.back}
            className="grid size-11 shrink-0 place-items-center rounded-full border border-border bg-surface text-foreground hover:bg-muted focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
          >
            <ArrowLeft aria-hidden="true" className="size-4" />
          </Link>
          <div className="min-w-0">
            <h1 className="text-2xl font-semibold tracking-tight text-foreground sm:text-3xl">{copy.title}</h1>
            <p className="mt-0.5 text-sm text-muted-foreground">{analytics.bounds.labelJakarta}</p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div
            role="group"
            aria-label={copy.periodLabel}
            className="grid w-full grid-cols-3 gap-1 rounded-xl border border-border bg-surface-subtle p-1 sm:w-auto"
          >
            {(["today", "weekly", "monthly"] as const).map((option) => (
              <button
                key={option}
                type="button"
                aria-pressed={period === option}
                disabled={isPending}
                onClick={() => navigate(option, option === "today" ? 0 : offset)}
                className={cn(
                  "min-h-11 rounded-lg px-3 text-sm font-medium transition-colors focus-visible:outline-2 focus-visible:outline-ring",
                  period === option
                    ? "bg-primary text-primary-foreground"
                    : "text-muted-foreground hover:bg-muted hover:text-foreground"
                )}
              >
                {copy.periods[option]}
              </button>
            ))}
          </div>
          {period !== "today" && (
            <select
              aria-label={copy.rangeLabel}
              value={offset}
              disabled={isPending}
              onChange={(event) => navigate(period, event.target.value === "-1" ? -1 : 0)}
              className="h-11 w-full rounded-xl border border-border bg-surface px-3 py-2 text-sm text-foreground focus-visible:outline-2 focus-visible:outline-ring sm:w-auto"
            >
              <option value={0}>{copy.currentPeriod}</option>
              <option value={-1}>{copy.previousPeriod}</option>
            </select>
          )}
        </div>
      </header>
      <PageHint feature="productivity" />

      <div aria-busy={isPending} className="grid min-w-0 gap-3 md:grid-cols-[minmax(0,1fr)_minmax(0,1fr)]">
        <section
          aria-labelledby="productivity-completion"
          className="flex flex-col justify-between gap-5 rounded-2xl bg-primary p-5 text-primary-foreground sm:p-6"
        >
          <div>
            <div className="mb-3 flex items-center gap-2">
              <BarChart3 aria-hidden="true" className="size-4" />
              <h2 id="productivity-completion" className="text-sm font-semibold">{copy.completion}</h2>
            </div>
            <div className="text-4xl font-semibold leading-none tracking-tight tabular-nums sm:text-5xl">{summary.completionRate}%</div>
            <p className="mt-2 text-sm tabular-nums">
              {copy.completedCount(summary.completedTasks, summary.totalTasks)}
            </p>
          </div>
          <div className="space-y-2">
            <div aria-hidden="true" className="h-2 overflow-hidden rounded-full bg-primary-foreground/20">
              <div
                className="h-full rounded-full bg-primary-foreground"
                style={{ width: `${summary.completionRate}%` }}
              />
            </div>
            {analytics.hasHistoricalData ? (
              <p className="text-xs">{copy.completionComparison(summary.completionDelta)}</p>
            ) : analytics.limitationsNotice && (
              <p className="text-xs leading-relaxed">{analytics.limitationsNotice}</p>
            )}
          </div>
        </section>

        <section
          aria-labelledby="productivity-plan"
          className="space-y-3 rounded-2xl border border-border bg-surface p-5 sm:p-6"
        >
          <div className="flex items-center gap-2 text-primary">
            <CalendarDays aria-hidden="true" className="size-4" />
            <h2 id="productivity-plan" className="text-sm font-semibold text-foreground">{copy.planToday}</h2>
          </div>
          <dl className="grid grid-cols-2 gap-4">
            <div>
              <dt className="text-xs text-muted-foreground">{copy.estimatedWorkload}</dt>
              <dd className="mt-1 text-xl font-semibold tabular-nums text-foreground">
                {planningAccuracy.estimatedWorkloadMinutes} <span className="text-sm font-medium">{copy.minutes}</span>
              </dd>
            </div>
            <div>
              <dt className="text-xs text-muted-foreground">{copy.availableTime}</dt>
              <dd className="mt-1 text-xl font-semibold tabular-nums text-foreground">
                {planningAccuracy.availableWorkMinutes} <span className="text-sm font-medium">{copy.minutes}</span>
              </dd>
            </div>
          </dl>
          <p className="text-xs leading-relaxed text-muted-foreground">
            {ID_TERMS.productivityCalendar[planningAccuracy.calendarSource]}
          </p>
          <Link
            href="/planner"
            className="inline-flex min-h-11 items-center gap-2 rounded-lg text-sm font-medium text-primary hover:underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
          >
            {copy.openPlan}
            <ArrowUpRight aria-hidden="true" className="size-4" />
          </Link>
        </section>
      </div>

      {/* Statistics Grid */}
      <section aria-label="Statistik" className="grid grid-cols-2 gap-3 md:grid-cols-4">
        {statCards.map((card) => {
          const Icon = card.icon;
          return (
            <button
              key={card.key}
              type="button"
              onClick={() =>
                card.key === "projects" ? router.push("/projects") : setOpenStat(card.key)
              }
              className="flex min-h-24 flex-col gap-2 rounded-2xl border border-border bg-surface p-3.5 text-left transition-colors hover:bg-surface-subtle focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
            >
              <div className="flex w-full items-start justify-between">
                <span className="flex size-8 items-center justify-center rounded-full bg-secondary text-secondary-foreground">
                  <Icon aria-hidden="true" className="size-4" />
                </span>
                <ArrowUpRight aria-hidden="true" className="size-4 text-muted-foreground" />
              </div>
              <div>
                <div className="text-2xl font-semibold leading-none tabular-nums text-foreground">
                  {card.value}
                </div>
                <div className="mt-1 text-sm text-muted-foreground">{card.label}</div>
              </div>
            </button>
          );
        })}
      </section>

      <div className="grid min-w-0 gap-3 lg:grid-cols-[minmax(0,1.25fr)_minmax(0,1fr)]">
        <section
          aria-labelledby="productivity-chart"
          className="min-w-0 space-y-4 rounded-2xl border border-border bg-surface p-4 sm:p-5"
        >
          <h2 id="productivity-chart" className="text-base font-semibold text-foreground">{copy.dailyCompletion}</h2>
          {hasCompletions ? (
            <ul className="flex gap-0.5 sm:gap-1">
              {completionSeries.map((point, index) => {
                const height = Math.round((point.completedCount / maxCompleted) * 100);
                const showLabel = completionSeries.length <= 7 || index % 5 === 0;
                return (
                  <li
                    key={point.dateKey}
                    className="flex min-w-0 flex-1 flex-col items-center gap-1"
                    title={copy.chartPoint(point.shortLabel, point.completedCount)}
                  >
                    <span className="sr-only">{copy.chartPoint(point.shortLabel, point.completedCount)}</span>
                    <div aria-hidden="true" className="flex h-28 w-full items-end justify-center border-b border-border">
                      <div
                        className={cn("w-full max-w-8 rounded-t-sm", height > 0 ? "bg-primary" : "bg-muted")}
                        style={{ height: `${Math.max(3, height)}%` }}
                      />
                    </div>
                    <span aria-hidden="true" className="min-h-4 text-[10px] tabular-nums text-muted-foreground">
                      {showLabel ? point.shortLabel.split(" ")[0] : ""}
                    </span>
                  </li>
                );
              })}
            </ul>
          ) : (
            <p className="rounded-xl bg-surface-subtle p-4 text-sm text-muted-foreground">
              {copy.emptyChart}
            </p>
          )}
        </section>

        <section
          aria-label="Distribusi proyek"
          className="min-w-0 space-y-3 rounded-2xl border border-border bg-surface p-4 sm:p-5"
        >
          <h2 className="text-base font-semibold text-foreground">Distribusi proyek</h2>
          {projectDistribution.length === 0 ? (
            <p className="text-xs text-muted-foreground">Belum ada tugas pada periode ini.</p>
          ) : (
            <div className="divide-y divide-border">
              {projectDistribution.slice(0, 6).map((p) => {
                const content = (
                  <div className="space-y-1.5 py-2.5">
                    <div className="flex items-center justify-between gap-2 text-sm">
                      <span className="truncate font-medium text-foreground">{p.projectName}</span>
                      <span className="shrink-0 tabular-nums text-muted-foreground">
                        {p.completedTasks}/{p.totalTasks} · {p.sharePercent}%
                      </span>
                    </div>
                    <div className="h-2 w-full overflow-hidden rounded-full bg-muted">
                      <div
                        className="h-full rounded-full bg-primary"
                        style={{ width: `${Math.max(2, p.sharePercent)}%` }}
                      />
                    </div>
                    {(p.overdueTasksCount > 0 || p.upcomingDeadlinesCount > 0) && (
                      <div className="text-[11px] text-muted-foreground">
                        {p.overdueTasksCount > 0 && `${p.overdueTasksCount} lewat tenggat`}
                        {p.overdueTasksCount > 0 && p.upcomingDeadlinesCount > 0 && " · "}
                        {p.upcomingDeadlinesCount > 0 && `${p.upcomingDeadlinesCount} jatuh tempo dalam 3 hari`}
                      </div>
                    )}
                  </div>
                );
                return p.projectId ? (
                  <Link
                    key={p.projectId}
                    href={`/projects/${p.projectId}`}
                    className="block min-h-11 rounded-lg px-1.5 transition-colors hover:bg-surface-subtle focus-visible:outline-2 focus-visible:outline-ring"
                  >
                    {content}
                  </Link>
                ) : (
                  <div key="__none__">{content}</div>
                );
              })}
            </div>
          )}
          <p className="text-[11px] text-muted-foreground">{analytics.calculationBasisNote}</p>
        </section>
      </div>

      {/* Insight Card */}
      <section
        aria-label="Insight JAWIR"
        className="space-y-3 rounded-2xl border border-border bg-surface-subtle p-4 sm:p-5"
      >
        <div className="flex items-center gap-2 text-primary">
          <Lightbulb className="size-4" />
          <h2 className="text-sm font-semibold">Insight JAWIR</h2>
        </div>
        <p className="text-sm leading-relaxed text-muted-foreground">
          {insights.length > 0
            ? insights
                .slice(0, 2)
                .map((i) => i.title)
                .join(". ") + "."
            : "Belum ada pola yang perlu diperhatikan dari data periode ini."}
        </p>
        <Button
          type="button"
          variant="outline"
          size="sm"
          onClick={() => setInsightsOpen(true)}
          className="min-h-11 rounded-xl"
        >
          Lihat Rekomendasi
        </Button>
      </section>

      {/* Sheet: Stat detail */}
      <Sheet open={openStat !== null} onOpenChange={(o) => !o && setOpenStat(null)}>
        <SheetContent side="bottom" className="max-h-[85dvh] overflow-y-auto rounded-t-2xl">
          {openStat && openStat !== "projects" && (
            <>
              <SheetHeader className="text-left">
                <SheetTitle>{statTitles[openStat]}</SheetTitle>
                <SheetDescription>{statDefinitions[openStat]}</SheetDescription>
              </SheetHeader>
              <div className="mt-4 space-y-2 pb-6">
                {statLists[openStat].length === 0 ? (
                  <p className="text-xs text-muted-foreground">Tidak ada tugas.</p>
                ) : (
                  statLists[openStat].map((t) => (
                    <div
                      key={t.id}
                      className="rounded-[14px] border border-border bg-surface p-3 text-xs"
                    >
                      <div className="font-medium text-foreground">{t.title}</div>
                      <div className="text-muted-foreground">
                        {[t.projectName, formatDue(t.dueAtIso), t.scheduledDate]
                          .filter(Boolean)
                          .join(" · ") || "Tanpa proyek"}
                      </div>
                    </div>
                  ))
                )}
                <Link
                  href="/tasks"
                  className="block pt-2 text-center text-xs font-medium text-[#43291C] hover:underline dark:text-primary"
                >
                  Kelola di halaman Tugas
                </Link>
              </div>
            </>
          )}
        </SheetContent>
      </Sheet>

      {/* Sheet: Recommendations */}
      <Sheet open={insightsOpen} onOpenChange={setInsightsOpen}>
        <SheetContent side="bottom" className="max-h-[85dvh] overflow-y-auto rounded-t-2xl">
          <SheetHeader className="text-left">
            <SheetTitle>Rekomendasi JAWIR</SheetTitle>
            <SheetDescription>
              Dihitung secara deterministik dari data tugas, proyek, dan rencana harianmu.
            </SheetDescription>
          </SheetHeader>
          <div className="mt-4 space-y-3 pb-6">
            {insights.length === 0 ? (
              <p className="text-xs text-muted-foreground">Belum ada rekomendasi.</p>
            ) : (
              insights.map((ins) => (
                <div
                  key={ins.id}
                  className="space-y-1 rounded-[14px] border border-border bg-surface p-3 text-xs"
                >
                  <div className="font-medium text-foreground">{ins.title}</div>
                  <p className="text-muted-foreground">{ins.detail}</p>
                  <p className="text-[11px] text-primary">
                    Dasar data: {ins.evidence}
                  </p>
                </div>
              ))
            )}

            <div className="space-y-2 rounded-xl border border-border bg-surface-subtle p-3 text-sm">
              <div className="font-medium text-foreground">{copy.planningAccuracy}</div>
              <ul className="space-y-1 text-muted-foreground">
                <li>{copy.completedPlanned(planningAccuracy.completedPlannedCount, planningAccuracy.plannedTasksCount)}</li>
                <li>{copy.unallocatedToday(planningAccuracy.unallocatedTodayCount)}</li>
                <li>{copy.calendarConflicts(planningAccuracy.calendarConflictsCount)}</li>
              </ul>
            </div>

            {analytics.memoryPatternCandidate && !memoryDismissed && (
              <div className="space-y-2 rounded-[14px] border border-[#43291C]/25 bg-[#F0E9E1] p-3 text-xs dark:bg-surface-subtle">
                <div className="font-medium text-foreground">
                  Usulan ingatan: {analytics.memoryPatternCandidate.title}
                </div>
                <p className="text-[11px] text-muted-foreground">
                  Hanya disimpan bila kamu menyetujui. Kamu dapat mengedit isinya terlebih dahulu.
                </p>
                <textarea
                  value={memoryDraft}
                  onChange={(e) => setMemoryDraft(e.target.value)}
                  rows={3}
                  aria-label="Edit usulan ingatan"
                  className="w-full rounded-md border border-border bg-background px-2.5 py-2 text-xs text-foreground"
                />
                <div className="flex gap-2">
                  <Button
                    type="button"
                    size="sm"
                    onClick={handleSaveMemory}
                    disabled={isPending || !memoryDraft.trim()}
                    className="bg-[#43291C] text-white hover:bg-[#594236]"
                  >
                    Simpan
                  </Button>
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    onClick={() => setMemoryDismissed(true)}
                  >
                    Abaikan
                  </Button>
                </div>
              </div>
            )}
            {memoryStatus && (
              <p role="status" className="text-xs text-foreground">
                {memoryStatus}
              </p>
            )}

            <Link
              href="/assistant"
              className="block rounded-[14px] border border-border bg-surface p-3 text-center text-xs font-medium text-foreground hover:bg-surface-subtle"
            >
              Tanya JAWIR untuk penjelasan atau rencana minggu depan
            </Link>
          </div>
        </SheetContent>
      </Sheet>
    </PageContainer>
  );
}
