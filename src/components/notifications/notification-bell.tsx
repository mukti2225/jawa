"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { Bell } from "lucide-react";
import { cn } from "cn";

interface NotificationBellProps {
  unreadCount: number;
  compact?: boolean;
}

export function NotificationBell({
  unreadCount,
  compact = false,
}: NotificationBellProps) {
  const pathname = usePathname();
  const isActive = pathname.startsWith("/notifications");

  return (
    <Link
      href="/notifications"
      aria-label={
        unreadCount > 0
          ? `Notifikasi (${unreadCount} belum dibaca)`
          : "Notifikasi"
      }
      aria-current={isActive ? "page" : undefined}
      className={cn(
        "relative inline-flex min-h-11 items-center justify-center rounded-lg transition-colors",
        compact ? "min-w-11 px-2" : "gap-2 px-2.5 text-xs font-medium",
        isActive
          ? "bg-accent text-foreground"
          : "text-muted-foreground hover:bg-accent/60 hover:text-foreground"
      )}
    >
      <Bell
        className={cn(
          "size-4 shrink-0",
          isActive || unreadCount > 0 ? "text-lavender" : "text-muted-foreground"
        )}
      />
      {!compact && <span>Kotak Masuk</span>}
      {unreadCount > 0 && (
        <span
          className={cn(
            "inline-flex items-center justify-center rounded-full bg-lavender px-1.5 font-mono text-[10px] font-semibold text-black",
            compact ? "absolute top-1.5 right-1.5 min-w-4 h-4" : "min-w-5 h-5"
          )}
        >
          {unreadCount > 99 ? "99+" : unreadCount}
        </span>
      )}
    </Link>
  );
}
