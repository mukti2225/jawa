"use client";

import * as React from "react";
import Link from "next/link";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { CircleHelp, Plus } from "lucide-react";
import {
  DesktopSidebar,
  type ShellOwner,
} from "@/components/layout/desktop-sidebar";
import { MobileBottomNav } from "@/components/layout/mobile-bottom-nav";
import { NotificationBell } from "@/components/notifications/notification-bell";
import { PwaStatusBanner } from "@/components/pwa/pwa-status-banner";
import { QuickCaptureDialog } from "@/components/shared/quick-capture-dialog";
import { parseCaptureShortcut } from "@/lib/pwa/shortcuts";
import { Button } from "@/components/ui/button";

interface AppShellProps {
  owner: ShellOwner | null;
  unreadNotifications?: number;
  children: React.ReactNode;
}

export function AppShell({
  owner,
  unreadNotifications = 0,
  children,
}: AppShellProps) {
  const pathname = usePathname();
  const router = useRouter();
  const searchParams = useSearchParams();
  const [captureOpen, setCaptureOpen] = React.useState(false);
  const [lastCaptured, setLastCaptured] = React.useState<string | null>(null);
  const shortcutKind = parseCaptureShortcut(searchParams.get("capture"));

  const isAuthRoute = pathname.startsWith("/auth");

  const handleCapture = React.useCallback(
    (entry: { kind: string; text: string }) => {
      const kindLabel =
        entry.kind === "task"
          ? "tugas"
          : entry.kind === "idea"
            ? "ide"
            : entry.kind === "note"
              ? "catatan"
              : entry.kind;
      setLastCaptured(`Tersimpan (${kindLabel}): "${entry.text}"`);
      window.setTimeout(() => {
        setLastCaptured(null);
      }, 4000);
    },
    []
  );

  if (isAuthRoute || !owner) {
    return <div className="min-h-dvh bg-background text-foreground">{children}</div>;
  }

  const isHomeRoute = pathname === "/";
  const isAssistantRoute = pathname.startsWith("/assistant");
  // These pages render their own back-button header; a second app bar would double the chrome.
  const hasOwnHeader = ["/tasks", "/agenda", "/planner", "/productivity"].some(
    (route) => pathname === route || pathname.startsWith(`${route}/`)
  );

  return (
    <div className="min-h-dvh bg-background text-foreground">
      {/* Desktop persistent command sidebar */}
      <DesktopSidebar
        owner={owner}
        unreadNotifications={unreadNotifications}
        onOpenCapture={() => setCaptureOpen(true)}
      />

      {/* Mobile compact header (Home & Assistant render their own Stitch headers) */}
      {!isHomeRoute && !isAssistantRoute && !hasOwnHeader && (
        <header className="sticky top-0 z-30 flex h-14 items-center justify-between border-b border-border/70 bg-background/85 px-4 backdrop-blur-xl md:hidden">
          <Link
            href="/"
            aria-label="Beranda JAWIR"
            className="flex min-h-10 items-center gap-2 rounded-lg text-sm font-semibold tracking-tight text-foreground"
          >
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src="/icons/Icon%20Jawir%20app.png"
              alt=""
              aria-hidden="true"
              className="size-8 rounded-lg object-contain"
            />
            <span className="font-bold tracking-tight">JAWIR</span>
          </Link>

          <div className="flex items-center gap-1">
            <Link
              href="/guide"
              aria-label="Panduan penggunaan JAWIR"
              className="grid size-10 place-items-center rounded-full text-foreground hover:bg-surface-subtle focus-visible:outline-2 focus-visible:outline-ring"
            >
              <CircleHelp className="size-5" aria-hidden="true" />
            </Link>
            <Button
              type="button"
              variant="ghost"
              size="icon"
              onClick={() => setCaptureOpen(true)}
              aria-label="Buat item baru"
              className="size-10 rounded-full text-foreground hover:bg-surface-subtle"
            >
              <Plus className="size-5" />
            </Button>

            <NotificationBell unreadCount={unreadNotifications} compact />
          </div>
        </header>
      )}

      {/* Main workspace area */}
      <main className="min-w-0 pb-28 md:pl-60 md:pb-12 lg:pl-64">
        <PwaStatusBanner />
        {lastCaptured && (
          <div
            role="status"
            className="border-b border-lavender/30 bg-lavender-soft px-4 py-2 text-center font-mono text-xs text-foreground"
          >
            {lastCaptured}
          </div>
        )}
        {children}
      </main>

      {/* Mobile 5-tab bottom navigation */}
      <MobileBottomNav />

      {/* Global quick capture modal */}
      <QuickCaptureDialog
        open={captureOpen || Boolean(shortcutKind)}
        onOpenChange={(nextOpen) => {
          setCaptureOpen(nextOpen);
          if (!nextOpen && shortcutKind) {
            router.replace(pathname, { scroll: false });
          }
        }}
        initialKind={shortcutKind ?? "note"}
        onCapture={handleCapture}
      />
    </div>
  );
}
