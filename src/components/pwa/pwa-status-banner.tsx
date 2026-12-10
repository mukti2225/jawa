"use client";

import * as React from "react";
import { RefreshCw, WifiOff } from "lucide-react";
import { Button } from "@/components/ui/button";

export function PwaStatusBanner() {
  const isOnline = React.useSyncExternalStore(
    (onStoreChange) => {
      window.addEventListener("online", onStoreChange);
      window.addEventListener("offline", onStoreChange);
      return () => {
        window.removeEventListener("online", onStoreChange);
        window.removeEventListener("offline", onStoreChange);
      };
    },
    () => navigator.onLine,
    () => true
  );

  const [waitingWorker, setWaitingWorker] =
    React.useState<ServiceWorker | null>(null);

  React.useEffect(() => {
    if (
      typeof window === "undefined" ||
      !("serviceWorker" in navigator) ||
      !window.isSecureContext
    ) {
      return;
    }

    let cancelled = false;
    navigator.serviceWorker.ready
      .then((reg) => {
        if (cancelled) return;
        if (reg.waiting) {
          setWaitingWorker(reg.waiting);
        }
        reg.addEventListener("updatefound", () => {
          const installing = reg.installing;
          if (!installing) return;
          installing.addEventListener("statechange", () => {
            if (
              installing.state === "installed" &&
              navigator.serviceWorker.controller
            ) {
              setWaitingWorker(installing);
            }
          });
        });
      })
      .catch(() => {});

    return () => {
      cancelled = true;
    };
  }, []);

  if (!isOnline) {
    return (
      <div
        role="status"
        className="flex flex-wrap items-center justify-between gap-2 border-b border-amber-500/30 bg-amber-500/10 px-4 py-2 text-xs text-foreground"
      >
        <span className="flex items-center gap-2">
          <WifiOff className="size-3.5 shrink-0 text-amber-500" />
          <span>
            Offline — AI, sync, and live workspace updates are paused until
            connection returns.
          </span>
        </span>
        <Button
          type="button"
          size="sm"
          variant="outline"
          onClick={() => window.location.reload()}
          className="min-h-8 text-xs"
        >
          Retry connection
        </Button>
      </div>
    );
  }

  if (waitingWorker) {
    return (
      <div
        role="status"
        className="flex flex-wrap items-center justify-between gap-2 border-b border-lavender/30 bg-lavender/10 px-4 py-2 text-xs text-foreground"
      >
        <span className="flex items-center gap-2">
          <RefreshCw className="size-3.5 shrink-0 text-lavender" />
          <span>A new version of JAWIR is ready.</span>
        </span>
        <Button
          type="button"
          size="sm"
          variant="outline"
          onClick={() => {
            waitingWorker.postMessage({ type: "SKIP_WAITING" });
            window.location.reload();
          }}
          className="min-h-8 text-xs"
        >
          Update JAWIR
        </Button>
      </div>
    );
  }

  return null;
}
