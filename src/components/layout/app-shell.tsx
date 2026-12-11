"use client";

import * as React from "react";
import Link from "next/link";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { FolderKanban, Plus } from "lucide-react";
import {
  DesktopSidebar,
  type ShellOwner,
} from "@/components/layout/desktop-sidebar";
import { MobileBottomNav } from "@/components/layout/mobile-bottom-nav";
import { ThemeToggle } from "@/components/theme/theme-toggle";
import { NotificationBell } from "@/components/notifications/notification-bell";
import { PwaStatusBanner } from "@/components/pwa/pwa-status-banner";
import { QuickCaptureDialog } from "@/components/shared/quick-capture-dialog";
import { parseCaptureShortcut } from "@/lib/pwa/shortcuts";
import { Button } from "@/components/ui/button";
import { cn } from "cn";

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
  const isProjectsActive = pathname.startsWith("/projects");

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

  return (
    <div className="min-h-dvh bg-background text-foreground">
      {/* Desktop persistent command sidebar */}
      <DesktopSidebar
        owner={owner}
        unreadNotifications={unreadNotifications}
        onOpenCapture={() => setCaptureOpen(true)}
      />

      {/* Mobile compact header */}
      <header className="sticky top-0 z-30 flex h-14 items-center justify-between border-b border-border bg-background/95 px-3 backdrop-blur-md md:hidden">
        <Link
          href="/"
          aria-label="Beranda JAWIR AI"
          className="flex min-h-11 items-center px-1 text-sm font-semibold tracking-tight text-foreground"
        >
          <span className="inline-flex items-center rounded-md px-1.5 py-0.5 dark:bg-white/95">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src="/icons/Logo%20Jawir%20AI.png"
              alt="JAWIR AI"
              className="h-6 w-auto object-contain"
            />
          </span>
        </Link>

        <div className="flex items-center gap-0.5">
          <Link
            href="/projects"
            aria-current={isProjectsActive ? "page" : undefined}
            className={cn(
              "inline-flex min-h-11 items-center gap-1.5 rounded-lg px-2.5 text-xs font-medium transition-colors",
              isProjectsActive
                ? "bg-accent text-foreground"
                : "text-muted-foreground hover:text-foreground"
            )}
          >
            <FolderKanban
              className={cn(
                "size-4",
                isProjectsActive ? "text-lavender" : "text-muted-foreground"
              )}
            />
            <span>Proyek</span>
          </Link>

          <Button
            type="button"
            variant="ghost"
            size="icon"
            onClick={() => setCaptureOpen(true)}
            aria-label="Buka catat cepat"
            className="min-h-11 min-w-11 text-muted-foreground hover:text-foreground"
          >
            <Plus className="size-4" />
          </Button>

          <NotificationBell unreadCount={unreadNotifications} compact />

          <ThemeToggle compact />
        </div>
      </header>

      {/* Main workspace area */}
      <main className="min-w-0 pb-24 md:pl-60 md:pb-12 lg:pl-64">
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
