"use client";

import { useState, useTransition } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  AlertCircle,
  ArrowLeft,
  ArrowUpRight,
  CheckCircle2,
  Clock,
  FolderKanban,
  Lightbulb,
  TrendingDown,
  TrendingUp,
} from "lucide-react";
import { PageContainer } from "@/components/layout/page-container";
import { Button } from "@/components/ui/button";
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
} from "@/components/ui/sheet";
import { cn } from "@/lib/utils";
import { createMemoryAction } from "@/lib/workspace/actions";
import type {
  AnalyticsPeriod,
  AnalyticsTaskListItem,
  ProductivityAnalyticsResult,
} from "@/core/analytics/productivity-pure";

type StatKey = "completed" | "delayed" | "overdue" | "projects";

function CircularProgress({ percent }: { percent: number }) {
  const r = 34;
  const c = 2 * Math.PI * r;
  const clamped = Math.max(0, Math.min(100, percent));
  const offset = c - (clamped / 100) * c;
  return (
    <svg
      width="84"
      height="84"
      viewBox="0 0 84 84"
      role="img"
      aria-label={`Completion rate ${clamped}%`}
      className="shrink-0"
    >
      <circle cx="42" cy="42" r={r} fill="none" stroke="rgba(255,255,255,0.18)" strokeWidth="8" />
      <circle
        cx="42"
        cy="42"
        r={r}
        fill="none"
        stroke="#F0E9E1"
        strokeWidth="8"
        strokeLinecap="round"
        strokeDasharray={c}
        strokeDashoffset={offset}
        transform="rotate(-90 42 42)"
      />
      <text
        x="42"
        y="47"
        textAnchor="middle"
        className="fill-white text-[15px] font-semibold"
      >
        {clamped}%
      </text>
    </svg>
  );
}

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
  const isEmpty = summary.totalTasks === 0 && summary.previousCompletedTasks === 0;

  const statCards: {
    key: StatKey;
    label: string;
    value: number;
    icon: typeof CheckCircle2;
  }[] = [
    { key: "completed", label: "Selesai", value: summary.completedTasks, icon: CheckCircle2 },
    { key: "delayed", label: "Tertunda", value: summary.delayedTasks, icon: Clock },
    { key: "overdue", label: "Lewat deadline", value: summary.overdueTasks, icon: AlertCircle },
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
    overdue: "Tugas lewat deadline",
    projects: "Proyek aktif",
  };

  const statDefinitions: Record<StatKey, string> = {
    completed:
      "Tugas dengan status selesai yang waktu penyelesaiannya (completedAt, Asia/Jakarta) berada di periode ini.",
    delayed:
      "Tugas belum selesai yang dijadwalkan sebelum hari ini.",
    overdue:
      "Tugas belum selesai yang tenggatnya sudah lewat.",
    projects: "Proyek dengan status Active.",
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

  const deltaPositive = summary.completionDelta >= 0;

  return (
    <PageContainer className="space-y-4 pb-6">
      {/* Header */}
      <header className="space-y-2">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <Link
              href="/"
              aria-label="Kembali ke Beranda"
              className="flex size-9 items-center justify-center rounded-full border border-border bg-surface text-foreground transition-colors hover:bg-surface-subtle"
            >
              <ArrowLeft className="size-4" />
            </Link>
            <h1 className="text-lg font-semibold text-foreground">Produktivitas</h1>
          </div>
          <select
            aria-label="Pilih rentang tanggal"
            value={period === "today" ? "today" : offset === -1 ? "previous" : "current"}
            onChange={(e) => {
              const v = e.target.value;
              if (v === "today") navigate("today", 0);
              else {
                const base: AnalyticsPeriod = period === "today" ? "weekly" : period;
                navigate(base, v === "previous" ? -1 : 0);
              }
            }}
            disabled={isPending}
            className="min-h-9 rounded-full border border-border bg-surface px-3 text-xs text-foreground"
          >
            <option value="current">Periode ini</option>
            <option value="previous">Periode sebelumnya</option>
            <option value="today">Hari ini</option>
          </select>
        </div>
        <p className="pl-11 text-xs text-muted-foreground">{analytics.bounds.labelJakarta}</p>
      </header>

      {/* Segmented control */}
      <div
        role="tablist"
        aria-label="Periode analitik"
        className="grid grid-cols-2 gap-1 rounded-[16px] border border-border bg-[#F0E9E1] p-1 dark:bg-surface-subtle"
      >
        {(["weekly", "monthly"] as const).map((p) => {
          const active = period === p;
          return (
            <button
              key={p}
              type="button"
              role="tab"
              aria-selected={active}
              onClick={() => navigate(p, offset)}
              disabled={isPending}
              className={cn(
                "min-h-9 rounded-[12px] text-xs font-medium transition-colors",
                active
                  ? "bg-[#43291C] text-white"
                  : "text-[#594236] hover:bg-white/60 dark:text-muted-foreground"
              )}
            >
              {p === "weekly" ? "Mingguan" : "Bulanan"}
            </button>
          );
        })}
      </div>

      {/* Main Summary Card */}
      <section
        aria-label="Ringkasan produktivitas"
        className={cn(
          "flex items-center justify-between gap-4 rounded-[20px] bg-[#43291C] p-4 text-white",
          isPending && "opacity-70"
        )}
      >
        <div className="min-w-0 space-y-1">
          <div className="text-xs text-white/75">Completion rate</div>
          <div className="text-2xl font-bold tabular-nums">{summary.completionRate}%</div>
          <div className="text-xs text-white/85 tabular-nums">
            {summary.completedTasks} dari {summary.totalTasks} tugas selesai
          </div>
          {analytics.hasHistoricalData && (
            <div className="flex items-center gap-1 text-[11px] text-white/75">
              {deltaPositive ? (
                <TrendingUp className="size-3.5" />
              ) : (
                <TrendingDown className="size-3.5" />
              )}
              {deltaPositive ? "+" : ""}
              {summary.completionDelta} vs periode sebelumnya
            </div>
          )}
        </div>
        <CircularProgress percent={summary.completionRate} />
      </section>

      {analytics.limitationsNotice && (
        <p className="rounded-[16px] border border-border bg-surface-subtle px-3.5 py-2.5 text-[11px] text-muted-foreground">
          {analytics.limitationsNotice} Perbandingan antarperiode akan muncul setelah data tersedia.
        </p>
      )}

      {/* Statistics Grid */}
      <section aria-label="Statistik" className="grid grid-cols-2 gap-3">
        {statCards.map((card) => {
          const Icon = card.icon;
          return (
            <button
              key={card.key}
              type="button"
              onClick={() =>
                card.key === "projects" ? router.push("/projects") : setOpenStat(card.key)
              }
              className="group flex flex-col gap-2.5 rounded-[18px] border border-border bg-surface p-3.5 text-left transition-colors hover:bg-surface-subtle"
            >
              <div className="flex w-full items-start justify-between">
                <span className="flex size-8 items-center justify-center rounded-full bg-[#F0E9E1] text-[#43291C] dark:bg-surface-subtle dark:text-primary">
                  <Icon className="size-4" />
                </span>
                <ArrowUpRight className="size-4 text-muted-foreground" />
              </div>
              <div>
                <div className="text-xl font-semibold tabular-nums text-foreground">
                  {card.value}
                </div>
                <div className="text-xs text-muted-foreground">{card.label}</div>
              </div>
            </button>
          );
        })}
      </section>

      {/* Completion Chart */}
      <section
        aria-label="Grafik penyelesaian tugas"
        className="space-y-3 rounded-[18px] border border-border bg-surface p-4"
      >
        <div className="flex items-center justify-between">
          <h2 className="text-sm font-semibold text-foreground">Tugas selesai per hari</h2>
          <span className="text-[11px] text-muted-foreground">berdasarkan waktu selesai</span>
        </div>
        {isEmpty ? (
          <p className="text-xs text-muted-foreground">
            Belum ada data penyelesaian tugas pada periode ini.
          </p>
        ) : (
          <div className="overflow-x-auto">
            <div
              className="flex h-32 items-end gap-1"
              style={{ minWidth: completionSeries.length > 14 ? `${completionSeries.length * 14}px` : undefined }}
            >
              {completionSeries.map((point) => {
                const h = Math.round((point.completedCount / maxCompleted) * 100);
                return (
                  <div
                    key={point.dateKey}
                    className="flex h-full min-w-0 flex-1 flex-col items-center justify-end gap-1"
                    title={`${point.shortLabel}: ${point.completedCount} selesai`}
                  >
                    <span className="text-[10px] tabular-nums text-muted-foreground">
                      {point.completedCount > 0 ? point.completedCount : ""}
                    </span>
                    <div
                      className={cn(
                        "w-full rounded-t-[6px]",
                        point.completedCount > 0 ? "bg-[#43291C] dark:bg-primary" : "bg-[#F0E9E1] dark:bg-surface-subtle"
                      )}
                      style={{ height: `${Math.max(4, h)}%` }}
                    />
                  </div>
                );
              })}
            </div>
            <div className="mt-1 flex gap-1">
              {completionSeries.map((point, i) => (
                <span
                  key={point.dateKey}
                  className="min-w-0 flex-1 truncate text-center text-[9px] text-muted-foreground"
                >
                  {completionSeries.length <= 7 || i % 5 === 0 ? point.shortLabel.split(" ")[0] : ""}
                </span>
              ))}
            </div>
          </div>
        )}
      </section>

      {/* Project Distribution */}
      <section
        aria-label="Distribusi proyek"
        className="space-y-3 rounded-[18px] border border-border bg-surface p-4"
      >
        <h2 className="text-sm font-semibold text-foreground">Distribusi proyek</h2>
        {projectDistribution.length === 0 ? (
          <p className="text-xs text-muted-foreground">Belum ada tugas pada periode ini.</p>
        ) : (
          <div className="space-y-3">
            {projectDistribution.slice(0, 6).map((p) => {
              const content = (
                <div className="space-y-1">
                  <div className="flex items-center justify-between gap-2 text-xs">
                    <span className="truncate font-medium text-foreground">{p.projectName}</span>
                    <span className="shrink-0 tabular-nums text-muted-foreground">
                      {p.completedTasks}/{p.totalTasks} · {p.sharePercent}%
                    </span>
                  </div>
                  <div className="h-2 w-full overflow-hidden rounded-full bg-[#F0E9E1] dark:bg-surface-subtle">
                    <div
                      className="h-full rounded-full bg-[#43291C] dark:bg-primary"
                      style={{ width: `${Math.max(2, p.sharePercent)}%` }}
                    />
                  </div>
                  {(p.overdueTasksCount > 0 || p.upcomingDeadlinesCount > 0) && (
                    <div className="text-[11px] text-muted-foreground">
                      {p.overdueTasksCount > 0 && `${p.overdueTasksCount} lewat deadline`}
                      {p.overdueTasksCount > 0 && p.upcomingDeadlinesCount > 0 && " · "}
                      {p.upcomingDeadlinesCount > 0 && `${p.upcomingDeadlinesCount} deadline ≤ 3 hari`}
                    </div>
                  )}
                </div>
              );
              return p.projectId ? (
                <Link
                  key={p.projectId}
                  href={`/projects/${p.projectId}`}
                  className="block rounded-lg transition-colors hover:bg-surface-subtle"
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

      {/* Insight Card */}
      <section
        aria-label="Insight JAWIR"
        className="space-y-2.5 rounded-[18px] border border-[#594236]/15 bg-[#F0E9E1] p-4 dark:border-border dark:bg-surface-subtle"
      >
        <div className="flex items-center gap-2 text-[#43291C] dark:text-primary">
          <Lightbulb className="size-4" />
          <h2 className="text-sm font-semibold">Insight JAWIR</h2>
        </div>
        <p className="line-clamp-3 text-xs leading-relaxed text-[#24211E] dark:text-foreground">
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
          className="rounded-[12px] border-[#43291C]/30 bg-white text-[#43291C] hover:bg-white/80 dark:bg-background dark:text-foreground"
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
                  <p className="text-[11px] text-[#594236] dark:text-primary">
                    Dasar data: {ins.evidence}
                  </p>
                </div>
              ))
            )}

            <div className="space-y-1 rounded-[14px] border border-border bg-surface-subtle p-3 text-xs">
              <div className="font-medium text-foreground">Akurasi perencanaan</div>
              <p className="text-muted-foreground">
                {analytics.planningAccuracy.completedPlannedCount} dari{" "}
                {analytics.planningAccuracy.plannedTasksCount} tugas terjadwal selesai pada periode ini.
                Hari ini: {analytics.planningAccuracy.unallocatedTodayCount} tugas belum mendapat slot,{" "}
                {analytics.planningAccuracy.calendarConflictsCount} catatan konflik, estimasi waktu terjadwal{" "}
                {analytics.planningAccuracy.estimatedWorkloadMinutes} dari{" "}
                {analytics.planningAccuracy.availableWorkMinutes} menit tersedia.
              </p>
              <p className="text-[11px] text-muted-foreground">
                Menit adalah estimasi waktu terjadwal, bukan waktu kerja aktual.
              </p>
              <Link
                href="/planner"
                className="inline-block pt-1 font-medium text-[#43291C] hover:underline dark:text-primary"
              >
                Buka Rencana Hari Ini
              </Link>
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
