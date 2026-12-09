"use client";

import * as React from "react";
import Link from "next/link";
import {
  ArrowRight,
  Check,
  Plus,
  Sparkles,
} from "lucide-react";
import { PageContainer } from "@/components/layout/page-container";
import { PageHeader } from "@/components/shared/page-header";
import { SectionHeader } from "@/components/shared/section-header";
import { ActivityItem } from "@/components/shared/activity-item";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  MOCK_ACTIVITIES,
  MOCK_ATTENTION_ITEMS,
  MOCK_DAILY_BRIEFING,
  MOCK_PRIORITIES,
  OWNER_PROFILE,
  type PriorityItem,
} from "@/lib/mock-data";
import { cn } from "cn";

export function HomeView() {
  const [priorities, setPriorities] =
    React.useState<PriorityItem[]>(MOCK_PRIORITIES);
  const [captureText, setCaptureText] = React.useState("");
  const [capturedItems, setCapturedItems] = React.useState<string[]>([]);

  const togglePriority = (id: string) => {
    setPriorities((prev) =>
      prev.map((item) =>
        item.id === id ? { ...item, completed: !item.completed } : item
      )
    );
  };

  const handleQuickCapture = (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const trimmed = captureText.trim();
    if (!trimmed) return;
    setCapturedItems((prev) => [trimmed, ...prev]);
    setCaptureText("");
  };

  return (
    <PageContainer size="wide" className="space-y-8">
      {/* Personal greeting */}
      <PageHeader
        meta={`${OWNER_PROFILE.dateLabel} · ${OWNER_PROFILE.timezone}`}
        badge="Mock Workspace"
        title={`${OWNER_PROFILE.greeting}, ${OWNER_PROFILE.name}`}
        description={OWNER_PROFILE.syncStatus}
        actions={
          <Link
            href="/assistant"
            className="inline-flex min-h-11 items-center gap-2 rounded-lg border border-border bg-surface px-3.5 text-sm font-medium text-foreground transition-colors hover:bg-accent"
          >
            <Sparkles className="size-4 text-lavender" />
            <span>Ask Jarvis</span>
            <ArrowRight className="size-3.5 text-muted-foreground" />
          </Link>
        }
      />

      {/* Primary proactive layout: Briefing + Attention/Priorities on left, Capture + Activity on right */}
      <div className="grid gap-10 lg:grid-cols-[1.5fr_1fr] lg:items-start">
        <div className="min-w-0 space-y-10">
          {/* Daily Briefing */}
          <section aria-labelledby="briefing-heading">
            <SectionHeader
              title={MOCK_DAILY_BRIEFING.periodLabel}
              action={
                <span className="font-mono text-[11px] text-muted-foreground">
                  {MOCK_DAILY_BRIEFING.generatedAt} · {MOCK_DAILY_BRIEFING.mode}
                </span>
              }
            />
            <div className="rounded-xl border border-border bg-surface p-5 sm:p-6">
              <h3
                id="briefing-heading"
                className="text-base leading-snug font-medium text-foreground sm:text-lg"
              >
                {MOCK_DAILY_BRIEFING.headline}
              </h3>
              <p className="mt-2.5 text-sm leading-relaxed text-muted-foreground">
                {MOCK_DAILY_BRIEFING.summary}
              </p>

              <ul className="mt-5 divide-y divide-border border-t border-border">
                {MOCK_DAILY_BRIEFING.signals.map((signal) => (
                  <li
                    key={signal.id}
                    className="flex flex-col gap-1 py-3 first:pt-3.5 last:pb-0 sm:flex-row sm:items-baseline sm:justify-between sm:gap-4"
                  >
                    <span className="text-sm text-foreground/90">
                      {signal.text}
                    </span>
                    <span className="shrink-0 font-mono text-[11px] text-muted-foreground">
                      {signal.kind === "fact" ? "Fact" : "Inference"} ·{" "}
                      {signal.source}
                    </span>
                  </li>
                ))}
              </ul>
            </div>
          </section>

          {/* Items that need attention */}
          <section aria-labelledby="attention-heading">
            <SectionHeader
              title="Needs Attention"
              count={MOCK_ATTENTION_ITEMS.length}
              action={
                <Link
                  href="/projects"
                  className="inline-flex min-h-11 items-center gap-1 text-xs font-medium text-muted-foreground transition-colors hover:text-foreground"
                >
                  <span>Projects</span>
                  <ArrowRight className="size-3.5" />
                </Link>
              }
            />
            <div
              id="attention-heading"
              className="divide-y divide-border border-y border-border"
            >
              {MOCK_ATTENTION_ITEMS.map((item) => (
                <Link
                  key={item.id}
                  href={item.href}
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
                      {item.source}
                    </span>
                  </div>
                </Link>
              ))}
            </div>
          </section>

          {/* Suggested priorities */}
          <section aria-labelledby="priorities-heading">
            <SectionHeader
              title="Suggested Priorities"
              count={`${priorities.filter((p) => p.completed).length}/${priorities.length}`}
            />
            <div
              id="priorities-heading"
              className="divide-y divide-border border-y border-border"
            >
              {priorities.map((item) => (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => togglePriority(item.id)}
                  aria-pressed={item.completed}
                  className="flex min-h-14 w-full items-start gap-3 py-3.5 text-left transition-colors hover:bg-surface-subtle/60 sm:px-2"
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
                      {item.project} · {item.dueLabel} ·{" "}
                      {item.kind === "fact" ? "Scheduled" : "Suggested"}
                    </p>
                  </div>
                </button>
              ))}
            </div>
          </section>
        </div>

        {/* Secondary column: Quick Capture + Quick Jarvis Access + Recent Activity */}
        <div className="min-w-0 space-y-10">
          {/* Inline Quick Capture */}
          <section aria-labelledby="capture-heading">
            <SectionHeader
              title="Quick Capture"
              action={
                <span className="font-mono text-[11px] text-muted-foreground">
                  Local session
                </span>
              }
            />
            <form
              id="capture-heading"
              onSubmit={handleQuickCapture}
              className="space-y-3 rounded-xl border border-border bg-surface p-4"
            >
              <label htmlFor="home-quick-capture" className="sr-only">
                Capture a note, idea, or task
              </label>
              <div className="flex gap-2">
                <Input
                  id="home-quick-capture"
                  value={captureText}
                  onChange={(e) => setCaptureText(e.target.value)}
                  placeholder="Jot an idea, note, or task..."
                  className="min-h-11 flex-1 bg-background"
                />
                <Button
                  type="submit"
                  disabled={!captureText.trim()}
                  className="min-h-11 shrink-0 gap-1.5 px-3.5"
                >
                  <Plus className="size-4" />
                  <span>Add</span>
                </Button>
              </div>
              {capturedItems.length > 0 && (
                <ul className="space-y-1.5 border-t border-border pt-3">
                  {capturedItems.map((entry, idx) => (
                    <li
                      key={`${entry}-${idx}`}
                      className="flex items-center justify-between gap-2 text-xs text-foreground"
                    >
                      <span className="truncate">{entry}</span>
                      <span className="shrink-0 font-mono text-[10px] text-lavender">
                        Saved locally
                      </span>
                    </li>
                  ))}
                </ul>
              )}
              <div className="flex items-center justify-between pt-0.5 text-xs text-muted-foreground">
                <span>Deterministic capture · 0 AI calls</span>
                <Link
                  href="/memory"
                  className="font-medium text-foreground underline-offset-4 hover:underline"
                >
                  Open Memory
                </Link>
              </div>
            </form>
          </section>

          {/* Compact Quick Access to Jarvis */}
          <section aria-labelledby="jarvis-shortcut-heading">
            <SectionHeader title="Jarvis Command" />
            <Link
              id="jarvis-shortcut-heading"
              href="/assistant"
              className="group flex min-h-14 items-center justify-between gap-3 rounded-xl border border-border bg-surface-subtle px-4 py-3.5 transition-colors hover:border-lavender/40 hover:bg-surface"
            >
              <div className="min-w-0 space-y-0.5">
                <p className="text-sm font-medium text-foreground">
                  Review 1 pending suggestion
                </p>
                <p className="truncate text-xs text-muted-foreground">
                  Contextual commands &amp; action confirmations
                </p>
              </div>
              <ArrowRight className="size-4 shrink-0 text-muted-foreground transition-transform group-hover:translate-x-0.5 group-hover:text-lavender" />
            </Link>
          </section>

          {/* Recent Activity */}
          <section aria-labelledby="recent-activity-heading">
            <SectionHeader
              title="Recent Activity"
              action={
                <Link
                  href="/activity"
                  className="inline-flex min-h-11 items-center gap-1 text-xs font-medium text-muted-foreground transition-colors hover:text-foreground"
                >
                  <span>View all</span>
                  <ArrowRight className="size-3.5" />
                </Link>
              }
            />
            <div
              id="recent-activity-heading"
              className="divide-y divide-border border-y border-border"
            >
              {MOCK_ACTIVITIES.slice(0, 4).map((event) => (
                <ActivityItem key={event.id} event={event} compact />
              ))}
            </div>
          </section>
        </div>
      </div>
    </PageContainer>
  );
}
