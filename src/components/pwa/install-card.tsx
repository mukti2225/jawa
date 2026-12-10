"use client";

import * as React from "react";
import { Download, Smartphone } from "lucide-react";
import { Button } from "@/components/ui/button";

interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: "accepted" | "dismissed" }>;
}

export function InstallCard() {
  const [deferredPrompt, setDeferredPrompt] =
    React.useState<BeforeInstallPromptEvent | null>(null);
  const [installNotice, setInstallNotice] = React.useState<string | null>(null);

  const isStandalone = React.useSyncExternalStore(
    () => () => {},
    () =>
      window.matchMedia("(display-mode: standalone)").matches ||
      ("standalone" in window.navigator &&
        Boolean((window.navigator as { standalone?: boolean }).standalone)),
    () => false
  );

  const platformHint = React.useSyncExternalStore(
    () => () => {},
    () => {
      const ua = navigator.userAgent;
      if (/iPad|iPhone|iPod/.test(ua)) return "ios" as const;
      if (/Macintosh/.test(ua) && /Safari/.test(ua) && !/Chrome|Edg/.test(ua)) {
        return "macos-safari" as const;
      }
      return "chromium" as const;
    },
    () => "chromium" as const
  );

  React.useEffect(() => {
    const handler = (event: Event) => {
      event.preventDefault();
      setDeferredPrompt(event as BeforeInstallPromptEvent);
    };
    window.addEventListener("beforeinstallprompt", handler);
    return () => window.removeEventListener("beforeinstallprompt", handler);
  }, []);

  if (isStandalone) {
    return (
      <div className="flex items-center gap-2 rounded-lg border border-lavender/30 bg-lavender/10 px-3.5 py-2.5 text-xs text-foreground">
        <Smartphone className="size-4 text-lavender" />
        <span>JAWIR sedang berjalan dalam mode PWA terpasang (standalone).</span>
      </div>
    );
  }

  return (
    <div className="space-y-3 rounded-xl border border-border bg-surface p-4 sm:p-5">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="space-y-0.5">
          <p className="text-sm font-medium text-foreground">Pasang JAWIR</p>
          <p className="text-xs text-muted-foreground">
            {platformHint === "ios"
              ? "Di Safari iPhone/iPad, ketuk Bagikan lalu pilih 'Tambah ke Layar Utama'."
              : platformHint === "macos-safari"
                ? "Di Safari macOS, pilih menu File -> Tambah ke Dock."
                : deferredPrompt
                  ? "Pasang JAWIR sebagai aplikasi mandiri untuk akses cepat dan Web Push."
                  : "Gunakan menu browser ('Pasang aplikasi' atau 'Tambah ke Layar Utama') bila tombol pasang belum muncul."}
          </p>
        </div>

        {deferredPrompt && (
          <Button
            type="button"
            variant="outline"
            onClick={async () => {
              await deferredPrompt.prompt();
              const choice = await deferredPrompt.userChoice;
              setInstallNotice(
                choice.outcome === "accepted"
                  ? "Pemasangan JAWIR disetujui."
                  : "Pemasangan dibatalkan."
              );
              setDeferredPrompt(null);
            }}
            className="min-h-11 shrink-0 gap-2 text-xs"
          >
            <Download className="size-4 text-lavender" />
            <span>Pasang JAWIR</span>
          </Button>
        )}
      </div>

      {installNotice && (
        <p className="font-mono text-[11px] text-lavender">{installNotice}</p>
      )}
    </div>
  );
}
