"use client";

import * as React from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { LogOut, Plus } from "lucide-react";
import { NAV_ITEMS } from "@/lib/navigation";
import { authClient } from "@/lib/auth/client";
import { Button } from "@/components/ui/button";
import { NotificationBell } from "@/components/notifications/notification-bell";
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

export function DesktopSidebar({
  owner,
  unreadNotifications = 0,
  onOpenCapture,
}: DesktopSidebarProps) {
  const pathname = usePathname();
  const router = useRouter();
  const [signingOut, setSigningOut] = React.useState(false);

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
      className="hidden md:fixed md:inset-y-0 md:left-0 md:z-30 md:flex md:w-60 md:flex-col md:border-r md:border-sidebar-border md:bg-sidebar lg:w-64"
    >
      {/* Brand header */}
      <div className="flex h-16 items-center justify-between px-5">
        <Link
          href="/"
          aria-label="Beranda JAWIR AI"
          className="flex items-center text-sm font-semibold tracking-tight text-foreground"
        >
          <span className="inline-flex items-center rounded-md px-1.5 py-0.5 dark:bg-white/95">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src="/icons/Logo%20Jawir%20AI.png"
              alt="JAWIR AI"
              className="h-7 w-auto object-contain"
            />
          </span>
        </Link>
        <NotificationBell unreadCount={unreadNotifications} compact />
      </div>

      {/* Quick Capture CTA */}
      <div className="px-3 pb-4">
        <Button
          type="button"
          variant="outline"
          onClick={onOpenCapture}
          className="min-h-11 w-full justify-between border-border bg-surface px-3 text-sm font-normal text-foreground hover:bg-accent"
        >
          <span className="flex items-center gap-2">
            <Plus className="size-4 text-lavender" />
            Catat Cepat
          </span>
          <span className="font-mono text-[11px] text-muted-foreground">
            Simpan
          </span>
        </Button>
      </div>

      {/* Main navigation */}
      <nav className="flex-1 space-y-0.5 overflow-y-auto px-3">
        {NAV_ITEMS.map((item) => {
          const isActive =
            item.href === "/"
              ? pathname === "/"
              : pathname.startsWith(item.href);
          const Icon = item.icon;

          return (
            <Link
              key={item.id}
              href={item.href}
              aria-current={isActive ? "page" : undefined}
              className={cn(
                "flex min-h-11 items-center gap-3 rounded-lg px-3 text-sm transition-colors",
                isActive
                  ? "bg-sidebar-accent font-medium text-foreground"
                  : "text-muted-foreground hover:bg-sidebar-accent/60 hover:text-foreground"
              )}
            >
              {item.id === "assistant" ? (
                /* eslint-disable-next-line @next/next/no-img-element */
                <img
                  src="/icons/Icon%20Jawir%20app.png"
                  alt=""
                  aria-hidden="true"
                  className={cn(
                    "size-4 shrink-0 rounded object-contain transition-opacity",
                    isActive ? "opacity-100" : "opacity-80"
                  )}
                />
              ) : (
                <Icon
                  className={cn(
                    "size-4 shrink-0",
                    isActive ? "text-lavender" : "text-muted-foreground"
                  )}
                />
              )}
              <span className="truncate">{item.label}</span>
            </Link>
          );
        })}
      </nav>

      {/* Footer: owner metadata + sign out */}
      <div className="space-y-2 border-t border-sidebar-border p-3">
        {owner && (
          <div className="flex items-center justify-between gap-2 rounded-lg bg-surface-subtle px-3 py-2.5">
            <div className="min-w-0">
              <p className="truncate text-xs font-medium text-foreground">
                {owner.displayName}
              </p>
              <p className="truncate font-mono text-[10px] text-muted-foreground">
                {owner.email}
              </p>
            </div>
            <Button
              type="button"
              variant="ghost"
              size="icon"
              disabled={signingOut}
              onClick={handleSignOut}
              aria-label="Keluar"
              className="min-h-11 min-w-11 shrink-0 text-muted-foreground hover:text-foreground"
            >
              <LogOut className="size-4" />
            </Button>
          </div>
        )}
      </div>
    </aside>
  );
}
