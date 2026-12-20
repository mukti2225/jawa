"use client";

import * as React from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import {
  CircleHelp,
  LogOut,
  Plus,
  Sparkles,
  SquarePen,
} from "lucide-react";
import { authClient } from "@/lib/auth/client";
import { Button } from "@/components/ui/button";
import { NotificationBell } from "@/components/notifications/notification-bell";
import { GUIDE_ICONS } from "@/components/guide/guide-icons";
import { GUIDE_FEATURES, type GuideIconKey } from "@/lib/i18n/guide";
import { cn } from "cn";

export interface ShellOwner {
  displayName: string;
  email: string;
}

interface DesktopSidebarProps {
  owner: ShellOwner | null;
  unreadNotifications?: number;
  onOpenCapture: () => void;
}

interface NavGroup {
  label: string;
  ids: readonly GuideIconKey[];
}

// Groups answer "where do I go for what?" — each link also carries its one-line purpose as a tooltip.
const NAV_GROUPS: readonly NavGroup[] = [
  { label: "Hari ini", ids: ["home", "tasks", "agenda", "planner", "productivity"] },
  { label: "Pengetahuan", ids: ["projects", "memory"] },
  { label: "Sistem", ids: ["settings"] },
];

const FEATURES_BY_ID = new Map(GUIDE_FEATURES.map((f) => [f.id, f]));

function getInitials(name: string): string {
  const parts = name.trim().split(/\s+/);
  if (parts.length >= 2) {
    return `${parts[0][0] ?? ""}${parts[1][0] ?? ""}`.toUpperCase();
  }
  return (name.slice(0, 2) || "JW").toUpperCase();
}

export function DesktopSidebar({
  owner,
  unreadNotifications = 0,
  onOpenCapture,
}: DesktopSidebarProps) {
  const pathname = usePathname();
  const router = useRouter();
  const [signingOut, setSigningOut] = React.useState(false);

  const isAssistant = pathname.startsWith("/assistant");

  const handleSignOut = async () => {
    setSigningOut(true);
    try {
      await authClient.signOut();
      router.replace("/auth/sign-in");
      router.refresh();
    } finally {
      setSigningOut(false);
    }
  };

  return (
    <aside
      aria-label="Navigasi utama"
      className="hidden md:fixed md:inset-y-0 md:left-0 md:z-30 md:flex md:w-60 md:flex-col md:justify-between md:border-r md:border-sidebar-border md:bg-sidebar md:p-4 lg:w-64"
    >
      <div className="flex min-h-0 flex-col gap-5 overflow-y-auto">
        {/* Stitch Brand Header */}
        <div className="flex items-center justify-between px-1">
          <Link
            href="/"
            aria-label="Beranda JAWIR"
            className="flex items-center gap-2.5 rounded-lg focus-visible:outline-2 focus-visible:outline-ring"
          >
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src="/icons/Icon%20Jawir%20app.png"
              alt=""
              aria-hidden="true"
              className="size-8 rounded-lg object-contain"
            />
            <span className="text-base font-bold tracking-tight text-foreground">
              JAWIR
            </span>
          </Link>
          <NotificationBell unreadCount={unreadNotifications} compact />
        </div>

        {/* Primary CTA */}
        <div className="flex flex-col gap-2">
          <Link
            href="/assistant"
            className={cn(
              "inline-flex min-h-10 items-center justify-center gap-2 rounded-full bg-primary px-4 py-2 text-sm font-medium text-primary-foreground transition-opacity hover:opacity-90"
            )}
          >
            {isAssistant ? (
              <SquarePen className="size-4" aria-hidden="true" />
            ) : (
              <Sparkles className="size-4" aria-hidden="true" />
            )}
            <span>{isAssistant ? "Obrolan Baru" : "Tanya JAWIR"}</span>
          </Link>

          <Button
            type="button"
            variant="outline"
            onClick={onOpenCapture}
            className="min-h-10 w-full justify-between rounded-full border-border bg-surface px-3.5 text-xs font-medium text-foreground hover:bg-accent"
          >
            <span className="flex items-center gap-2">
              <Plus className="size-3.5 text-primary" />
              Catat Cepat
            </span>
            <span className="font-mono text-[11px] text-muted-foreground">
              Simpan
            </span>
          </Button>
        </div>

        {/* Grouped navigation */}
        <nav aria-label="Menu utama" className="flex flex-col gap-4">
          {NAV_GROUPS.map((group) => (
            <div key={group.label} className="flex flex-col gap-1">
              <p className="px-3.5 text-[11px] font-semibold tracking-wider text-muted-foreground uppercase">
                {group.label}
              </p>
              {group.ids.map((id) => {
                const item = FEATURES_BY_ID.get(id);
                if (!item) return null;
                const isActive =
                  item.href === "/"
                    ? pathname === "/"
                    : pathname.startsWith(item.href);
                const Icon = GUIDE_ICONS[id];

                return (
                  <Link
                    key={id}
                    href={item.href}
                    title={item.summary}
                    aria-current={isActive ? "page" : undefined}
                    className={cn(
                      "flex min-h-10 items-center gap-3 rounded-full px-3.5 py-2 text-sm font-medium transition-colors focus-visible:outline-2 focus-visible:outline-ring",
                      isActive
                        ? "bg-secondary text-primary"
                        : "text-muted-foreground hover:bg-surface-subtle hover:text-foreground"
                    )}
                  >
                    <Icon className="size-4 shrink-0" aria-hidden="true" />
                    <span>{item.label}</span>
                  </Link>
                );
              })}
              {group.label === "Sistem" && (
                <Link
                  href="/guide"
                  title="Penjelasan setiap fitur dalam bahasa sederhana"
                  aria-current={pathname.startsWith("/guide") ? "page" : undefined}
                  className={cn(
                    "flex min-h-10 items-center gap-3 rounded-full px-3.5 py-2 text-sm font-medium transition-colors focus-visible:outline-2 focus-visible:outline-ring",
                    pathname.startsWith("/guide")
                      ? "bg-secondary text-primary"
                      : "text-muted-foreground hover:bg-surface-subtle hover:text-foreground"
                  )}
                >
                  <CircleHelp className="size-4 shrink-0" aria-hidden="true" />
                  <span>Panduan</span>
                </Link>
              )}
            </div>
          ))}
        </nav>
      </div>

      {/* Owner Footer */}
      {owner && (
        <div className="flex items-center justify-between gap-2 border-t border-border pt-3">
          <div className="flex min-w-0 items-center gap-2.5">
            <div className="flex size-9 shrink-0 items-center justify-center rounded-full bg-primary text-xs font-semibold text-primary-foreground">
              {getInitials(owner.displayName)}
            </div>
            <div className="flex min-w-0 flex-col">
              <span className="truncate text-sm font-medium text-foreground">
                {owner.displayName}
              </span>
              <span className="truncate text-xs text-muted-foreground">
                {owner.email}
              </span>
            </div>
          </div>
          <Button
            type="button"
            variant="ghost"
            size="icon"
            disabled={signingOut}
            onClick={handleSignOut}
            aria-label="Keluar"
            className="size-9 shrink-0 rounded-full text-muted-foreground hover:text-destructive"
          >
            <LogOut className="size-4" />
          </Button>
        </div>
      )}
    </aside>
  );
}
