"use client";

import * as React from "react";
import { Moon, Shield, Sun } from "lucide-react";
import { PageContainer } from "@/components/layout/page-container";
import { PageHeader } from "@/components/shared/page-header";
import { SectionHeader } from "@/components/shared/section-header";
import { LoadingState } from "@/components/shared/loading-state";
import { EmptyState } from "@/components/shared/empty-state";
import { StatusBanner } from "@/components/shared/status-banner";
import { Button } from "@/components/ui/button";
import { useTheme } from "@/components/theme/theme-provider";
import {
  MOCK_INTEGRATIONS,
  MOCK_QUOTA,
  OWNER_PROFILE,
} from "@/lib/mock-data";
import { cn } from "cn";

type PreviewState = "none" | "loading" | "empty" | "offline" | "error" | "quota";

export default function SettingsPage() {
  const { theme, setTheme } = useTheme();
  const [previewState, setPreviewState] = React.useState<PreviewState>("none");

  const quotaPercent = Math.round(
    (MOCK_QUOTA.usedToday / MOCK_QUOTA.dailyLimit) * 100
  );

  return (
    <PageContainer size="narrow" className="space-y-10">
      <PageHeader
        meta={OWNER_PROFILE.timezone}
        badge="Mixed: Live Theme + Mock Settings"
        title="Settings"
        description="Manage appearance, free-first quota guardrails, read-only integrations, and privacy controls."
      />

      {/* 1. Appearance — REAL working UI control */}
      <section aria-labelledby="appearance-heading">
        <SectionHeader
          title="Appearance"
          action={
            <span className="font-mono text-[11px] text-lavender">
              Active control
            </span>
          }
        />
        <div
          id="appearance-heading"
          className="flex flex-col gap-4 rounded-xl border border-border bg-surface p-4 sm:flex-row sm:items-center sm:justify-between sm:p-5"
        >
          <div className="space-y-0.5">
            <p className="text-sm font-medium text-foreground">Color theme</p>
            <p className="text-xs text-muted-foreground">
              Dark mode is the Blueprint default; light mode preserves the same
              monochrome + lavender contrast hierarchy.
            </p>
          </div>
          <div className="flex shrink-0 gap-2" role="radiogroup" aria-label="Color theme">
            <button
              type="button"
              role="radio"
              aria-checked={theme === "dark"}
              onClick={() => setTheme("dark")}
              className={cn(
                "inline-flex min-h-11 items-center gap-2 rounded-lg border px-3.5 text-sm font-medium transition-colors",
                theme === "dark"
                  ? "border-lavender/50 bg-lavender-soft text-foreground"
                  : "border-border bg-surface-subtle text-muted-foreground hover:text-foreground"
              )}
            >
              <Moon className="size-4" />
              Dark
            </button>
            <button
              type="button"
              role="radio"
              aria-checked={theme === "light"}
              onClick={() => setTheme("light")}
              className={cn(
                "inline-flex min-h-11 items-center gap-2 rounded-lg border px-3.5 text-sm font-medium transition-colors",
                theme === "light"
                  ? "border-lavender/50 bg-lavender-soft text-foreground"
                  : "border-border bg-surface-subtle text-muted-foreground hover:text-foreground"
              )}
            >
              <Sun className="size-4" />
              Light
            </button>
          </div>
        </div>
      </section>

      {/* 2. AI Quota & Free-First Policy — Mock Preview */}
      <section aria-labelledby="quota-heading">
        <SectionHeader
          title="Free-First AI Quota"
          action={
            <span className="font-mono text-[11px] text-muted-foreground">
              Mock preview · Phase 04
            </span>
          }
        />
        <div
          id="quota-heading"
          className="space-y-4 rounded-xl border border-border bg-surface p-4 sm:p-5"
        >
          <div className="flex flex-wrap items-baseline justify-between gap-2">
            <div>
              <p className="text-sm font-medium text-foreground">
                Daily AI request cap
              </p>
              <p className="text-xs text-muted-foreground">
                {MOCK_QUOTA.provider} · {MOCK_QUOTA.fallbackMode}
              </p>
            </div>
            <span className="font-mono text-sm font-medium text-foreground">
              {MOCK_QUOTA.usedToday} / {MOCK_QUOTA.dailyLimit}
            </span>
          </div>

          <div
            role="progressbar"
            aria-valuenow={quotaPercent}
            aria-valuemin={0}
            aria-valuemax={100}
            aria-label="Mock daily AI quota usage"
            className="h-1.5 w-full overflow-hidden rounded-full bg-surface-subtle"
          >
            <div
              className="h-full rounded-full bg-lavender"
              style={{ width: `${quotaPercent}%` }}
            />
          </div>

          <div className="grid gap-3 border-t border-border pt-3 text-xs text-muted-foreground sm:grid-cols-3">
            <div>
              <p className="font-mono text-[11px]">Max agent steps</p>
              <p className="mt-0.5 text-foreground">
                {MOCK_QUOTA.maxStepsPerTask} steps / task
              </p>
            </div>
            <div>
              <p className="font-mono text-[11px]">Cost policy</p>
              <p className="mt-0.5 text-foreground">Rp0 · No auto-upgrade</p>
            </div>
            <div>
              <p className="font-mono text-[11px]">When exhausted</p>
              <p className="mt-0.5 text-foreground">Template fallback + CRUD</p>
            </div>
          </div>
        </div>
      </section>

      {/* 3. Integrations — Mock Preview */}
      <section aria-labelledby="integrations-heading">
        <SectionHeader
          title="Integrations"
          action={
            <span className="font-mono text-[11px] text-muted-foreground">
              Mock preview · Phase 05
            </span>
          }
        />
        <div
          id="integrations-heading"
          className="divide-y divide-border rounded-xl border border-border bg-surface"
        >
          {MOCK_INTEGRATIONS.map((integration) => (
            <div
              key={integration.id}
              className="flex flex-col gap-2 px-4 py-4 sm:flex-row sm:items-center sm:justify-between sm:px-5"
            >
              <div className="space-y-0.5">
                <p className="text-sm font-medium text-foreground">
                  {integration.name}
                </p>
                <p className="text-xs text-muted-foreground">
                  {integration.scope}
                </p>
                <p className="font-mono text-[11px] text-muted-foreground">
                  Last sync: {integration.lastSync}
                </p>
              </div>
              <span
                className={cn(
                  "w-fit rounded-md border px-2.5 py-1 font-mono text-[11px]",
                  integration.status === "Mock Connected"
                    ? "border-lavender/40 bg-lavender-soft text-foreground"
                    : "border-border bg-surface-subtle text-muted-foreground"
                )}
              >
                {integration.status}
              </span>
            </div>
          ))}
        </div>
      </section>

      {/* 4. Privacy & Single-Owner Controls — Mock Preview */}
      <section aria-labelledby="privacy-heading">
        <SectionHeader
          title="Privacy & Control"
          action={
            <span className="font-mono text-[11px] text-muted-foreground">
              Planned · Phase 01B / 06
            </span>
          }
        />
        <div
          id="privacy-heading"
          className="space-y-4 rounded-xl border border-border bg-surface p-4 sm:p-5"
        >
          <div className="flex items-start gap-3">
            <Shield className="mt-0.5 size-4 shrink-0 text-lavender" />
            <div className="space-y-1 text-xs leading-relaxed text-muted-foreground">
              <p className="text-sm font-medium text-foreground">
                Single-owner isolation &amp; explicit confirmations
              </p>
              <p>
                Authentication, PostgreSQL Row-Level Security (RLS), encrypted
                OAuth token storage, and data export/deletion will be wired in
                dedicated backend phases. No personal data is sent to external
                APIs in Phase 02.
              </p>
            </div>
          </div>
          <div className="flex flex-wrap gap-2 border-t border-border pt-3">
            <Button type="button" variant="outline" disabled className="min-h-11">
              Export Memory (Phase 06)
            </Button>
            <Button type="button" variant="outline" disabled className="min-h-11">
              Manage Auth &amp; RLS (Next)
            </Button>
          </div>
        </div>
      </section>

      {/* 5. Mandatory UI States Preview (Blueprint QA Verification) */}
      <section aria-labelledby="states-preview-heading">
        <SectionHeader
          title="System State Previews"
          action={
            <span className="font-mono text-[11px] text-muted-foreground">
              UI Foundation QA
            </span>
          }
        />
        <div id="states-preview-heading" className="space-y-4">
          <div className="flex flex-wrap gap-1.5">
            {(
              [
                { id: "none", label: "Hidden" },
                { id: "loading", label: "Loading" },
                { id: "empty", label: "Empty" },
                { id: "offline", label: "Offline" },
                { id: "error", label: "Error" },
                { id: "quota", label: "Quota Exhausted" },
              ] as const
            ).map((item) => (
              <button
                key={item.id}
                type="button"
                onClick={() => setPreviewState(item.id)}
                className={cn(
                  "min-h-10 rounded-lg border px-3 text-xs font-medium transition-colors",
                  previewState === item.id
                    ? "border-lavender/50 bg-lavender-soft text-foreground"
                    : "border-border bg-surface-subtle text-muted-foreground hover:text-foreground"
                )}
              >
                {item.label}
              </button>
            ))}
          </div>

          {previewState === "loading" && <LoadingState variant="briefing" />}
          {previewState === "empty" && (
            <EmptyState
              title="No items captured yet"
              description="Capture a quick note or task to start building your personal memory."
              action={
                <Button
                  type="button"
                  variant="outline"
                  onClick={() => setPreviewState("none")}
                  className="min-h-11"
                >
                  Dismiss preview
                </Button>
              }
            />
          )}
          {previewState === "offline" && (
            <StatusBanner
              kind="offline"
              title="You are currently offline"
              description="Showing cached app shell and last synced snapshot. Changes will pause until connection returns."
              meta="Last sync: 07:00 WIB"
            />
          )}
          {previewState === "error" && (
            <StatusBanner
              kind="error"
              title="Unable to refresh calendar sync"
              description="Last known events are preserved. Retry safely or continue managing local tasks."
              meta="Source: Google Calendar · Last valid sync 06:45 WIB"
              action={
                <Button
                  type="button"
                  variant="outline"
                  onClick={() => setPreviewState("none")}
                  className="min-h-11"
                >
                  Retry
                </Button>
              }
            />
          )}
          {previewState === "quota" && (
            <StatusBanner
              kind="quota-exhausted"
              title="Daily AI quota reached (20 / 20)"
              description="New AI calls are paused until tomorrow. Briefings use deterministic templates and all CRUD features remain active."
              meta="Cost policy: Rp0 · No automatic paid upgrades"
            />
          )}
        </div>
      </section>
    </PageContainer>
  );
}
