import Link from "next/link";
import { Suspense } from "react";
import { desc, eq, sql } from "drizzle-orm";
import { ArrowLeft } from "lucide-react";
import { db } from "@/db";
import {
  integrations,
  jobExecutions,
  mcpServers,
  memories,
  pushSubscriptions,
} from "@/db/schema";
import { getGoogleCalendarCapabilityStatus } from "@/core/integrations/google-oauth";
import { getVapidConfigStatus } from "@/core/notifications/web-push";
import { isSchedulerEnabled } from "@/core/jobs/cron-auth";
import { getAIConfig } from "@/core/ai/provider";
import { PageContainer } from "@/components/layout/page-container";
import { PageHeader } from "@/components/shared/page-header";
import { LoadingState } from "@/components/shared/loading-state";
import {
  DiagnosticsView,
  type ServerDiagnosticItem,
} from "@/components/settings/diagnostics-view";
import { requireOwnerForPage } from "@/lib/auth/owner";

async function DiagnosticsContent() {
  const owner = await requireOwnerForPage();

  let dbOk = false;
  try {
    await db.execute(sql`SELECT 1`);
    dbOk = true;
  } catch {
    dbOk = false;
  }

  const [calCap, integRows, subRows, memCountRows, lastJobRows, mcpRows] =
    await Promise.all([
      getGoogleCalendarCapabilityStatus(owner.userId),
      db
        .select({ provider: integrations.provider, status: integrations.status })
        .from(integrations)
        .where(eq(integrations.ownerId, owner.userId)),
      db
        .select({ id: pushSubscriptions.id })
        .from(pushSubscriptions)
        .where(eq(pushSubscriptions.ownerId, owner.userId)),
      db
        .select({ count: sql<number>`count(*)::int` })
        .from(memories)
        .where(eq(memories.ownerId, owner.userId)),
      db
        .select({ status: jobExecutions.status, startedAt: jobExecutions.startedAt })
        .from(jobExecutions)
        .where(eq(jobExecutions.ownerId, owner.userId))
        .orderBy(desc(jobExecutions.startedAt))
        .limit(1),
      db
        .select({ enabled: mcpServers.enabled, connectionStatus: mcpServers.connectionStatus })
        .from(mcpServers)
        .where(eq(mcpServers.ownerId, owner.userId)),
    ]);

  const vapid = getVapidConfigStatus();
  const schedulerEnabled = isSchedulerEnabled();
  const hasCronSecret = Boolean(process.env.CRON_SECRET?.trim());
  const hasGeminiKey = Boolean(
    process.env.GEMINI_API_KEY?.trim() ||
      process.env.GOOGLE_GENERATIVE_AI_API_KEY?.trim()
  );
  const aiCfg = getAIConfig(owner.profile.aiDailyLimit);

  const serverChecks: ServerDiagnosticItem[] = [
    {
      id: "database",
      label: "Koneksi Database Neon",
      status: dbOk ? "ok" : "failed",
      detail: dbOk
        ? "Kueri PostgreSQL berhasil tanpa memanggil AI."
        : "Gagal terhubung ke database Neon.",
    },
    {
      id: "gemini",
      label: "Konfigurasi Gemini AI",
      status: hasGeminiKey ? "ok" : "needs_config",
      detail: hasGeminiKey
        ? `Model aktif: ${aiCfg.model} (kunci API terkonfigurasi).`
        : "GEMINI_API_KEY belum terkonfigurasi.",
    },
    {
      id: "web_push",
      label: "Konfigurasi Web Push (VAPID)",
      status: vapid.ready ? "ok" : "needs_config",
      detail: `NOTIFICATIONS_ENABLED=${vapid.notificationsEnabled} · WEB_PUSH_ENABLED=${vapid.webPushEnabled} · Subscriptions di DB: ${subRows.length}`,
      actionHint: !vapid.ready
        ? "Set WEB_PUSH_ENABLED=true bersama pasangan VAPID keys di environment server."
        : undefined,
    },
    {
      id: "scheduler",
      label: "Scheduler (cron-job.org)",
      status: schedulerEnabled && hasCronSecret ? "ok" : "needs_config",
      detail: `SCHEDULER_ENABLED=${schedulerEnabled} · CRON_SECRET=${hasCronSecret ? "Terset" : "Belum"} · Eksekusi terakhir: ${lastJobRows[0]?.startedAt?.toISOString() ?? "Belum ada"}`,
      actionHint:
        !schedulerEnabled || !hasCronSecret
          ? "Set SCHEDULER_ENABLED=true dan CRON_SECRET pada environment server."
          : undefined,
    },
    {
      id: "calendar_read",
      label: "Google Calendar (Baca)",
      status: calCap.readGranted ? "ok" : "missing_permission",
      detail: calCap.readGranted
        ? `Terhubung (${calCap.accountEmail ?? "Google"}).`
        : "Izin calendar.readonly belum terhubung.",
    },
    {
      id: "calendar_write",
      label: "Google Calendar (Tulis / Kelola Agenda)",
      status: calCap.writeCapabilityEnabled ? "ok" : "missing_permission",
      detail: calCap.writeCapabilityEnabled
        ? "Scope calendar.events.owned aktif dan siap mengeksekusi setelah persetujuan."
        : "Izin menulis agenda belum aktif.",
      actionHint: !calCap.writeCapabilityEnabled
        ? "Aktifkan di Pengaturan -> Aplikasi Terhubung -> Google Calendar."
        : undefined,
    },
    {
      id: "memory",
      label: "Ingatan Pribadi",
      status: "ok",
      detail: `${memCountRows[0]?.count ?? 0} entri ingatan tersimpan di Neon.`,
    },
    {
      id: "integrations",
      label: "Status Integrasi Terhubung",
      status: integRows.some((i) => i.status === "connected") ? "ok" : "needs_config",
      detail:
        integRows.length > 0
          ? integRows.map((i) => `${i.provider}: ${i.status}`).join(" · ")
          : "Belum ada integrasi terhubung.",
    },
    {
      id: "mcp",
      label: "Koneksi MCP",
      status: mcpRows.some((m) => m.enabled && m.connectionStatus === "connected")
        ? "ok"
        : "untested",
      detail: `${mcpRows.length} server MCP terdaftar (${mcpRows.filter((m) => m.enabled).length} aktif).`,
    },
  ];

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
        title="Diagnostik Sistem"
        description="Pemeriksaan aktual kesehatan server, suara, notifikasi Web Push, scheduler, dan integrasi."
      />

      <DiagnosticsView serverChecks={serverChecks} />
    </PageContainer>
  );
}

export default function DiagnosticsPage() {
  return (
    <Suspense
      fallback={
        <PageContainer>
          <LoadingState />
        </PageContainer>
      }
    >
      <DiagnosticsContent />
    </Suspense>
  );
}
