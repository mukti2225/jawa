"use client";

import * as React from "react";
import Link from "next/link";
import { ArrowLeft, Plus, RefreshCw } from "lucide-react";
import { PageContainer } from "@/components/layout/page-container";
import { PageHeader } from "@/components/shared/page-header";
import { SectionHeader } from "@/components/shared/section-header";
import { EmptyState } from "@/components/shared/empty-state";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  createGoalAction,
  resolveActionProposalAction,
  respondToRecommendationAction,
  runProactiveAnalysisAction,
  updateGoalStatusAction,
} from "@/lib/workspace/proactive-actions";
import type { ContextConnection } from "@/core/proactive/types";
import { cn } from "cn";

interface RecommendationsViewProps {
  timezone: string;
  projects: { id: string; name: string }[];
  goals: {
    id: string;
    title: string;
    description: string;
    status: string;
    progressPercent: number;
    targetDate: string | null;
    reviewNotes: { evaluatedAt: string; progressPercent: number; summary: string }[];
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
  projects,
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
  const [goalProjectId, setGoalProjectId] = React.useState("");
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
        ? `Evaluated ${res.data.count} recommendation(s) (${res.data.aiCallsUsed} AI call).`
        : res.error
    );
  };

  const handleCreateGoal = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!goalTitle.trim()) return;
    setCreatingGoal(true);
    setNotice(null);
    const res = await createGoalAction({
      title: goalTitle,
      description: goalDesc || undefined,
      targetDate: goalDate || undefined,
      projectId: goalProjectId || undefined,
    });
    setCreatingGoal(false);
    if (!res.ok) {
      setNotice(res.error);
      return;
    }
    setGoalTitle("");
    setGoalDesc("");
    setGoalDate("");
    setNotice("Goal created and progress calculated.");
  };

  return (
    <PageContainer size="wide" className="space-y-10">
      <PageHeader
        meta={`Proactive Intelligence · ${timezone}`}
        title="Recommendations & Goals"
        description="Pattern recognition, context connections, personal goals, and confirmation-gated action proposals."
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
              <span>{analyzing ? "Analyzing..." : "Run Analysis"}</span>
            </Button>
            <Link
              href="/"
              className="inline-flex min-h-11 items-center gap-2 rounded-lg border border-border bg-surface px-3.5 text-sm font-medium text-foreground transition-colors hover:bg-accent"
            >
              <ArrowLeft className="size-4 text-muted-foreground" />
              <span>Home</span>
            </Link>
          </div>
        }
      />

      {notice && <p className="font-mono text-xs text-lavender">{notice}</p>}

      {/* Lightweight Personal Goals */}
      <section aria-labelledby="goals-heading" className="space-y-4">
        <SectionHeader title="Personal Goals" count={goals.length} />

        <form
          onSubmit={handleCreateGoal}
          className="grid gap-3 rounded-xl border border-border bg-surface p-4 sm:grid-cols-[1.5fr_1fr_1fr_auto] sm:items-end"
        >
          <div className="space-y-1">
            <label htmlFor="goal-title" className="text-xs font-medium text-foreground">
              New Goal
            </label>
            <Input
              id="goal-title"
              placeholder="e.g. Ship JARVIS Phase 06"
              value={goalTitle}
              onChange={(e) => setGoalTitle(e.target.value)}
              className="min-h-10 bg-background"
            />
          </div>
          <div className="space-y-1">
            <label htmlFor="goal-project" className="text-xs font-medium text-foreground">
              Linked Project
            </label>
            <select
              id="goal-project"
              value={goalProjectId}
              onChange={(e) => setGoalProjectId(e.target.value)}
              className="h-10 w-full rounded-md border border-border bg-background px-3 text-xs text-foreground"
            >
              <option value="">None</option>
              {projects.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.name}
                </option>
              ))}
            </select>
          </div>
          <div className="space-y-1">
            <label htmlFor="goal-date" className="text-xs font-medium text-foreground">
              Target Date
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
            <span>{creatingGoal ? "Saving..." : "Add Goal"}</span>
          </Button>
        </form>

        {goals.length === 0 ? (
          <EmptyState
            title="No personal goals yet"
            description="Add a goal and link a project to track deterministic progress from task completion."
          />
        ) : (
          <div className="divide-y divide-border rounded-xl border border-border bg-surface">
            {goals.map((g) => (
              <div key={g.id} className="space-y-2 p-4 sm:p-5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <h3 className="text-sm font-medium text-foreground">{g.title}</h3>
                    {g.targetDate && (
                      <p className="font-mono text-[11px] text-muted-foreground">
                        Target: {g.targetDate} · Status: {g.status}
                      </p>
                    )}
                  </div>
                  <div className="flex items-center gap-2">
                    <span className="font-mono text-xs text-lavender">
                      {g.progressPercent}%
                    </span>
                    {g.status === "active" && (
                      <Button
                        type="button"
                        size="sm"
                        variant="outline"
                        disabled={busyId === g.id}
                        onClick={async () => {
                          setBusyId(g.id);
                          await updateGoalStatusAction({
                            goalId: g.id,
                            status: "completed",
                          });
                          setBusyId(null);
                        }}
                        className="min-h-9 text-xs"
                      >
                        Complete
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
                {g.reviewNotes.length > 0 && (
                  <p className="font-mono text-[11px] text-muted-foreground">
                    Latest review: {g.reviewNotes[0].summary}
                  </p>
                )}
              </div>
            ))}
          </div>
        )}
      </section>

      {/* Recommendations History */}
      <section aria-labelledby="rec-history-heading" className="space-y-4">
        <SectionHeader
          title="Recommendation History"
          count={recommendations.length}
        />
        {recommendations.length === 0 ? (
          <EmptyState
            title="No recommendations recorded"
            description="Run Analysis above to evaluate patterns and generate evidence-backed recommendations."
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
                        ? "AI-Assisted"
                        : "Deterministic"}
                    </span>
                    <span className="font-mono text-[11px] text-muted-foreground">
                      {rec.category.replace(/_/g, " ")} · {rec.status} · rank{" "}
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
                <p className="text-xs text-muted-foreground">
                  {rec.description}
                </p>
                {rec.supportingEvidence.facts.length > 0 && (
                  <ul className="space-y-0.5 border-l-2 border-border pl-3 text-[11px] text-muted-foreground">
                    {rec.supportingEvidence.facts.map((f, i) => (
                      <li key={i}>Fact: {f}</li>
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
                      Accept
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
                      Dismiss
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
          <SectionHeader title="Action Proposals" count={proposals.length} />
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
                      Confirm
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
                      Dismiss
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
          <SectionHeader title="Detected Patterns" count={patterns.length} />
          <div className="divide-y divide-border rounded-xl border border-border bg-surface">
            {patterns.length === 0 ? (
              <p className="p-4 text-xs text-muted-foreground">
                No patterns evaluated yet.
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
                        ? "Insufficient data"
                        : `${p.confidence} · n=${p.sampleSize}`}
                    </span>
                  </div>
                  <p className="text-xs text-muted-foreground">
                    {p.description}
                  </p>
                </div>
              ))
            )}
          </div>
        </section>

        <section aria-labelledby="connections-heading" className="space-y-3">
          <SectionHeader
            title="Context Connections"
            count={connections.length}
          />
          <div className="divide-y divide-border rounded-xl border border-border bg-surface">
            {connections.length === 0 ? (
              <p className="p-4 text-xs text-muted-foreground">
                No cross-context links discovered yet.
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
