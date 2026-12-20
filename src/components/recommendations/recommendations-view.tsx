"use client";

import * as React from "react";
import Link from "next/link";
import { ArrowLeft, Plus, RefreshCw } from "lucide-react";
import { PageContainer } from "@/components/layout/page-container";
import { PageHeader } from "@/components/shared/page-header";
import { MarkdownContent } from "@/components/shared/markdown-content";
import { SectionHeader } from "@/components/shared/section-header";
import { EmptyState } from "@/components/shared/empty-state";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  approveGoalPlanAction,
  configureGoalPolicyAction,
  createDecomposedGoalAction,
  executeNextGoalWorkItemAction,
  removeGoalWorkItemAction,
  reviewGoalDeliverableAction,
  revokeGoalScheduledAction,
  updateGoalLifecycleAction,
} from "@/lib/workspace/goal-actions";
import {
  resolveActionProposalAction,
  respondToRecommendationAction,
  runProactiveAnalysisAction,
} from "@/lib/workspace/proactive-actions";
import { translatePriorityId, translateStatusId } from "@/lib/i18n/id";
import type { ContextConnection } from "@/core/proactive/types";
import { cn } from "cn";

interface RecommendationsViewProps {
  timezone: string;
  projects: { id: string; name: string }[];
  goals: {
    id: string;
    title: string;
    description: string;
    priority: string;
    status: string;
    selectedAgentId: string;
    selectedAgentName: string;
    executionPolicyMode: string;
    planApproved: boolean;
    planVersion: number;
    progressPercent: number;
    targetDate: string | null;
    reviewNotes: { evaluatedAt: string; progressPercent: number; summary: string }[];
    checkpointsCount: number;
    milestones: {
      id: string;
      orderIndex: number;
      title: string;
      status: string;
      completionEvidence: string | null;
    }[];
    workItems: {
      id: string;
      orderIndex: number;
      title: string;
      status: string;
      deliverableType: string;
      requiresApproval: boolean;
    }[];
    policy: {
      mode: string;
      scheduledEnabled: boolean;
      expiresAt: string | null;
      runsExecuted: number;
      maxRunCount: number;
      revokedAt: boolean;
    } | null;
    deliverables: {
      id: string;
      title: string;
      deliverableType: string;
      content: string;
      generationMethod: string;
      version: number;
      reviewStatus: string;
      createdAt: string;
    }[];
  }[];
  patterns: {
    id: string;
    patternType: string;
    title: string;
    description: string;
    confidence: string;
    insufficientData: boolean;
    sampleSize: number;
    lastDetectedAt: string;
  }[];
  connections: ContextConnection[];
  recommendations: {
    id: string;
    category: string;
    title: string;
    description: string;
    priority: string;
    rankScore: number;
    status: string;
    generationMethod: string;
    supportingEvidence: {
      facts: string[];
      indicators: string[];
      connections: string[];
    };
    updatedAt: string;
  }[];
  proposals: {
    id: string;
    title: string;
    previewSummary: string;
    status: string;
    paramsHash: string;
    executionResult: string | null;
    createdAt: string;
  }[];
}

export function RecommendationsView({
  timezone,
  goals,
  patterns,
  connections,
  recommendations,
  proposals,
}: RecommendationsViewProps) {
  const [analyzing, setAnalyzing] = React.useState(false);
  const [notice, setNotice] = React.useState<string | null>(null);
  const [goalTitle, setGoalTitle] = React.useState("");
  const [goalDesc, setGoalDesc] = React.useState("");
  const [goalPriority, setGoalPriority] = React.useState<"high" | "medium" | "low">("medium");
  const [goalAgentId, setGoalAgentId] = React.useState("");
  const [goalProjectId] = React.useState("");
  const [goalDate, setGoalDate] = React.useState("");
  const [creatingGoal, setCreatingGoal] = React.useState(false);
  const [busyId, setBusyId] = React.useState<string | null>(null);

  const handleAnalyze = async () => {
    setAnalyzing(true);
    setNotice(null);
    const res = await runProactiveAnalysisAction({ allowAi: true });
    setAnalyzing(false);
    setNotice(
      res.ok
        ? `Mengevaluasi ${res.data.count} rekomendasi (${res.data.aiCallsUsed} panggilan AI).`
        : res.error
    );
  };

  const handleCreateGoal = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!goalTitle.trim()) return;
    setCreatingGoal(true);
    setNotice(null);
    const res = await createDecomposedGoalAction({
      title: goalTitle,
      description: goalDesc || undefined,
      priority: goalPriority,
      targetDate: goalDate || undefined,
      projectId: goalProjectId || undefined,
      preferredAgentId: goalAgentId || undefined,
    });
    setCreatingGoal(false);
    if (!res.ok) {
      setNotice(res.error);
      return;
    }
    setGoalTitle("");
    setGoalDesc("");
    setGoalDate("");
    setNotice(
      `Tujuan dibuat (${res.data.milestonesCount} milestone, ${res.data.workItemsCount} work item). Tinjau dan setujui rencana sebelum eksekusi.`
    );
  };

  return (
    <PageContainer size="wide" className="space-y-10">
      <PageHeader
        meta={`Kecerdasan Proaktif · ${timezone}`}
        title="Rekomendasi & Tujuan"
        description="Saran dari pola kerjamu, target pribadi, dan usulan tindakan yang baru dijalankan setelah kamu setujui."
        actions={
          <div className="flex flex-wrap items-center gap-2">
            <Button
              type="button"
              size="sm"
              variant="outline"
              disabled={analyzing}
              onClick={handleAnalyze}
              className="min-h-11 gap-1.5"
            >
              <RefreshCw
                className={cn("size-4", analyzing && "animate-spin")}
              />
              <span>{analyzing ? "Menganalisis..." : "Jalankan Analisis"}</span>
            </Button>
            <Link
              href="/"
              className="inline-flex min-h-11 items-center gap-2 rounded-lg border border-border bg-surface px-3.5 text-sm font-medium text-foreground transition-colors hover:bg-accent"
            >
              <ArrowLeft className="size-4 text-muted-foreground" />
              <span>Beranda</span>
            </Link>
          </div>
        }
      />

      {notice && <p className="font-mono text-xs text-lavender">{notice}</p>}

      {/* Lightweight Personal Goals */}
      <section aria-labelledby="goals-heading" className="space-y-4">
        <SectionHeader title="Tujuan Personal" count={goals.length} />

        <form
          onSubmit={handleCreateGoal}
          className="grid gap-3 rounded-xl border border-border bg-surface p-4 sm:grid-cols-[1.5fr_1fr_1fr_1fr_auto] sm:items-end"
        >
          <div className="space-y-1">
            <label htmlFor="goal-title" className="text-xs font-medium text-foreground">
              Tujuan Baru
            </label>
            <Input
              id="goal-title"
              placeholder="cth. Siapkan ide konten mingguan"
              value={goalTitle}
              onChange={(e) => setGoalTitle(e.target.value)}
              className="min-h-10 bg-background"
            />
          </div>
          <div className="space-y-1">
            <label htmlFor="goal-agent" className="text-xs font-medium text-foreground">
              Agen Utama
            </label>
            <select
              id="goal-agent"
              value={goalAgentId}
              onChange={(e) => setGoalAgentId(e.target.value)}
              className="h-10 w-full rounded-md border border-border bg-background px-3 text-xs text-foreground"
            >
              <option value="">Otomatis</option>
              <option value="planning_agent">Agen Perencanaan</option>
              <option value="creative_agent">Agen Kreatif</option>
              <option value="coding_agent">Agen Pengembangan</option>
              <option value="research_agent">Agen Riset</option>
              <option value="analyst_agent">Agen Analisis</option>
              <option value="memory_agent">Agen Ingatan</option>
            </select>
          </div>
          <div className="space-y-1">
            <label htmlFor="goal-priority" className="text-xs font-medium text-foreground">
              Prioritas
            </label>
            <select
              id="goal-priority"
              value={goalPriority}
              onChange={(e) =>
                setGoalPriority(e.target.value as "high" | "medium" | "low")
              }
              className="h-10 w-full rounded-md border border-border bg-background px-3 text-xs text-foreground"
            >
              <option value="high">Tinggi</option>
              <option value="medium">Sedang</option>
              <option value="low">Rendah</option>
            </select>
          </div>
          <div className="space-y-1">
            <label htmlFor="goal-date" className="text-xs font-medium text-foreground">
              Tanggal Target
            </label>
            <Input
              id="goal-date"
              type="date"
              value={goalDate}
              onChange={(e) => setGoalDate(e.target.value)}
              className="min-h-10 bg-background font-mono text-xs"
            />
          </div>
          <Button type="submit" disabled={creatingGoal} className="min-h-10 gap-1.5">
            <Plus className="size-4" />
            <span>{creatingGoal ? "Menyimpan..." : "Tambah Tujuan"}</span>
          </Button>
        </form>

        {goals.length === 0 ? (
          <EmptyState
            title="Belum ada tujuan personal"
            description="Tambahkan tujuan untuk memecahnya menjadi milestone, work item, dan deliverable terstruktur."
          />
        ) : (
          <div className="divide-y divide-border rounded-xl border border-border bg-surface">
            {goals.map((g) => (
              <div key={g.id} className="space-y-3 p-4 sm:p-5">
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div className="space-y-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <h3 className="text-sm font-medium text-foreground">{g.title}</h3>
                      <span className="rounded-full bg-lavender/15 px-2 py-0.5 font-mono text-[10px] uppercase text-lavender">
                        {translateStatusId(g.status)}
                      </span>
                      <span className="rounded border border-border bg-background px-2 py-0.5 font-mono text-[10px] text-muted-foreground">
                        {g.selectedAgentName} · {translatePriorityId(g.priority)} · v{g.planVersion}
                      </span>
                    </div>
                    <p className="font-mono text-[11px] text-muted-foreground">
                      Mode: {g.executionPolicyMode}
                      {g.targetDate ? ` · Target: ${g.targetDate}` : ""}
                      {g.checkpointsCount > 0 ? ` · ${g.checkpointsCount} checkpoint` : ""}
                      {g.policy?.scheduledEnabled
                        ? ` · Terjadwal (${g.policy.runsExecuted}/${g.policy.maxRunCount} run${g.policy.expiresAt ? `, exp ${g.policy.expiresAt}` : ""})`
                        : ""}
                    </p>
                  </div>
                  <div className="flex flex-wrap items-center gap-1.5">
                    <span className="font-mono text-xs text-lavender">
                      {g.progressPercent}%
                    </span>
                    {!g.planApproved && g.status !== "cancelled" && (
                      <>
                        <Button
                          type="button"
                          size="sm"
                          disabled={busyId === g.id}
                          onClick={async () => {
                            setBusyId(g.id);
                            const res = await approveGoalPlanAction({
                              goalId: g.id,
                              approved: true,
                            });
                            setBusyId(null);
                            setNotice(
                              res.ok ? "Rencana tujuan disetujui." : res.error
                            );
                          }}
                          className="min-h-9 text-xs"
                        >
                          Setujui Rencana
                        </Button>
                        <Button
                          type="button"
                          size="sm"
                          variant="outline"
                          disabled={busyId === g.id}
                          onClick={async () => {
                            setBusyId(g.id);
                            const res = await approveGoalPlanAction({
                              goalId: g.id,
                              approved: false,
                            });
                            setBusyId(null);
                            setNotice(res.ok ? "Rencana ditolak (Draft)." : res.error);
                          }}
                          className="min-h-9 text-xs"
                        >
                          Tolak
                        </Button>
                      </>
                    )}
                    {g.planApproved && g.status === "active" && (
                      <>
                        <Button
                          type="button"
                          size="sm"
                          disabled={busyId === g.id}
                          onClick={async () => {
                            setBusyId(g.id);
                            const res = await executeNextGoalWorkItemAction(g.id);
                            setBusyId(null);
                            setNotice(
                              res.ok
                                ? `Selesai: "${res.data.workItemTitle}" (${res.data.goalProgressPercent}%, ${res.data.aiCallsUsed} AI).`
                                : res.error
                            );
                          }}
                          className="min-h-9 text-xs"
                        >
                          {busyId === g.id ? "Menjalankan..." : "Jalankan Langkah Berikutnya"}
                        </Button>
                        <Button
                          type="button"
                          size="sm"
                          variant="outline"
                          disabled={busyId === g.id}
                          onClick={async () => {
                            setBusyId(g.id);
                            await updateGoalLifecycleAction({
                              goalId: g.id,
                              status: "paused",
                            });
                            setBusyId(null);
                          }}
                          className="min-h-9 text-xs"
                        >
                          Jeda
                        </Button>
                      </>
                    )}
                    {g.status === "paused" && (
                      <Button
                        type="button"
                        size="sm"
                        variant="outline"
                        disabled={busyId === g.id}
                        onClick={async () => {
                          setBusyId(g.id);
                          await updateGoalLifecycleAction({
                            goalId: g.id,
                            status: "active",
                          });
                          setBusyId(null);
                        }}
                        className="min-h-9 text-xs"
                      >
                        Lanjutkan
                      </Button>
                    )}
                    {g.status !== "cancelled" && g.status !== "completed" && (
                      <Button
                        type="button"
                        size="sm"
                        variant="ghost"
                        disabled={busyId === g.id}
                        onClick={async () => {
                          setBusyId(g.id);
                          await updateGoalLifecycleAction({
                            goalId: g.id,
                            status: "cancelled",
                          });
                          setBusyId(null);
                        }}
                        className="min-h-9 text-xs text-muted-foreground hover:text-destructive"
                      >
                        Batalkan
                      </Button>
                    )}
                  </div>
                </div>

                <div className="h-1.5 w-full overflow-hidden rounded-full bg-muted">
                  <div
                    className="h-full bg-lavender"
                    style={{ width: `${g.progressPercent}%` }}
                  />
                </div>

                {/* Execution Policy Controls */}
                {g.status !== "cancelled" && g.status !== "completed" && (
                  <div className="flex flex-wrap items-center gap-2 text-xs">
                    <select
                      aria-label={`Mode eksekusi untuk ${g.title}`}
                      value={g.executionPolicyMode}
                      onChange={async (e) => {
                        const mode = e.target.value;
                        const res = await configureGoalPolicyAction({
                          goalId: g.id,
                          mode,
                          scheduledEnabled: mode === "scheduled_proactive",
                          expiresInDays: 7,
                        });
                        setNotice(
                          res.ok
                            ? `Kebijakan eksekusi diubah ke ${mode}.`
                            : res.error
                        );
                      }}
                      className="min-h-8 rounded border border-border bg-background px-2 font-mono text-[11px]"
                    >
                      <option value="manual">Manual</option>
                      <option value="semi_automatic">Semi-Otomatis</option>
                      <option value="scheduled_proactive">Terjadwal Proaktif</option>
                    </select>
                    {g.policy?.scheduledEnabled && (
                      <Button
                        type="button"
                        size="sm"
                        variant="ghost"
                        onClick={async () => {
                          await revokeGoalScheduledAction(g.id);
                          setNotice("Otorisasi terjadwal dicabut.");
                        }}
                        className="min-h-8 text-[11px] text-destructive"
                      >
                        Nonaktifkan Otomatisasi
                      </Button>
                    )}
                  </div>
                )}

                {/* Milestones & Work Items */}
                {g.milestones.length > 0 && (
                  <div className="space-y-2 rounded-lg border border-border bg-background p-3">
                    <p className="font-mono text-[10px] uppercase tracking-wider text-muted-foreground">
                      Milestone &amp; Rencana Kerja
                    </p>
                    {g.milestones.map((ms) => (
                      <div key={ms.id} className="space-y-1 text-xs">
                        <div className="flex items-center justify-between gap-2">
                          <span className="font-medium text-foreground">
                            {ms.orderIndex + 1}. {ms.title}
                          </span>
                          <span className="font-mono text-[10px] text-muted-foreground">
                            {translateStatusId(ms.status)}
                          </span>
                        </div>
                      </div>
                    ))}
                    {g.workItems.map((wi) => (
                      <div
                        key={wi.id}
                        className="flex items-center justify-between gap-2 border-t border-border/60 pt-1.5 text-[11px]"
                      >
                        <span className="text-muted-foreground">
                          • {wi.title}{" "}
                          <span className="font-mono text-[10px]">
                            ({translateStatusId(wi.status)})
                          </span>
                        </span>
                        {wi.status === "pending" && (
                          <button
                            type="button"
                            onClick={async () => {
                              await removeGoalWorkItemAction({
                                goalId: g.id,
                                workItemId: wi.id,
                              });
                              setNotice("Langkah pekerjaan dihapus dari rencana.");
                            }}
                            className="font-mono text-[10px] text-muted-foreground hover:text-destructive"
                          >
                            Hapus
                          </button>
                        )}
                      </div>
                    ))}
                  </div>
                )}

                {/* Deliverables */}
                {g.deliverables.length > 0 && (
                  <div className="space-y-2 rounded-lg border border-lavender/30 bg-lavender/5 p-3">
                    <p className="font-mono text-[10px] uppercase tracking-wider text-lavender">
                      Deliverable ({g.deliverables.length})
                    </p>
                    {g.deliverables.map((del) => (
                      <div key={del.id} className="space-y-1.5 border-t border-border/50 pt-2 first:border-t-0 first:pt-0">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <span className="text-xs font-medium text-foreground">
                            {del.title}
                          </span>
                          <span className="font-mono text-[10px] text-muted-foreground">
                            {del.generationMethod === "ai_assisted" ? "Berbantuan AI" : "Deterministik"} · v{del.version} · {del.createdAt}
                          </span>
                        </div>
                        <MarkdownContent
                          content={del.content}
                          className="text-sm text-muted-foreground"
                        />
                        <div className="flex flex-wrap gap-1.5">
                          <Button
                            type="button"
                            size="sm"
                            variant="outline"
                            onClick={() => {
                              navigator.clipboard?.writeText(del.content);
                              setNotice("Deliverable disalin ke papan klip.");
                            }}
                            className="min-h-8 text-[11px]"
                          >
                            Salin
                          </Button>
                          {del.reviewStatus === "pending_review" && (
                            <Button
                              type="button"
                              size="sm"
                              variant="ghost"
                              onClick={async () => {
                                await reviewGoalDeliverableAction({
                                  deliverableId: del.id,
                                  reviewStatus: "accepted",
                                });
                                setNotice("Deliverable ditandai diterima.");
                              }}
                              className="min-h-8 text-[11px]"
                            >
                              Tandai Diterima
                            </Button>
                          )}
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            ))}
          </div>
        )}
      </section>

      {/* Recommendations History */}
      <section aria-labelledby="rec-history-heading" className="space-y-4">
        <SectionHeader
          title="Riwayat Rekomendasi"
          count={recommendations.length}
        />
        {recommendations.length === 0 ? (
          <EmptyState
            title="Belum ada rekomendasi tercatat"
            description="Jalankan Analisis di atas untuk mengevaluasi pola dan membuat rekomendasi berbasis bukti."
          />
        ) : (
          <div className="divide-y divide-border rounded-xl border border-border bg-surface">
            {recommendations.map((rec) => (
              <div key={rec.id} className="space-y-2 p-4 sm:p-5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex flex-wrap items-center gap-2">
                    <span
                      className={cn(
                        "rounded-full px-2 py-0.5 font-mono text-[10px] uppercase tracking-wider",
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
                      {rec.category.replace(/_/g, " ")} · {rec.status} · skor{" "}
                      {rec.rankScore}
                    </span>
                  </div>
                  <span className="font-mono text-[11px] text-muted-foreground">
                    {rec.updatedAt}
                  </span>
                </div>
                <h3 className="text-sm font-medium text-foreground">
                  {rec.title}
                </h3>
                <MarkdownContent
                  content={rec.description}
                  className="text-sm text-muted-foreground"
                />
                {rec.supportingEvidence.facts.length > 0 && (
                  <ul className="space-y-0.5 border-l-2 border-border pl-3 text-[11px] text-muted-foreground">
                    {rec.supportingEvidence.facts.map((f, i) => (
                      <li key={i}>Fakta: {f}</li>
                    ))}
                  </ul>
                )}
                {rec.status === "active" && (
                  <div className="flex flex-wrap gap-1.5 pt-1">
                    <Button
                      type="button"
                      size="sm"
                      variant="outline"
                      onClick={() =>
                        respondToRecommendationAction({
                          recommendationId: rec.id,
                          action: "accepted",
                        })
                      }
                      className="min-h-9 text-xs"
                    >
                      Terima
                    </Button>
                    <Button
                      type="button"
                      size="sm"
                      variant="ghost"
                      onClick={() =>
                        respondToRecommendationAction({
                          recommendationId: rec.id,
                          action: "dismissed",
                        })
                      }
                      className="min-h-9 text-xs"
                    >
                      Abaikan
                    </Button>
                  </div>
                )}
              </div>
            ))}
          </div>
        )}
      </section>

      {/* Action Proposals */}
      {proposals.length > 0 && (
        <section aria-labelledby="proposals-heading" className="space-y-4">
          <SectionHeader title="Usulan Aksi" count={proposals.length} />
          <div className="divide-y divide-border rounded-xl border border-border bg-surface">
            {proposals.map((p) => (
              <div
                key={p.id}
                className="flex flex-col gap-2 p-4 sm:flex-row sm:items-center sm:justify-between"
              >
                <div className="space-y-0.5">
                  <p className="text-sm font-medium text-foreground">
                    {p.title}{" "}
                    <span className="font-mono text-[11px] text-muted-foreground">
                      ({p.status})
                    </span>
                  </p>
                  <p className="text-xs text-muted-foreground">
                    {p.executionResult || p.previewSummary}
                  </p>
                </div>
                {p.status === "pending" && (
                  <div className="flex items-center gap-2">
                    <Button
                      type="button"
                      size="sm"
                      onClick={() =>
                        resolveActionProposalAction({
                          proposalId: p.id,
                          decision: "confirmed",
                          expectedParamsHash: p.paramsHash,
                        })
                      }
                      className="min-h-9 text-xs"
                    >
                      Setujui
                    </Button>
                    <Button
                      type="button"
                      size="sm"
                      variant="outline"
                      onClick={() =>
                        resolveActionProposalAction({
                          proposalId: p.id,
                          decision: "dismissed",
                          expectedParamsHash: p.paramsHash,
                        })
                      }
                      className="min-h-9 text-xs"
                    >
                      Tolak
                    </Button>
                  </div>
                )}
              </div>
            ))}
          </div>
        </section>
      )}

      {/* Patterns & Context Connections */}
      <div className="grid gap-8 lg:grid-cols-2">
        <section aria-labelledby="patterns-heading" className="space-y-3">
          <SectionHeader title="Pola Terdeteksi" count={patterns.length} />
          <div className="divide-y divide-border rounded-xl border border-border bg-surface">
            {patterns.length === 0 ? (
              <p className="p-4 text-xs text-muted-foreground">
                Belum ada pola yang dievaluasi.
              </p>
            ) : (
              patterns.map((p) => (
                <div key={p.id} className="space-y-1 p-4">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-medium text-foreground">
                      {p.title}
                    </span>
                    <span className="font-mono text-[10px] text-muted-foreground">
                      {p.insufficientData
                        ? "Data belum cukup"
                        : `${p.confidence} · n=${p.sampleSize}`}
                    </span>
                  </div>
                  <MarkdownContent
                    content={p.description}
                    className="text-sm text-muted-foreground"
                  />
                </div>
              ))
            )}
          </div>
        </section>

        <section aria-labelledby="connections-heading" className="space-y-3">
          <SectionHeader
            title="Koneksi Konteks"
            count={connections.length}
          />
          <div className="divide-y divide-border rounded-xl border border-border bg-surface">
            {connections.length === 0 ? (
              <p className="p-4 text-xs text-muted-foreground">
                Belum ada keterkaitan lintas konteks yang ditemukan.
              </p>
            ) : (
              connections.slice(0, 8).map((c, idx) => (
                <div key={idx} className="space-y-1 p-4">
                  <p className="text-xs font-medium text-foreground">
                    {c.sourceTitle} ↔ {c.targetTitle}
                  </p>
                  <p className="text-xs text-muted-foreground">{c.reason}</p>
                </div>
              ))
            )}
          </div>
        </section>
      </div>
    </PageContainer>
  );
}
