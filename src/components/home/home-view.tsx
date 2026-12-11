"use client";

import * as React from "react";
import Link from "next/link";
import {
  ArrowRight,
  Calendar,
  Check,
  Clock,
  ExternalLink,
  FileText,
  Mail,
  Plus,
  RefreshCw,
  X,
} from "lucide-react";
import { PageContainer } from "@/components/layout/page-container";
import { PageHeader } from "@/components/shared/page-header";
import { MarkdownContent } from "@/components/shared/markdown-content";
import { SectionHeader } from "@/components/shared/section-header";
import {
  ActivityItem,
  type ActivityItemData,
} from "@/components/shared/activity-item";
import { EmptyState } from "@/components/shared/empty-state";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import {
  quickCaptureAction,
  toggleTaskAction,
} from "@/lib/workspace/actions";
import { getGmailDetailAction } from "@/lib/workspace/integration-actions";
import {
  runIntelligenceCheckAction,
  updateInsightStatusAction,
} from "@/lib/workspace/intelligence-actions";
import { generateBriefingAction } from "@/lib/workspace/intelligence-briefing-actions";
import {
  resolveActionProposalAction,
  respondToRecommendationAction,
  runProactiveAnalysisAction,
} from "@/lib/workspace/proactive-actions";
import {
  BRIEFING_SPECS,
  type BriefingType,
  type SourceFreshnessItem,
  type SourceReferenceItem,
} from "@/core/intelligence/types";

const BRIEFING_SHORT_LABELS: Record<BriefingType, string> = {
  morning_briefing: "Morning",
  midday_check: "Midday",
  progress_review: "Progress",
  daily_recap: "Recap",
  weekly_review: "Weekly",
};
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

interface HomeViewProps {
  ownerName: string;
  timezone: string;
  dateLabel: string;
  greeting: string;
  briefing: DeterministicBriefing;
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
  attentionItems,
  priorityTasks,
  recentActivities,
  recentGitHubEvents,
  unreadEmailCount,
  importantEmails,
  recentDriveFiles,
  recentCalendarEvents,
  insights,
  lastCheckAt,
  persistedBriefings,
  recommendations,
  pendingProposals,
  activeGoals,
}: HomeViewProps) {
  const [captureText, setCaptureText] = React.useState("");
  const [captureKind, setCaptureKind] = React.useState<"note" | "task">("note");
  const [capturePending, setCapturePending] = React.useState(false);
  const [captureFeedback, setCaptureFeedback] = React.useState<{
    type: "ok" | "error";
    message: string;
  } | null>(null);
  const [togglingId, setTogglingId] = React.useState<string | null>(null);
  const [taskError, setTaskError] = React.useState<string | null>(null);
  const [emailDetail, setEmailDetail] = React.useState<{
    sender: string;
    subject: string;
    snippet: string;
    labels: string[];
    webUrl: string;
  } | null>(null);
  const [emailDetailLoading, setEmailDetailLoading] = React.useState(false);
  const [checkingRules, setCheckingRules] = React.useState(false);
  const [insightBusyId, setInsightBusyId] = React.useState<string | null>(null);
  const [checkNotice, setCheckNotice] = React.useState<string | null>(null);
  const [selectedBriefingType, setSelectedBriefingType] =
    React.useState<BriefingType>(
      (persistedBriefings[0]?.briefingType as BriefingType) || "morning_briefing"
    );
  const [generatingBriefing, setGeneratingBriefing] = React.useState(false);
  const [briefingNotice, setBriefingNotice] = React.useState<string | null>(null);
  const [analyzingProactive, setAnalyzingProactive] = React.useState(false);
  const [proactiveNotice, setProactiveNotice] = React.useState<string | null>(
    null
  );
  const [recBusyId, setRecBusyId] = React.useState<string | null>(null);
  const [proposalBusyId, setProposalBusyId] = React.useState<string | null>(
    null
  );

  const handleRunProactive = async () => {
    setAnalyzingProactive(true);
    setProactiveNotice(null);
    const res = await runProactiveAnalysisAction({ allowAi: true });
    setAnalyzingProactive(false);
    if (!res.ok) {
      setProactiveNotice(res.error);
      return;
    }
    setProactiveNotice(
      `Evaluated ${res.data.count} recommendation(s) (${res.data.aiCallsUsed} AI call).`
    );
  };

  const handleRecommendationFeedback = async (
    recommendationId: string,
    action: "accepted" | "dismissed" | "snoozed" | "useful" | "not_useful"
  ) => {
    setRecBusyId(recommendationId);
    const res = await respondToRecommendationAction({
      recommendationId,
      action,
      snoozeHours: action === "snoozed" ? 24 : undefined,
    });
    setRecBusyId(null);
    setProactiveNotice(
      res.ok ? `Recorded "${action}" feedback.` : res.error
    );
  };

  const handleResolveProposal = async (
    proposal: HomeActionProposalItem,
    decision: "confirmed" | "dismissed"
  ) => {
    setProposalBusyId(proposal.id);
    const res = await resolveActionProposalAction({
      proposalId: proposal.id,
      decision,
      expectedParamsHash: proposal.paramsHash,
    });
    setProposalBusyId(null);
    setProactiveNotice(res.ok ? res.data.summary : res.error);
  };

  const activePersistedBriefing = React.useMemo(
    () =>
      persistedBriefings.find((b) => b.briefingType === selectedBriefingType) ??
      null,
    [persistedBriefings, selectedBriefingType]
  );

  const handleGenerateBriefing = async () => {
    setGeneratingBriefing(true);
    setBriefingNotice(null);
    const res = await generateBriefingAction({
      briefingType: selectedBriefingType,
      forceRegenerate: true,
    });
    setGeneratingBriefing(false);
    if (!res.ok) {
      setBriefingNotice(res.error);
      return;
    }
    const modeLabel =
      res.data.briefing.mode === "ai_assisted"
        ? `AI-assisted (${res.data.aiCallsUsed} Gemini call)`
        : "Deterministic";
    setBriefingNotice(
      res.data.reusedCache
        ? `Reused cached ${modeLabel} briefing.`
        : `Generated ${modeLabel} briefing.`
    );
  };

  const handleRunCheck = async () => {
    setCheckingRules(true);
    setCheckNotice(null);
    const res = await runIntelligenceCheckAction();
    setCheckingRules(false);
    if (!res.ok) {
      setCheckNotice(res.error);
      return;
    }
    setCheckNotice(
      `Evaluated ${res.data.rulesEvaluated} rules: ${res.data.insightsCreated} new, ${res.data.insightsResolved} resolved (0 AI calls).`
    );
  };

  const handleInsightAction = async (
    insightId: string,
    status: "read" | "dismissed" | "snoozed"
  ) => {
    setInsightBusyId(insightId);
    await updateInsightStatusAction({
      insightId,
      status,
      snoozeHours: status === "snoozed" ? 4 : undefined,
    });
    setInsightBusyId(null);
  };

  const handleOpenEmailDetail = async (messageId: string) => {
    setEmailDetailLoading(true);
    const res = await getGmailDetailAction({ messageId });
    setEmailDetailLoading(false);
    if (res.ok) {
      setEmailDetail(res.data);
    }
  };

  const handleTogglePriority = async (taskId: string) => {
    setTogglingId(taskId);
    setTaskError(null);
    const result = await toggleTaskAction({ taskId });
    setTogglingId(null);
    if (!result.ok) {
      setTaskError(result.error);
    }
  };

  const handleQuickCapture = async (
    event: React.FormEvent<HTMLFormElement>
  ) => {
    event.preventDefault();
    const trimmed = captureText.trim();
    if (!trimmed) return;

    setCapturePending(true);
    setCaptureFeedback(null);
    const result = await quickCaptureAction({
      kind: captureKind,
      text: trimmed,
    });
    setCapturePending(false);

    if (!result.ok) {
      setCaptureFeedback({ type: "error", message: result.error });
      return;
    }

    setCaptureText("");
    setCaptureFeedback({
      type: "ok",
      message: `Saved ${captureKind} to Neon PostgreSQL.`,
    });
  };

  return (
    <PageContainer size="wide" className="space-y-8">
      <PageHeader
        meta={`${dateLabel} · ${timezone}`}
        badge="Aktif"
        title={`${greeting}, ${ownerName}`}
        description="Ringkasan harian, agenda, dan hal yang perlu kamu perhatikan."
        actions={
          <Link
            href="/assistant"
            className="inline-flex min-h-11 items-center gap-2 rounded-lg border border-border bg-surface px-3.5 text-sm font-medium text-foreground transition-colors hover:bg-accent"
          >
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src="/icons/Icon%20Jawir%20app.png"
              alt=""
              aria-hidden="true"
              className="size-4 shrink-0 rounded object-contain"
            />
            <span>Tanya JAWIR</span>
            <ArrowRight className="size-3.5 text-muted-foreground" />
          </Link>
        }
      />

      <div className="grid gap-10 lg:grid-cols-[1.5fr_1fr] lg:items-start">
        <div className="min-w-0 space-y-10">
          {/* Daily Briefing */}
          <section aria-labelledby="briefing-heading">
            <SectionHeader
              title="Ringkasan Hari Ini"
              action={
                <div className="flex items-center gap-2">
                  <Link
                    href="/briefings"
                    className="inline-flex min-h-9 items-center rounded-md px-2.5 text-xs font-medium text-muted-foreground transition-colors hover:bg-accent hover:text-foreground"
                  >
                    Riwayat
                  </Link>
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    disabled={generatingBriefing}
                    onClick={handleGenerateBriefing}
                    className="min-h-10 gap-1.5 text-xs"
                  >
                    <RefreshCw
                      className={cn(
                        "size-3.5",
                        generatingBriefing && "animate-spin"
                      )}
                    />
                    <span>
                      {generatingBriefing ? "Generating..." : "Generate"}
                    </span>
                  </Button>
                </div>
              }
            />

            <div className="mb-3 flex flex-wrap gap-1.5">
              {BRIEFING_SPECS.map((spec) => {
                const isActive = spec.type === selectedBriefingType;
                return (
                  <button
                    key={spec.type}
                    type="button"
                    onClick={() => {
                      setSelectedBriefingType(spec.type);
                      setBriefingNotice(null);
                    }}
                    className={cn(
                      "min-h-9 rounded-lg border px-2.5 py-1 text-xs font-medium transition-colors",
                      isActive
                        ? "border-lavender/50 bg-lavender/15 text-foreground"
                        : "border-border bg-surface text-muted-foreground hover:bg-accent hover:text-foreground"
                    )}
                  >
                    {BRIEFING_SHORT_LABELS[spec.type]}
                  </button>
                );
              })}
            </div>

            {briefingNotice && (
              <p className="mb-3 font-mono text-[11px] text-lavender">
                {briefingNotice}
              </p>
            )}

            {activePersistedBriefing ? (
              <div className="rounded-xl border border-border bg-surface p-5 sm:p-6">
                <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
                  <div className="flex flex-wrap items-center gap-2">
                    <span
                      className={cn(
                        "rounded-full px-2 py-0.5 font-mono text-[10px] font-medium uppercase tracking-wider",
                        activePersistedBriefing.mode === "ai_assisted"
                          ? "bg-lavender/15 text-lavender"
                          : "bg-muted text-muted-foreground"
                      )}
                    >
                      {activePersistedBriefing.mode === "ai_assisted"
                        ? "AI-Assisted"
                        : "Deterministic"}
                    </span>
                    <span className="font-mono text-[11px] text-muted-foreground">
                      {activePersistedBriefing.reportingPeriod}
                    </span>
                  </div>
                  <span className="font-mono text-[11px] text-muted-foreground">
                    {activePersistedBriefing.generatedAt}
                  </span>
                </div>

                <h3
                  id="briefing-heading"
                  className="text-base leading-snug font-medium text-foreground sm:text-lg"
                >
                  {activePersistedBriefing.headline}
                </h3>

                {activePersistedBriefing.aiSummary && (
                  <div className="mt-3 rounded-lg border border-lavender/30 bg-lavender/5 p-3.5">
                    <p className="mb-1 font-mono text-[10px] uppercase tracking-wider text-lavender">
                      AI-Assisted Summary (Gemini · Suggestions labeled)
                    </p>
                    <p className="whitespace-pre-line text-sm leading-relaxed text-foreground/95">
                      {activePersistedBriefing.aiSummary}
                    </p>
                  </div>
                )}

                <p className="mt-3 whitespace-pre-line text-sm leading-relaxed text-muted-foreground">
                  {activePersistedBriefing.deterministicSummary}
                </p>

                {activePersistedBriefing.dataFreshness.length > 0 && (
                  <div className="mt-4 flex flex-wrap gap-1.5 border-t border-border pt-3">
                    {activePersistedBriefing.dataFreshness.map((info) => (
                      <span
                        key={info.provider}
                        className={cn(
                          "rounded-md border px-2 py-0.5 font-mono text-[10px]",
                          info.stale
                            ? "border-amber-500/40 bg-amber-500/10 text-amber-500"
                            : "border-border bg-background text-muted-foreground"
                        )}
                      >
                        {info.provider}: {info.stale ? "stale" : "fresh"}
                      </span>
                    ))}
                  </div>
                )}

                {activePersistedBriefing.sourceReferences.length > 0 && (
                  <div className="mt-3 flex flex-wrap items-center gap-x-3 gap-y-1 text-[11px] text-muted-foreground">
                    <span className="font-mono uppercase tracking-wider">
                      Sources:
                    </span>
                    {activePersistedBriefing.sourceReferences.map((ref, idx) => (
                      <span key={`${ref.source}-${idx}`} className="font-mono">
                        {ref.label}
                      </span>
                    ))}
                  </div>
                )}
              </div>
            ) : (
              <div className="rounded-xl border border-border bg-surface p-5 sm:p-6">
                <div className="mb-2 flex items-center justify-between gap-2">
                  <span className="rounded-full bg-muted px-2 py-0.5 font-mono text-[10px] font-medium uppercase tracking-wider text-muted-foreground">
                    Deterministic · Live Workspace
                  </span>
                  <span className="font-mono text-[11px] text-muted-foreground">
                    {briefing.generatedAt}
                  </span>
                </div>
                <h3
                  id="briefing-heading"
                  className="text-base leading-snug font-medium text-foreground sm:text-lg"
                >
                  {briefing.headline}
                </h3>
                <MarkdownContent
                  content={briefing.summary}
                  className="mt-2.5 text-muted-foreground"
                />

                <ul className="mt-5 divide-y divide-border border-t border-border">
                  {briefing.signals.map((signal) => (
                    <li
                      key={signal.id}
                      className="flex flex-col gap-1 py-3 first:pt-3.5 last:pb-0 sm:flex-row sm:items-baseline sm:justify-between sm:gap-4"
                    >
                      <span className="text-sm text-foreground/90">
                        {signal.text}
                      </span>
                      <span className="shrink-0 font-mono text-[11px] text-muted-foreground">
                        Fact · {signal.source}
                      </span>
                    </li>
                  ))}
                </ul>
              </div>
            )}
          </section>

          {/* Recommended for You & Suggested Next Actions */}
          <section aria-labelledby="recommended-heading">
            <SectionHeader
              title="Saran untukmu"
              count={recommendations.length}
              action={
                <div className="flex items-center gap-2">
                  <Link
                    href="/recommendations"
                    className="inline-flex min-h-9 items-center rounded-md px-2.5 text-xs font-medium text-muted-foreground transition-colors hover:bg-accent hover:text-foreground"
                  >
                    Tujuan &amp; Riwayat
                  </Link>
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    disabled={analyzingProactive}
                    onClick={handleRunProactive}
                    className="min-h-10 gap-1.5 text-xs"
                  >
                    <RefreshCw
                      className={cn(
                        "size-3.5",
                        analyzingProactive && "animate-spin"
                      )}
                    />
                    <span>{analyzingProactive ? "Menganalisis..." : "Analisis"}</span>
                  </Button>
                </div>
              }
            />
            {proactiveNotice && (
              <p className="mb-3 font-mono text-[11px] text-lavender">
                {proactiveNotice}
              </p>
            )}

            {activeGoals.length > 0 && (
              <div className="mb-4 rounded-xl border border-border bg-surface p-4">
                <div className="mb-2 flex items-center justify-between">
                  <span className="font-mono text-[11px] uppercase tracking-wider text-muted-foreground">
                    Tujuan Aktif
                  </span>
                  <Link
                    href="/recommendations"
                    className="font-mono text-[11px] text-lavender hover:underline"
                  >
                    Kelola
                  </Link>
                </div>
                <div className="space-y-2.5">
                  {activeGoals.map((goal) => (
                    <div key={goal.id} className="space-y-1">
                      <div className="flex items-center justify-between gap-2 text-xs">
                        <span className="truncate font-medium text-foreground">
                          {goal.title}
                        </span>
                        <span className="shrink-0 font-mono text-muted-foreground">
                          {goal.progressPercent}%
                        </span>
                      </div>
                      <div className="h-1.5 w-full overflow-hidden rounded-full bg-muted">
                        <div
                          className="h-full bg-lavender transition-all"
                          style={{ width: `${goal.progressPercent}%` }}
                        />
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {pendingProposals.length > 0 && (
              <div className="mb-4 space-y-2 rounded-xl border border-lavender/30 bg-lavender/5 p-4">
                <p className="font-mono text-[11px] uppercase tracking-wider text-lavender">
                  Usulan Aksi Berikutnya (Perlu Konfirmasi)
                </p>
                <div className="divide-y divide-border/70">
                  {pendingProposals.slice(0, 3).map((proposal) => (
                    <div
                      key={proposal.id}
                      className="flex flex-col gap-2.5 py-2.5 first:pt-1 last:pb-0 sm:flex-row sm:items-center sm:justify-between"
                    >
                      <div className="min-w-0 space-y-0.5">
                        <p className="text-sm font-medium text-foreground">
                          {proposal.title}
                        </p>
                        <p className="text-xs text-muted-foreground">
                          {proposal.previewSummary}
                        </p>
                      </div>
                      <div className="flex shrink-0 items-center gap-2">
                        <Button
                          type="button"
                          size="sm"
                          disabled={proposalBusyId === proposal.id}
                          onClick={() =>
                            handleResolveProposal(proposal, "confirmed")
                          }
                          className="min-h-10 text-xs"
                        >
                          Setujui
                        </Button>
                        <Button
                          type="button"
                          size="sm"
                          variant="outline"
                          disabled={proposalBusyId === proposal.id}
                          onClick={() =>
                            handleResolveProposal(proposal, "dismissed")
                          }
                          className="min-h-10 text-xs"
                        >
                          Tolak
                        </Button>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {recommendations.length === 0 ? (
              <EmptyState
                title="Belum ada rekomendasi aktif"
                description="Klik Analisis untuk mengevaluasi pola kerja, progres tujuan, dan koneksi konteks."
              />
            ) : (
              <div className="divide-y divide-border rounded-xl border border-border bg-surface">
                {recommendations.map((rec) => (
                  <div key={rec.id} className="space-y-2.5 p-4 sm:p-5">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex flex-wrap items-center gap-2">
                        <span
                          className={cn(
                            "rounded-full px-2 py-0.5 font-mono text-[10px] font-medium uppercase tracking-wider",
                            rec.generationMethod === "ai_assisted"
                              ? "bg-lavender/15 text-lavender"
                              : "bg-muted text-muted-foreground"
                          )}
                        >
                          {rec.generationMethod === "ai_assisted"
                            ? "Berbantuan AI"
                            : "Deterministik"}
                        </span>
                        <span className="font-mono text-[11px] text-muted-foreground">
                          {rec.category.replace(/_/g, " ")} · skor {rec.rankScore}
                        </span>
                      </div>
                      <span className="font-mono text-[11px] text-muted-foreground">
                        {rec.updatedAt}
                      </span>
                    </div>

                    <div>
                      <h3
                        id="recommended-heading"
                        className="text-sm font-medium text-foreground"
                      >
                        {rec.title}
                      </h3>
                      <MarkdownContent
                        content={rec.description}
                        className="mt-1 text-sm text-muted-foreground"
                      />
                    </div>

                    {rec.supportingEvidence.facts.length > 0 && (
                      <ul className="space-y-0.5 border-l-2 border-border pl-3 text-[11px] text-muted-foreground">
                        {rec.supportingEvidence.facts.slice(0, 2).map((fact, idx) => (
                          <li key={idx}>Fakta: {fact}</li>
                        ))}
                      </ul>
                    )}

                    <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <Button
                          type="button"
                          size="sm"
                          variant="outline"
                          disabled={recBusyId === rec.id}
                          onClick={() =>
                            handleRecommendationFeedback(rec.id, "accepted")
                          }
                          className="min-h-9 text-xs"
                        >
                          Terima
                        </Button>
                        <Button
                          type="button"
                          size="sm"
                          variant="ghost"
                          disabled={recBusyId === rec.id}
                          onClick={() =>
                            handleRecommendationFeedback(rec.id, "snoozed")
                          }
                          className="min-h-9 text-xs"
                        >
                          Tunda 24j
                        </Button>
                        <Button
                          type="button"
                          size="sm"
                          variant="ghost"
                          disabled={recBusyId === rec.id}
                          onClick={() =>
                            handleRecommendationFeedback(rec.id, "dismissed")
                          }
                          className="min-h-9 text-xs"
                        >
                          Abaikan
                        </Button>
                      </div>
                      <div className="flex items-center gap-1">
                        <Button
                          type="button"
                          size="sm"
                          variant="ghost"
                          disabled={recBusyId === rec.id}
                          onClick={() =>
                            handleRecommendationFeedback(rec.id, "useful")
                          }
                          className="min-h-9 px-2 text-xs text-muted-foreground"
                        >
                          Bermanfaat
                        </Button>
                        <Button
                          type="button"
                          size="sm"
                          variant="ghost"
                          disabled={recBusyId === rec.id}
                          onClick={() =>
                            handleRecommendationFeedback(rec.id, "not_useful")
                          }
                          className="min-h-9 px-2 text-xs text-muted-foreground"
                        >
                          Kurang tepat
                        </Button>
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </section>

          {/* Items that need attention (Real Intelligence Insights + Fallback Attention) */}
          <section aria-labelledby="attention-heading">
            <SectionHeader
              title="Perlu Perhatian"
              count={insights.length > 0 ? insights.length : attentionItems.length}
              action={
                <div className="flex items-center gap-2">
                  {lastCheckAt && (
                    <span className="hidden font-mono text-[11px] text-muted-foreground sm:inline">
                      Diperiksa {lastCheckAt}
                    </span>
                  )}
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    disabled={checkingRules}
                    onClick={handleRunCheck}
                    className="min-h-10 gap-1.5 text-xs"
                  >
                    <RefreshCw
                      className={cn(
                        "size-3.5",
                        checkingRules && "animate-spin"
                      )}
                    />
                    <span>{checkingRules ? "Memeriksa..." : "Periksa"}</span>
                  </Button>
                </div>
              }
            />
            {checkNotice && (
              <p className="mb-3 font-mono text-[11px] text-lavender">
                {checkNotice}
              </p>
            )}
            {insights.length === 0 && attentionItems.length === 0 ? (
              <EmptyState
                title="Tidak ada hal mendesak saat ini"
                description="Jalankan pemeriksaan kecerdasan deterministik atau tambahkan tugas bertenggat untuk memunculkan sinyal proaktif."
              />
            ) : insights.length > 0 ? (
              <div
                id="attention-heading"
                className="divide-y divide-border border-y border-border"
              >
                {insights.map((insight) => (
                  <div
                    key={insight.id}
                    className="space-y-2.5 py-3.5 sm:px-2"
                  >
                    <div className="flex items-start justify-between gap-3">
                      <div className="min-w-0 space-y-1">
                        <div className="flex flex-wrap items-center gap-2">
                          <span
                            aria-hidden="true"
                            className={cn(
                              "size-1.5 shrink-0 rounded-full",
                              insight.priority === "critical"
                                ? "bg-destructive"
                                : insight.priority === "high"
                                  ? "bg-lavender"
                                  : "bg-muted-foreground"
                            )}
                          />
                          <span className="text-sm font-medium text-foreground">
                            {insight.title}
                          </span>
                          {insight.status === "new" && (
                            <span className="rounded bg-lavender-soft px-1.5 py-0.5 font-mono text-[10px] text-foreground">
                              BARU
                            </span>
                          )}
                        </div>
                        <MarkdownContent
                          content={insight.description}
                          className="pl-3.5 text-sm text-muted-foreground"
                        />
                      </div>
                      <span className="shrink-0 rounded-md border border-border bg-surface-subtle px-2 py-0.5 font-mono text-[10px] uppercase text-muted-foreground">
                        {insight.priority}
                      </span>
                    </div>

                    <div className="flex flex-wrap items-center justify-between gap-2 pl-3.5">
                      <span className="font-mono text-[11px] text-muted-foreground">
                        {insight.source} · {insight.timestamp}
                      </span>
                      <div className="flex flex-wrap items-center gap-1.5">
                        {insight.relatedUrl && (
                          <Link
                            href={insight.relatedUrl}
                            target={
                              insight.relatedUrl.startsWith("http")
                                ? "_blank"
                                : undefined
                            }
                            className="inline-flex min-h-9 items-center gap-1 rounded-md border border-border px-2.5 text-xs text-foreground hover:bg-accent"
                          >
                            <span>Buka</span>
                            <ExternalLink className="size-3" />
                          </Link>
                        )}
                        {insight.status === "new" && (
                          <Button
                            type="button"
                            size="sm"
                            variant="ghost"
                            disabled={insightBusyId === insight.id}
                            onClick={() =>
                              handleInsightAction(insight.id, "read")
                            }
                            className="min-h-9 px-2 text-xs text-muted-foreground hover:text-foreground"
                          >
                            <Check className="mr-1 size-3" />
                            Dibaca
                          </Button>
                        )}
                        <Button
                          type="button"
                          size="sm"
                          variant="ghost"
                          disabled={insightBusyId === insight.id}
                          onClick={() =>
                            handleInsightAction(insight.id, "snoozed")
                          }
                          className="min-h-9 px-2 text-xs text-muted-foreground hover:text-foreground"
                        >
                          <Clock className="mr-1 size-3" />
                          Tunda 4j
                        </Button>
                        <Button
                          type="button"
                          size="sm"
                          variant="ghost"
                          disabled={insightBusyId === insight.id}
                          onClick={() =>
                            handleInsightAction(insight.id, "dismissed")
                          }
                          className="min-h-9 px-2 text-xs text-muted-foreground hover:text-destructive"
                        >
                          <X className="mr-1 size-3" />
                          Abaikan
                        </Button>
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            ) : (
              <div
                id="attention-heading"
                className="divide-y divide-border border-y border-border"
              >
                {attentionItems.map((item) => (
                  <Link
                    key={item.id}
                    href="/projects"
                    className="group flex min-h-14 items-start justify-between gap-4 py-3.5 transition-colors hover:bg-surface-subtle/60 sm:px-2"
                  >
                    <div className="min-w-0 space-y-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <span
                          aria-hidden="true"
                          className={cn(
                            "size-1.5 shrink-0 rounded-full",
                            item.severity === "urgent"
                              ? "bg-destructive"
                              : item.severity === "warning"
                                ? "bg-lavender"
                                : "bg-muted-foreground"
                          )}
                        />
                        <span className="text-sm font-medium text-foreground group-hover:underline">
                          {item.title}
                        </span>
                      </div>
                      <p className="pl-3.5 text-xs leading-relaxed text-muted-foreground">
                        {item.reason}
                      </p>
                    </div>

                    <div className="flex shrink-0 flex-col items-end gap-1">
                      <span
                        className={cn(
                          "rounded-md border px-2 py-0.5 font-mono text-[11px]",
                          item.severity === "urgent"
                            ? "border-destructive/40 bg-destructive/10 text-destructive"
                            : item.severity === "warning"
                              ? "border-lavender/40 bg-lavender-soft text-foreground"
                              : "border-border bg-surface-subtle text-muted-foreground"
                        )}
                      >
                        {item.dueLabel}
                      </span>
                      <span className="font-mono text-[10px] text-muted-foreground">
                        {item.projectName}
                      </span>
                    </div>
                  </Link>
                ))}
              </div>
            )}
          </section>

          {/* Suggested priorities */}
          <section aria-labelledby="priorities-heading">
            <SectionHeader
              title="Prioritas & Tugas Terbuka"
              count={`${priorityTasks.filter((p) => p.completed).length}/${priorityTasks.length}`}
            />
            {taskError && (
              <p role="alert" className="mb-3 text-xs text-destructive">
                {taskError}
              </p>
            )}
            {priorityTasks.length === 0 ? (
              <EmptyState
                title="Belum ada tugas"
                description="Gunakan Catat Cepat atau buka Proyek untuk menambahkan tugas pertamamu."
                action={
                  <Link
                    href="/projects"
                    className="inline-flex min-h-11 items-center rounded-lg border border-border bg-surface px-4 text-sm font-medium text-foreground hover:bg-accent"
                  >
                    Buka Proyek
                  </Link>
                }
              />
            ) : (
              <div
                id="priorities-heading"
                className="divide-y divide-border border-y border-border"
              >
                {priorityTasks.map((item) => (
                  <button
                    key={item.id}
                    type="button"
                    disabled={togglingId === item.id}
                    onClick={() => handleTogglePriority(item.id)}
                    aria-pressed={item.completed}
                    className="flex min-h-14 w-full items-start gap-3 py-3.5 text-left transition-colors hover:bg-surface-subtle/60 disabled:opacity-60 sm:px-2"
                  >
                    <span
                      className={cn(
                        "mt-0.5 flex size-5 shrink-0 items-center justify-center rounded-md border transition-colors",
                        item.completed
                          ? "border-lavender bg-lavender text-primary-foreground"
                          : "border-input bg-transparent"
                      )}
                    >
                      {item.completed && <Check className="size-3.5" />}
                    </span>
                    <div className="min-w-0 flex-1 space-y-0.5">
                      <p
                        className={cn(
                          "text-sm font-medium",
                          item.completed
                            ? "text-muted-foreground line-through"
                            : "text-foreground"
                        )}
                      >
                        {item.title}
                      </p>
                      <p className="font-mono text-[11px] text-muted-foreground">
                        {item.projectName ?? "Tugas Personal"} · {item.dueLabel}
                        {item.isPriority ? " · Prioritas" : ""}
                      </p>
                    </div>
                  </button>
                ))}
              </div>
            )}
          </section>
        </div>

        {/* Secondary column: Quick Capture + Jawir Shortcut + Recent Activity */}
        <div className="min-w-0 space-y-10">
          <section aria-labelledby="capture-heading">
            <SectionHeader
              title="Catat Cepat"
              action={
                <div className="flex gap-1">
                  {(["note", "task"] as const).map((kind) => (
                    <button
                      key={kind}
                      type="button"
                      onClick={() => setCaptureKind(kind)}
                      className={cn(
                        "rounded-md px-2 py-0.5 font-mono text-[11px] transition-colors",
                        captureKind === kind
                          ? "bg-lavender-soft text-foreground"
                          : "text-muted-foreground hover:text-foreground"
                      )}
                    >
                      {kind === "task" ? "Tugas" : "Catatan"}
                    </button>
                  ))}
                </div>
              }
            />
            <form
              id="capture-heading"
              onSubmit={handleQuickCapture}
              className="space-y-3 rounded-xl border border-border bg-surface p-4"
            >
              <label htmlFor="home-quick-capture" className="sr-only">
                Simpan catatan atau tugas
              </label>
              <div className="flex gap-2">
                <Input
                  id="home-quick-capture"
                  value={captureText}
                  onChange={(e) => setCaptureText(e.target.value)}
                  placeholder={
                    captureKind === "task"
                      ? "Tambah tugas prioritas..."
                      : "Tulis catatan atau ide singkat..."
                  }
                  className="min-h-11 flex-1 bg-background"
                />
                <Button
                  type="submit"
                  disabled={!captureText.trim() || capturePending}
                  className="min-h-11 shrink-0 gap-1.5 px-3.5"
                >
                  <Plus className="size-4" />
                  <span>{capturePending ? "..." : "Tambah"}</span>
                </Button>
              </div>

              {captureFeedback && (
                <p
                  role={captureFeedback.type === "error" ? "alert" : "status"}
                  className={cn(
                    "font-mono text-[11px]",
                    captureFeedback.type === "error"
                      ? "text-destructive"
                      : "text-lavender"
                  )}
                >
                  {captureFeedback.message}
                </p>
              )}

              <div className="flex items-center justify-between pt-0.5 text-xs text-muted-foreground">
                <span>Simpan deterministik · 0 panggilan AI</span>
                <Link
                  href="/memory"
                  className="font-medium text-foreground underline-offset-4 hover:underline"
                >
                  Buka Ingatan
                </Link>
              </div>
            </form>
          </section>

          <section aria-labelledby="jarvis-shortcut-heading">
            <SectionHeader title="Perintah JAWIR" />
            <Link
              id="jarvis-shortcut-heading"
              href="/assistant"
              className="group flex min-h-14 items-center justify-between gap-3 rounded-xl border border-border bg-surface-subtle px-4 py-3.5 transition-colors hover:border-lavender/40 hover:bg-surface"
            >
              <div className="flex min-w-0 items-center gap-3">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src="/icons/Icon%20Jawir%20app.png"
                  alt=""
                  aria-hidden="true"
                  className="size-6 shrink-0 rounded-md object-contain"
                />
                <div className="min-w-0 space-y-0.5">
                  <p className="text-sm font-medium text-foreground">
                    Buka ruang perintah JAWIR
                  </p>
                  <p className="truncate text-xs text-muted-foreground">
                    Obrolan, suara, gambar, dokumen &amp; konfirmasi tindakan
                  </p>
                </div>
              </div>
              <ArrowRight className="size-4 shrink-0 text-muted-foreground transition-transform group-hover:translate-x-0.5 group-hover:text-lavender" />
            </Link>
          </section>

          {(importantEmails.length > 0 ||
            recentDriveFiles.length > 0 ||
            recentCalendarEvents.length > 0) && (
          <section aria-labelledby="google-signals-heading">
            <SectionHeader
              title="Sinyal Gmail & Drive"
              count={`${unreadEmailCount} belum dibaca`}
              action={
                <Link
                  href="/settings?section=integrations"
                  className="inline-flex min-h-11 items-center gap-1 text-xs font-medium text-muted-foreground transition-colors hover:text-foreground"
                >
                  <span>Kelola</span>
                  <ArrowRight className="size-3.5" />
                </Link>
              }
            />
              <div
                id="google-signals-heading"
                className="divide-y divide-border border-y border-border"
              >
                {recentCalendarEvents.slice(0, 2).map((evt) => (
                  <div key={evt.id} className="flex items-start justify-between gap-2 py-3">
                    <div className="min-w-0 space-y-0.5">
                      <p className="flex items-center gap-1.5 truncate text-sm font-medium text-foreground">
                        <Calendar className="size-3.5 shrink-0 text-lavender" />
                        <span className="truncate">{evt.title}</span>
                      </p>
                      <p className="font-mono text-[11px] text-muted-foreground">
                        Calendar · {evt.timestamp}
                      </p>
                    </div>
                    {evt.url && (
                      <a
                        href={evt.url}
                        target="_blank"
                        rel="noopener noreferrer"
                        aria-label={`Open ${evt.title}`}
                        className="shrink-0 text-muted-foreground hover:text-foreground"
                      >
                        <ExternalLink className="size-3.5" />
                      </a>
                    )}
                  </div>
                ))}

                {importantEmails.slice(0, 3).map((msg) => (
                  <div key={msg.messageId} className="flex items-start justify-between gap-2 py-3">
                    <button
                      type="button"
                      disabled={emailDetailLoading}
                      onClick={() => handleOpenEmailDetail(msg.messageId)}
                      className="min-w-0 flex-1 space-y-0.5 text-left"
                    >
                      <p className="flex items-center gap-1.5 truncate text-sm font-medium text-foreground hover:underline">
                        <Mail className="size-3.5 shrink-0 text-lavender" />
                        <span className="truncate">{msg.subject}</span>
                      </p>
                      <p className="truncate font-mono text-[11px] text-muted-foreground">
                        {msg.sender} · {msg.isUnread ? "Belum dibaca" : "Dibaca"}
                        {msg.isImportant ? " · Penting" : ""} · {msg.timestamp}
                      </p>
                    </button>
                    <a
                      href={msg.webUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      aria-label={`Open ${msg.subject} in Gmail`}
                      className="shrink-0 text-muted-foreground hover:text-foreground"
                    >
                      <ExternalLink className="size-3.5" />
                    </a>
                  </div>
                ))}

                {recentDriveFiles.slice(0, 2).map((file) => (
                  <div key={file.id} className="flex items-start justify-between gap-2 py-3">
                    <div className="min-w-0 space-y-0.5">
                      <p className="flex items-center gap-1.5 truncate text-sm font-medium text-foreground">
                        <FileText className="size-3.5 shrink-0 text-muted-foreground" />
                        <span className="truncate">{file.name}</span>
                      </p>
                      <p className="font-mono text-[11px] text-muted-foreground">
                        Drive · {file.timestamp}
                      </p>
                    </div>
                    <a
                      href={file.webUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      aria-label={`Open ${file.name} in Drive`}
                      className="shrink-0 text-muted-foreground hover:text-foreground"
                    >
                      <ExternalLink className="size-3.5" />
                    </a>
                  </div>
                ))}
              </div>
          </section>
          )}

          {recentGitHubEvents.length > 0 && (
          <section aria-labelledby="github-activity-heading">
            <SectionHeader
              title="Aktivitas GitHub"
              count={recentGitHubEvents.length}
              action={
                <Link
                  href="/settings?section=integrations"
                  className="inline-flex min-h-11 items-center gap-1 text-xs font-medium text-muted-foreground transition-colors hover:text-foreground"
                >
                  <span>Sinkronkan</span>
                  <ArrowRight className="size-3.5" />
                </Link>
              }
            />
              <div
                id="github-activity-heading"
                className="divide-y divide-border border-y border-border"
              >
                {recentGitHubEvents.map((evt) => (
                  <div key={evt.id} className="space-y-1 py-3">
                    <div className="flex items-start justify-between gap-2">
                      <p className="min-w-0 truncate text-sm font-medium text-foreground">
                        {evt.title}
                      </p>
                      {evt.url && (
                        <a
                          href={evt.url}
                          target="_blank"
                          rel="noopener noreferrer"
                          aria-label={`Open ${evt.title} on GitHub`}
                          className="shrink-0 text-muted-foreground hover:text-foreground"
                        >
                          <ExternalLink className="size-3.5" />
                        </a>
                      )}
                    </div>
                    <p className="font-mono text-[11px] text-muted-foreground">
                      {evt.repoFullName} · {evt.eventType} · {evt.timestamp}
                    </p>
                  </div>
                ))}
              </div>
          </section>
          )}

          <section aria-labelledby="recent-activity-heading">
            <SectionHeader
              title="Aktivitas Terbaru"
              action={
                <Link
                  href="/activity"
                  className="inline-flex min-h-11 items-center gap-1 text-xs font-medium text-muted-foreground transition-colors hover:text-foreground"
                >
                  <span>Lihat semua</span>
                  <ArrowRight className="size-3.5" />
                </Link>
              }
            />
            {recentActivities.length === 0 ? (
              <EmptyState
                title="Belum ada aktivitas"
                description="Tindakan yang kamu lakukan di Proyek, Ingatan, dan Pengaturan akan muncul di sini."
              />
            ) : (
              <div
                id="recent-activity-heading"
                className="divide-y divide-border border-y border-border"
              >
                {recentActivities.map((event) => (
                  <ActivityItem key={event.id} event={event} compact />
                ))}
              </div>
            )}
          </section>
        </div>
      </div>

      <Dialog
        open={Boolean(emailDetail)}
        onOpenChange={(open) => {
          if (!open) setEmailDetail(null);
        }}
      >
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>{emailDetail?.subject}</DialogTitle>
            <DialogDescription>
              {emailDetail?.sender} · Pratinjau metadata (lampiran tidak diunduh)
            </DialogDescription>
          </DialogHeader>
          {emailDetail && (
            <div className="space-y-4 text-sm">
              <p className="leading-relaxed text-muted-foreground">
                {emailDetail.snippet || "Cuplikan pratinjau tidak tersedia."}
              </p>
              <div className="flex flex-wrap gap-1.5">
                {emailDetail.labels.map((label) => (
                  <span
                    key={label}
                    className="rounded-md bg-surface-subtle px-2 py-0.5 font-mono text-[11px] text-muted-foreground"
                  >
                    {label}
                  </span>
                ))}
              </div>
              <a
                href={emailDetail.webUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex min-h-11 items-center gap-2 rounded-lg border border-border bg-surface-subtle px-3.5 text-sm font-medium text-foreground hover:bg-accent"
              >
                <ExternalLink className="size-4" />
                <span>Buka di Gmail</span>
              </a>
            </div>
          )}
        </DialogContent>
      </Dialog>
    </PageContainer>
  );
}
