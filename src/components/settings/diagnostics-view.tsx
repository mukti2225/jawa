"use client";

import * as React from "react";
import { BellRing, CheckCircle2, Mic, RefreshCw, XCircle } from "lucide-react";
import { Button } from "@/components/ui/button";
import { detectVoiceCapabilities, testMicrophoneAccess } from "@/core/voice/client";
import {
  sendTestNotificationAction,
  type TestPushResult,
} from "@/lib/workspace/diagnostic-actions";

export interface ServerDiagnosticItem {
  id: string;
  label: string;
  status: "ok" | "needs_config" | "missing_permission" | "failed" | "untested";
  detail: string;
  actionHint?: string;
}

const STATUS_BADGE: Record<ServerDiagnosticItem["status"], string> = {
  ok: "Berfungsi",
  needs_config: "Memerlukan konfigurasi",
  missing_permission: "Izin belum diberikan",
  failed: "Gagal",
  untested: "Belum diuji",
};

export function DiagnosticsView({
  serverChecks,
}: {
  serverChecks: ServerDiagnosticItem[];
}) {
  const [clientChecks, setClientChecks] = React.useState<ServerDiagnosticItem[]>([]);
  const [micTesting, setMicTesting] = React.useState(false);
  const [micResult, setMicResult] = React.useState<string | null>(null);
  const [pushTesting, setPushTesting] = React.useState(false);
  const [pushResult, setPushResult] = React.useState<TestPushResult | null>(null);

  const runBrowserChecks = React.useCallback(async () => {
    const voice = detectVoiceCapabilities();
    const notifPerm =
      typeof Notification !== "undefined" ? Notification.permission : "unsupported";
    let swDetail = "Service Worker tidak didukung browser ini.";
    let swStatus: ServerDiagnosticItem["status"] = "failed";
    let pushDetail = "Push API tidak tersedia.";
    let pushStatus: ServerDiagnosticItem["status"] = "failed";

    if (typeof navigator !== "undefined" && "serviceWorker" in navigator) {
      const reg = await navigator.serviceWorker.getRegistration("/").catch(() => null);
      if (reg?.active) {
        swStatus = "ok";
        swDetail = `Aktif pada scope ${reg.scope}`;
        if ("pushManager" in reg) {
          const sub = await reg.pushManager.getSubscription().catch(() => null);
          pushStatus = sub ? "ok" : "missing_permission";
          pushDetail = sub
            ? "Browser memiliki subscription Web Push aktif."
            : "Belum ada subscription Web Push di browser ini.";
        }
      } else {
        swStatus = "needs_config";
        swDetail = "Service Worker belum aktif.";
      }
    }

    setClientChecks([
      {
        id: "browser_voice",
        label: "Input Suara Browser",
        status:
          voice.isSecureContext && voice.hasSpeechRecognition
            ? "ok"
            : "needs_config",
        detail: `HTTPS: ${voice.isSecureContext ? "Ya" : "Tidak"} · SpeechRecognition: ${voice.hasSpeechRecognition ? "Tersedia" : "Tidak didukung"}`,
      },
      {
        id: "browser_notif_perm",
        label: "Izin Notifikasi Browser",
        status:
          notifPerm === "granted"
            ? "ok"
            : notifPerm === "denied"
              ? "failed"
              : "missing_permission",
        detail: `Status izin browser: ${notifPerm}`,
      },
      {
        id: "service_worker",
        label: "Service Worker PWA",
        status: swStatus,
        detail: swDetail,
      },
      {
        id: "browser_push_sub",
        label: "Push Subscription Browser",
        status: pushStatus,
        detail: pushDetail,
      },
    ]);
  }, []);

  React.useEffect(() => {
    const id = setTimeout(() => {
      void runBrowserChecks();
    }, 0);
    return () => clearTimeout(id);
  }, [runBrowserChecks]);

  return (
    <div className="space-y-6">
      <section className="space-y-2.5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="text-xs font-medium uppercase tracking-wider text-muted-foreground">
            Uji Interaktif Perangkat
          </h2>
          <Button
            type="button"
            size="sm"
            variant="ghost"
            onClick={() => void runBrowserChecks()}
            className="min-h-9 gap-1.5 text-xs"
          >
            <RefreshCw className="size-3.5" />
            Periksa Ulang Browser
          </Button>
        </div>

        <div className="grid gap-3 sm:grid-cols-2">
          <div className="space-y-2 rounded-xl border border-border bg-surface p-4">
            <div className="flex items-center justify-between gap-2">
              <p className="text-sm font-medium text-foreground">Uji Mikrofon</p>
              <Button
                type="button"
                size="sm"
                variant="outline"
                disabled={micTesting}
                onClick={async () => {
                  setMicTesting(true);
                  const res = await testMicrophoneAccess();
                  setMicTesting(false);
                  setMicResult(res.message);
                }}
                className="min-h-9 gap-1.5 text-xs"
              >
                <Mic className="size-3.5" />
                {micTesting ? "Menguji..." : "Uji Mikrofon"}
              </Button>
            </div>
            {micResult && <p className="text-xs text-muted-foreground">{micResult}</p>}
          </div>

          <div className="space-y-2 rounded-xl border border-border bg-surface p-4">
            <div className="flex items-center justify-between gap-2">
              <p className="text-sm font-medium text-foreground">Uji Notifikasi Push</p>
              <Button
                type="button"
                size="sm"
                variant="outline"
                disabled={pushTesting}
                onClick={async () => {
                  setPushTesting(true);
                  const res = await sendTestNotificationAction();
                  setPushTesting(false);
                  setPushResult(res);
                }}
                className="min-h-9 gap-1.5 text-xs"
              >
                <BellRing className="size-3.5" />
                {pushTesting ? "Mengirim..." : "Kirim Notifikasi Pengujian"}
              </Button>
            </div>
            {pushResult && (
              <div className="space-y-1 text-xs text-muted-foreground">
                <p className="font-medium text-foreground">{pushResult.message}</p>
                <p>
                  Record DB: {pushResult.notificationRecordCreated ? "Ya" : "Tidak"} ·
                  Subscriptions: {pushResult.pushSubscriptionsCount} · Push Accepted:{" "}
                  {pushResult.pushServiceAcceptedCount}
                </p>
              </div>
            )}
          </div>
        </div>
      </section>

      <section className="space-y-2.5">
        <h2 className="text-xs font-medium uppercase tracking-wider text-muted-foreground">
          Status Browser & Perangkat
        </h2>
        <div className="divide-y divide-border overflow-hidden rounded-xl border border-border bg-surface">
          {clientChecks.map((item) => (
            <DiagnosticRow key={item.id} item={item} />
          ))}
        </div>
      </section>

      <section className="space-y-2.5">
        <h2 className="text-xs font-medium uppercase tracking-wider text-muted-foreground">
          Status Server & Integrasi Aktual
        </h2>
        <div className="divide-y divide-border overflow-hidden rounded-xl border border-border bg-surface">
          {serverChecks.map((item) => (
            <DiagnosticRow key={item.id} item={item} />
          ))}
        </div>
      </section>
    </div>
  );
}

function DiagnosticRow({ item }: { item: ServerDiagnosticItem }) {
  return (
    <div className="flex items-start justify-between gap-3 px-4 py-3">
      <div className="min-w-0 space-y-0.5">
        <div className="flex items-center gap-2">
          {item.status === "ok" ? (
            <CheckCircle2 className="size-4 shrink-0 text-emerald-600" />
          ) : (
            <XCircle className="size-4 shrink-0 text-amber-600" />
          )}
          <p className="text-sm font-medium text-foreground">{item.label}</p>
        </div>
        <p className="text-xs text-muted-foreground">{item.detail}</p>
        {item.actionHint && (
          <p className="text-[11px] text-primary">{item.actionHint}</p>
        )}
      </div>
      <span className="shrink-0 rounded-full border border-border px-2 py-0.5 text-[11px] text-muted-foreground">
        {STATUS_BADGE[item.status]}
      </span>
    </div>
  );
}
