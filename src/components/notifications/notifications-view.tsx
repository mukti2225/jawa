"use client";

import * as React from "react";
import Link from "next/link";
import { ArrowLeft, CheckCheck, RefreshCw, Settings, X } from "lucide-react";
import { PageContainer } from "@/components/layout/page-container";
import { PageHeader } from "@/components/shared/page-header";
import { EmptyState } from "@/components/shared/empty-state";
import { Button } from "@/components/ui/button";
import {
  dismissNotificationAction,
  markAllNotificationsReadAction,
  markNotificationReadAction,
  syncNotificationsAction,
} from "@/lib/workspace/notification-actions";
import {
  NOTIFICATION_CATEGORIES,
  NOTIFICATION_CATEGORY_LABELS,
  NOTIFICATION_PRIORITIES,
  type NotificationCategory,
} from "@/core/notifications/types";
import { translatePriorityId, translateStatusId } from "@/lib/i18n/id";
import { cn } from "cn";

export interface NotificationInboxItem {
  id: string;
  category: string;
  title: string;
  message: string;
  priority: string;
  sourceType: string;
  relatedUrl: string;
  deliveryStatus: string;
  isRead: boolean;
  createdAt: string;
}

interface NotificationsViewProps {
  timezone: string;
  unreadCount: number;
  items: NotificationInboxItem[];
}

export function NotificationsView({
  timezone,
  unreadCount,
  items,
}: NotificationsViewProps) {
  const [categoryFilter, setCategoryFilter] = React.useState<string>("all");
  const [priorityFilter, setPriorityFilter] = React.useState<string>("all");
  const [syncing, setSyncing] = React.useState(false);
  const [markingAll, setMarkingAll] = React.useState(false);
  const [busyId, setBusyId] = React.useState<string | null>(null);
  const [notice, setNotice] = React.useState<string | null>(null);

  const filtered = React.useMemo(() => {
    return items.filter((item) => {
      if (categoryFilter !== "all" && item.category !== categoryFilter) {
        return false;
      }
      if (priorityFilter !== "all" && item.priority !== priorityFilter) {
        return false;
      }
      return true;
    });
  }, [items, categoryFilter, priorityFilter]);

  const handleSync = async () => {
    setSyncing(true);
    setNotice(null);
    const res = await syncNotificationsAction();
    setSyncing(false);
    setNotice(
      res.ok
        ? `Mengumpulkan ${res.data.collected} notifikasi baru, memproses ${res.data.processed}.`
        : res.error
    );
  };

  const handleMarkAllRead = async () => {
    setMarkingAll(true);
    const res = await markAllNotificationsReadAction();
    setMarkingAll(false);
    setNotice(res.ok ? "Semua notifikasi ditandai sudah dibaca." : res.error);
  };

  return (
    <PageContainer size="wide" className="space-y-8">
      <PageHeader
        meta={`Kotak Masuk Notifikasi · ${timezone}`}
        badge={unreadCount > 0 ? `${unreadCount} belum dibaca` : "Semua terbaca"}
        title="Notifikasi"
        description="Kotak masuk persisten untuk tenggat waktu, ringkasan, rekomendasi, dan peringatan sistem."
        actions={
          <div className="flex flex-wrap items-center gap-2">
            <Button
              type="button"
              size="sm"
              variant="outline"
              disabled={syncing}
              onClick={handleSync}
              className="min-h-11 gap-1.5"
            >
              <RefreshCw className={cn("size-4", syncing && "animate-spin")} />
              <span>{syncing ? "Menyinkronkan..." : "Kumpulkan"}</span>
            </Button>
            {unreadCount > 0 && (
              <Button
                type="button"
                size="sm"
                variant="outline"
                disabled={markingAll}
                onClick={handleMarkAllRead}
                className="min-h-11 gap-1.5"
              >
                <CheckCheck className="size-4" />
                <span>Tandai semua dibaca</span>
              </Button>
            )}
            <Link
              href="/settings"
              className="inline-flex min-h-11 items-center gap-1.5 rounded-lg border border-border bg-surface px-3 text-xs font-medium text-foreground transition-colors hover:bg-accent"
            >
              <Settings className="size-4 text-muted-foreground" />
              <span>Preferensi</span>
            </Link>
            <Link
              href="/"
              className="inline-flex min-h-11 items-center gap-1.5 rounded-lg border border-border bg-surface px-3 text-xs font-medium text-foreground transition-colors hover:bg-accent"
            >
              <ArrowLeft className="size-4 text-muted-foreground" />
              <span>Beranda</span>
            </Link>
          </div>
        }
      />

      {notice && <p className="font-mono text-xs text-lavender">{notice}</p>}

      <section aria-label="Filter notifikasi" className="flex flex-wrap gap-2">
        <select
          aria-label="Filter berdasarkan kategori"
          value={categoryFilter}
          onChange={(e) => setCategoryFilter(e.target.value)}
          className="h-10 rounded-lg border border-border bg-surface px-3 text-xs text-foreground"
        >
          <option value="all">Semua kategori</option>
          {NOTIFICATION_CATEGORIES.map((cat) => (
            <option key={cat} value={cat}>
              {NOTIFICATION_CATEGORY_LABELS[cat]}
            </option>
          ))}
        </select>

        <select
          aria-label="Filter berdasarkan prioritas"
          value={priorityFilter}
          onChange={(e) => setPriorityFilter(e.target.value)}
          className="h-10 rounded-lg border border-border bg-surface px-3 text-xs text-foreground"
        >
          <option value="all">Semua prioritas</option>
          {NOTIFICATION_PRIORITIES.map((pri) => (
            <option key={pri} value={pri}>
              {translatePriorityId(pri)}
            </option>
          ))}
        </select>
      </section>

      {filtered.length === 0 ? (
        <EmptyState
          title="Tidak ada notifikasi di tampilan ini"
          description="Klik Kumpulkan untuk menarik tenggat, ringkasan, atau rekomendasi yang belum dibaca, atau ubah filter."
        />
      ) : (
        <div className="divide-y divide-border rounded-xl border border-border bg-surface">
          {filtered.map((item) => {
            const catLabel =
              NOTIFICATION_CATEGORY_LABELS[
                item.category as NotificationCategory
              ] ?? item.category;
            return (
              <div
                key={item.id}
                className={cn(
                  "flex flex-col gap-3 p-4 sm:flex-row sm:items-start sm:justify-between sm:p-5",
                  !item.isRead && "bg-lavender/5"
                )}
              >
                <div className="min-w-0 space-y-1.5">
                  <div className="flex flex-wrap items-center gap-2">
                    {!item.isRead && (
                      <span className="size-2 rounded-full bg-lavender" />
                    )}
                    <span className="rounded-full bg-muted px-2 py-0.5 font-mono text-[10px] uppercase tracking-wider text-muted-foreground">
                      {translatePriorityId(item.priority)}
                    </span>
                    <span className="font-mono text-[11px] text-muted-foreground">
                      {catLabel} · {translateStatusId(item.deliveryStatus)}
                    </span>
                    <span className="font-mono text-[11px] text-muted-foreground">
                      {item.createdAt}
                    </span>
                  </div>
                  <h2 className="text-sm font-medium text-foreground">
                    {item.title}
                  </h2>
                  <p className="text-xs leading-relaxed text-muted-foreground">
                    {item.message}
                  </p>
                </div>

                <div className="flex shrink-0 flex-wrap items-center gap-1.5">
                  <Link
                    href={item.relatedUrl}
                    className="inline-flex min-h-10 items-center rounded-lg border border-border bg-background px-3 text-xs font-medium text-foreground transition-colors hover:bg-accent"
                  >
                    Buka
                  </Link>
                  {!item.isRead && (
                    <Button
                      type="button"
                      size="sm"
                      variant="outline"
                      disabled={busyId === item.id}
                      onClick={async () => {
                        setBusyId(item.id);
                        await markNotificationReadAction(item.id);
                        setBusyId(null);
                      }}
                      className="min-h-10 text-xs"
                    >
                      Tandai dibaca
                    </Button>
                  )}
                  <Button
                    type="button"
                    size="sm"
                    variant="ghost"
                    aria-label={`Abaikan ${item.title}`}
                    disabled={busyId === item.id}
                    onClick={async () => {
                      setBusyId(item.id);
                      await dismissNotificationAction(item.id);
                      setBusyId(null);
                    }}
                    className="min-h-10 px-2.5 text-muted-foreground"
                  >
                    <X className="size-4" />
                  </Button>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </PageContainer>
  );
}
