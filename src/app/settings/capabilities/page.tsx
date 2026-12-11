import Link from "next/link";
import { Suspense } from "react";
import { desc, eq } from "drizzle-orm";
import { ArrowLeft, CheckCircle2, ChevronRight, Lock, PlugZap, ShieldCheck, Wrench } from "lucide-react";
import { db } from "@/db";
import { agentSteps, integrations } from "@/db/schema";
import { listAllUniversalTools } from "@/core/tools/registry";
import { getSearchProviderCapabilities } from "@/core/research/providers";
import { PageContainer } from "@/components/layout/page-container";
import { PageHeader } from "@/components/shared/page-header";
import { LoadingState } from "@/components/shared/loading-state";
import { requireOwnerForPage } from "@/lib/auth/owner";

async function CapabilitiesContent() {
  const owner = await requireOwnerForPage();
  const [integrationRows, recentSteps] = await Promise.all([
    db
      .select({
        provider: integrations.provider,
        status: integrations.status,
        lastSyncAt: integrations.lastSyncAt,
      })
      .from(integrations)
      .where(eq(integrations.ownerId, owner.userId)),
    db
      .select({
        toolId: agentSteps.toolId,
        status: agentSteps.status,
        errorMessage: agentSteps.errorMessage,
        durationMs: agentSteps.durationMs,
        updatedAt: agentSteps.updatedAt,
      })
      .from(agentSteps)
      .where(eq(agentSteps.ownerId, owner.userId))
      .orderBy(desc(agentSteps.updatedAt))
      .limit(15),
  ]);

  const tools = listAllUniversalTools();
  const researchCaps = getSearchProviderCapabilities();
  const failedSteps = recentSteps.filter((s) => s.status === "failed");

  return (
    <PageContainer className="space-y-5">
      <div className="flex items-center gap-2">
        <Link
          href="/settings"
          className="inline-flex min-h-10 items-center gap-1.5 rounded-lg px-2 text-sm font-medium text-muted-foreground transition-colors hover:bg-accent hover:text-foreground"
        >
          <ArrowLeft className="size-4" />
          Pengaturan
        </Link>
      </div>

      <PageHeader
        title="Kemampuan JAWIR"
        description="Daftar alat terotorisasi, status integrasi, batasan privasi, dan riwayat eksekusi terbaru."
      />

      <Link
        href="/settings/capabilities/mcp"
        className="flex min-h-14 items-center justify-between gap-3 rounded-xl border border-border bg-surface px-4 py-3 transition-colors hover:bg-accent/60"
      >
        <div className="flex items-center gap-3">
          <PlugZap className="size-4 shrink-0 text-primary" />
          <div>
            <p className="text-sm font-medium text-foreground">Koneksi MCP</p>
            <p className="text-xs text-muted-foreground">
              Hubungkan dan otorisasi server Model Context Protocol jarak jauh
            </p>
          </div>
        </div>
        <ChevronRight className="size-4 shrink-0 text-muted-foreground" />
      </Link>

      <section className="space-y-2.5">
        <h2 className="text-xs font-medium uppercase tracking-wider text-muted-foreground">
          Integrasi & Penyedia Riset
        </h2>
        <div className="divide-y divide-border overflow-hidden rounded-xl border border-border bg-surface">
          {researchCaps.map((cap) => (
            <div key={cap.id} className="flex items-start justify-between gap-3 px-4 py-3">
              <div className="min-w-0 space-y-0.5">
                <p className="text-sm font-medium text-foreground">{cap.label}</p>
                <p className="text-xs text-muted-foreground">{cap.limitationNote ?? cap.privacyNote}</p>
              </div>
              <span
                className={`shrink-0 rounded-full px-2 py-0.5 text-[11px] font-medium ${
                  cap.enabled
                    ? "bg-emerald-500/10 text-emerald-700 dark:text-emerald-300"
                    : "bg-muted text-muted-foreground"
                }`}
              >
                {cap.enabled ? "Aktif" : "Nonaktif"}
              </span>
            </div>
          ))}
          {integrationRows.map((intg) => (
            <div key={intg.provider} className="flex items-center justify-between gap-3 px-4 py-3">
              <div className="min-w-0">
                <p className="text-sm font-medium capitalize text-foreground">
                  {intg.provider.replace(/_/g, " ")}
                </p>
                <p className="text-xs text-muted-foreground">
                  {intg.provider === "gmail" || intg.provider === "google_drive"
                    ? "Terisolasi dari Gemini AI (privasi ketat)"
                    : "Read-only tersinkron"}
                </p>
              </div>
              <span
                className={`shrink-0 rounded-full px-2 py-0.5 text-[11px] font-medium ${
                  intg.status === "connected"
                    ? "bg-emerald-500/10 text-emerald-700 dark:text-emerald-300"
                    : "bg-muted text-muted-foreground"
                }`}
              >
                {intg.status === "connected" ? "Terhubung" : "Belum terhubung"}
              </span>
            </div>
          ))}
        </div>
      </section>

      <section className="space-y-2.5">
        <div className="flex items-center justify-between">
          <h2 className="text-xs font-medium uppercase tracking-wider text-muted-foreground">
            Alat Terdaftar ({tools.length})
          </h2>
          <span className="text-xs text-muted-foreground">Pemilihan otomatis</span>
        </div>
        <div className="divide-y divide-border overflow-hidden rounded-xl border border-border bg-surface">
          {tools.map((tool) => (
            <div key={tool.toolId} className="flex items-start justify-between gap-3 px-4 py-3">
              <div className="min-w-0 space-y-0.5">
                <div className="flex items-center gap-2">
                  <Wrench className="size-3.5 shrink-0 text-muted-foreground" />
                  <p className="truncate text-sm font-medium text-foreground">
                    {tool.displayName}
                  </p>
                </div>
                <p className="text-xs text-muted-foreground">{tool.description}</p>
                <p className="text-[11px] text-muted-foreground">
                  Izin: {tool.requiredPermissions.join(", ")} · Anggaran:{" "}
                  {tool.budgetRequirement === "none_deterministic" ? "0 AI (Deterministik)" : tool.budgetRequirement}
                </p>
              </div>
              <span className="inline-flex shrink-0 items-center gap-1 rounded-full border border-border px-2 py-0.5 text-[11px] text-muted-foreground">
                {tool.approvalRequirement === "owner_confirmation" ? (
                  <>
                    <Lock className="size-3" />
                    Konfirmasi
                  </>
                ) : (
                  <>
                    <ShieldCheck className="size-3" />
                    Read-only
                  </>
                )}
              </span>
            </div>
          ))}
        </div>
      </section>

      <section className="space-y-2.5">
        <h2 className="text-xs font-medium uppercase tracking-wider text-muted-foreground">
          Kegagalan Eksekusi Terbaru ({failedSteps.length})
        </h2>
        <div className="rounded-xl border border-border bg-surface px-4 py-3">
          {failedSteps.length === 0 ? (
            <div className="flex items-center gap-2 text-sm text-muted-foreground">
              <CheckCircle2 className="size-4 text-emerald-600" />
              <span>Tidak ada kegagalan eksekusi alat terbaru.</span>
            </div>
          ) : (
            <ul className="space-y-2 text-xs">
              {failedSteps.map((s, idx) => (
                <li key={`${s.toolId}-${idx}`} className="border-b border-border pb-2 last:border-0 last:pb-0">
                  <span className="font-medium text-foreground">{s.toolId}</span>:{" "}
                  <span className="text-destructive">{s.errorMessage ?? "Gagal dijalankan"}</span>
                </li>
              ))}
            </ul>
          )}
        </div>
      </section>
    </PageContainer>
  );
}

export default function CapabilitiesSettingsPage() {
  return (
    <Suspense
      fallback={
        <PageContainer>
          <LoadingState />
        </PageContainer>
      }
    >
      <CapabilitiesContent />
    </Suspense>
  );
}
