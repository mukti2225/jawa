"use client";

import * as React from "react";
import Link from "next/link";
import { ArrowLeft, RefreshCw } from "lucide-react";
import { PageContainer } from "@/components/layout/page-container";
import { PageHeader } from "@/components/shared/page-header";
import { MarkdownContent } from "@/components/shared/markdown-content";
import { EmptyState } from "@/components/shared/empty-state";
import { Button } from "@/components/ui/button";
import { generateBriefingAction } from "@/lib/workspace/intelligence-briefing-actions";
import {
  BRIEFING_SPECS,
  BRIEFING_SPEC_MAP,
  type BriefingType,
  type SourceFreshnessItem,
  type SourceReferenceItem,
} from "@/core/intelligence/types";
import { cn } from "cn";

const BRIEFING_SHORT_LABELS: Record<BriefingType, string> = {
  morning_briefing: "Pagi",
  midday_check: "Siang",
  progress_review: "Progres",
  daily_recap: "Harian",
  weekly_review: "Mingguan",
};

export interface BriefingsHistoryItem {
  id: string;
  briefingType: string;
  reportingPeriod: string;
  headline: string;
  deterministicSummary: string;
  aiSummary: string | null;
  mode: string;
  status: string;
  aiCallsUsed: number;
  generatedAt: string;
  sourceReferences: SourceReferenceItem[];
  dataFreshness: SourceFreshnessItem[];
}

interface BriefingsViewProps {
  timezone: string;
  briefings: BriefingsHistoryItem[];
}

export function BriefingsView({ timezone, briefings }: BriefingsViewProps) {
  const [filterType, setFilterType] = React.useState<"all" | BriefingType>(
    "all"
  );
  const [generatingType, setGeneratingType] =
    React.useState<BriefingType | null>(null);
  const [notice, setNotice] = React.useState<string | null>(null);

  const filteredBriefings = React.useMemo(() => {
    if (filterType === "all") return briefings;
    return briefings.filter((b) => b.briefingType === filterType);
  }, [briefings, filterType]);

  const handleGenerate = async (type: BriefingType) => {
    setGeneratingType(type);
    setNotice(null);
    const res = await generateBriefingAction({
      briefingType: type,
      forceRegenerate: true,
    });
    setGeneratingType(null);
    if (!res.ok) {
      setNotice(res.error);
      return;
    }
    const spec = BRIEFING_SPEC_MAP.get(type);
    const modeLabel =
      res.data.briefing.mode === "ai_assisted" ? "Berbantuan AI" : "Deterministik";
    setNotice(
      res.data.reusedCache
        ? `Menggunakan cache ${modeLabel}: ${spec?.label ?? type}.`
        : `Berhasil membuat ${modeLabel}: ${spec?.label ?? type}.`
    );
  };

  return (
    <PageContainer size="wide" className="space-y-8">
      <PageHeader
        meta={`Arsip Ringkasan · ${timezone}`}
        title="Kecerdasan Harian"
        description="Ringkasan harian yang disusun dari aturan dan dibantu AI, tersimpan sesuai jadwal."
        actions={
          <Link
            href="/"
            className="inline-flex min-h-11 items-center gap-2 rounded-lg border border-border bg-surface px-3.5 text-sm font-medium text-foreground transition-colors hover:bg-accent"
          >
            <ArrowLeft className="size-4 text-muted-foreground" />
            <span>Kembali ke Beranda</span>
          </Link>
        }
      />

      <section aria-label="Buat atau filter ringkasan" className="space-y-3">
        <div className="flex flex-wrap items-center gap-1.5">
          <button
            type="button"
            onClick={() => setFilterType("all")}
            className={cn(
              "min-h-10 rounded-lg border px-3 text-xs font-medium transition-colors",
              filterType === "all"
                ? "border-lavender/50 bg-lavender/15 text-foreground"
                : "border-border bg-surface text-muted-foreground hover:bg-accent hover:text-foreground"
            )}
          >
            Semua ({briefings.length})
          </button>
          {BRIEFING_SPECS.map((spec) => {
            const count = briefings.filter(
              (b) => b.briefingType === spec.type
            ).length;
            const active = filterType === spec.type;
            return (
              <button
                key={spec.type}
                type="button"
                onClick={() => setFilterType(spec.type)}
                className={cn(
                  "min-h-10 rounded-lg border px-3 text-xs font-medium transition-colors",
                  active
                    ? "border-lavender/50 bg-lavender/15 text-foreground"
                    : "border-border bg-surface text-muted-foreground hover:bg-accent hover:text-foreground"
                )}
              >
                {BRIEFING_SHORT_LABELS[spec.type]} ({count})
              </button>
            );
          })}
        </div>

        <div className="flex flex-wrap items-center gap-2 rounded-xl border border-border bg-surface p-3.5">
          <span className="font-mono text-[11px] uppercase tracking-wider text-muted-foreground">
            Jalankan sekarang:
          </span>
          {BRIEFING_SPECS.map((spec) => {
            const isBusy = generatingType === spec.type;
            return (
              <Button
                key={spec.type}
                type="button"
                size="sm"
                variant="outline"
                disabled={generatingType !== null}
                onClick={() => handleGenerate(spec.type)}
                className="min-h-10 gap-1.5 text-xs"
              >
                <RefreshCw
                  className={cn("size-3.5", isBusy && "animate-spin")}
                />
                <span>{isBusy ? "Memproses..." : BRIEFING_SHORT_LABELS[spec.type]}</span>
              </Button>
            );
          })}
        </div>

        {notice && (
          <p className="font-mono text-xs text-lavender">{notice}</p>
        )}
      </section>

      {filteredBriefings.length === 0 ? (
        <EmptyState
          title="Belum ada ringkasan"
          description="Gunakan tombol Jalankan sekarang di atas untuk membuat ringkasan deterministik atau berbantuan AI dari data ruang kerjamu."
        />
      ) : (
        <div className="space-y-4">
          {filteredBriefings.map((item) => {
            const spec = BRIEFING_SPEC_MAP.get(
              item.briefingType as BriefingType
            );
            return (
              <article
                key={item.id}
                className="rounded-xl border border-border bg-surface p-5 sm:p-6"
              >
                <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="text-sm font-medium text-foreground">
                      {spec?.label ?? item.briefingType}
                    </span>
                    <span
                      className={cn(
                        "rounded-full px-2 py-0.5 font-mono text-[10px] font-medium uppercase tracking-wider",
                        item.mode === "ai_assisted"
                          ? "bg-lavender/15 text-lavender"
                          : "bg-muted text-muted-foreground"
                      )}
                    >
                      {item.mode === "ai_assisted"
                        ? "Berbantuan AI"
                        : "Deterministik"}
                    </span>
                    <span className="font-mono text-[11px] text-muted-foreground">
                      {item.reportingPeriod} · {item.status}
                    </span>
                  </div>
                  <span className="font-mono text-[11px] text-muted-foreground">
                    {item.generatedAt}
                  </span>
                </div>

                <h2 className="text-base leading-snug font-medium text-foreground">
                  {item.headline}
                </h2>

                {item.aiSummary && (
                  <div className="mt-3 rounded-lg border border-lavender/30 bg-lavender/5 p-3.5">
                    <p className="mb-1 font-mono text-[10px] uppercase tracking-wider text-lavender">
                      Ringkasan Berbantuan AI (Gemini · {item.aiCallsUsed} panggilan)
                    </p>
                    <MarkdownContent
                      content={item.aiSummary}
                      className="text-foreground/95"
                    />
                  </div>
                )}

                <MarkdownContent
                  content={item.deterministicSummary}
                  className="mt-3 text-muted-foreground"
                />

                {(item.sourceReferences.length > 0 ||
                  item.dataFreshness.length > 0) && (
                  <div className="mt-4 flex flex-wrap items-center justify-between gap-2 border-t border-border pt-3">
                    <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-[11px] text-muted-foreground">
                      {item.sourceReferences.map((ref, idx) => (
                        <span key={`${ref.source}-${idx}`} className="font-mono">
                          {ref.label}
                        </span>
                      ))}
                    </div>
                    <div className="flex flex-wrap gap-1.5">
                      {item.dataFreshness.map((info) => (
                        <span
                          key={info.provider}
                          className={cn(
                            "rounded-md border px-2 py-0.5 font-mono text-[10px]",
                            info.stale
                              ? "border-amber-500/40 bg-amber-500/10 text-amber-500"
                              : "border-border bg-background text-muted-foreground"
                          )}
                        >
                          {info.provider}: {info.stale ? "perlu sinkron" : "segar"}
                        </span>
                      ))}
                    </div>
                  </div>
                )}
              </article>
            );
          })}
        </div>
      )}
    </PageContainer>
  );
}
