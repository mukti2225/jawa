"use client";

import * as React from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  ArrowLeft,
  Check,
  MessageSquare,
  Pencil,
  Search,
  SquarePen,
  Trash2,
  X,
} from "lucide-react";
import { PageContainer } from "@/components/layout/page-container";
import { EmptyState } from "@/components/shared/empty-state";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  createNewConversationAction,
  deleteConversationAction,
  renameConversationAction,
} from "@/lib/workspace/ai-actions";

export interface ConversationHistoryItem {
  id: string;
  title: string;
  updatedAtIso: string;
  updatedLabel: string;
}

function getTimeGroupLabel(iso: string): string {
  const date = new Date(iso);
  const now = new Date();
  const diffDays = Math.floor(
    (now.getTime() - date.getTime()) / (1000 * 60 * 60 * 24)
  );
  if (diffDays <= 0 && now.getDate() === date.getDate()) return "Hari ini";
  if (diffDays <= 1) return "Kemarin";
  if (diffDays <= 7) return "7 Hari Terakhir";
  return "Lebih Lama";
}

export function ConversationHistoryView({
  conversations,
}: {
  conversations: ConversationHistoryItem[];
}) {
  const router = useRouter();
  const [query, setQuery] = React.useState("");
  const [creating, setCreating] = React.useState(false);
  const [editingId, setEditingId] = React.useState<string | null>(null);
  const [editTitle, setEditTitle] = React.useState("");
  const [confirmDeleteId, setConfirmDeleteId] = React.useState<string | null>(
    null
  );
  const [busyId, setBusyId] = React.useState<string | null>(null);
  const [error, setError] = React.useState<string | null>(null);

  const filtered = React.useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return conversations;
    return conversations.filter((c) => c.title.toLowerCase().includes(q));
  }, [conversations, query]);

  const grouped = React.useMemo(() => {
    const groups = new Map<string, ConversationHistoryItem[]>();
    for (const item of filtered) {
      const label = getTimeGroupLabel(item.updatedAtIso);
      const list = groups.get(label) ?? [];
      list.push(item);
      groups.set(label, list);
    }
    return Array.from(groups.entries());
  }, [filtered]);

  const handleNewConversation = async () => {
    if (creating) return;
    setCreating(true);
    setError(null);
    const res = await createNewConversationAction();
    setCreating(false);
    if (!res.ok) {
      setError(res.error);
      return;
    }
    router.push(`/assistant?c=${res.data.conversationId}`);
  };

  const handleRename = async (id: string) => {
    if (!editTitle.trim() || busyId) return;
    setBusyId(id);
    setError(null);
    const res = await renameConversationAction({
      conversationId: id,
      title: editTitle.trim(),
    });
    setBusyId(null);
    if (!res.ok) {
      setError(res.error);
      return;
    }
    setEditingId(null);
  };

  const handleDelete = async (id: string) => {
    if (busyId) return;
    setBusyId(id);
    setError(null);
    const res = await deleteConversationAction({ conversationId: id });
    setBusyId(null);
    if (!res.ok) {
      setError(res.error);
      return;
    }
    setConfirmDeleteId(null);
  };

  return (
    <PageContainer size="narrow" className="space-y-6">
      <header className="flex items-center justify-between border-b border-border pb-3">
        <Link
          href="/assistant"
          aria-label="Kembali ke JAWIR"
          className="inline-flex min-h-11 items-center gap-2 rounded-lg px-2 text-sm font-medium text-foreground transition-colors hover:bg-accent"
        >
          <ArrowLeft className="size-4" />
          <span>Kembali</span>
        </Link>

        <h1 className="text-base font-semibold tracking-tight text-foreground">
          Riwayat Percakapan
        </h1>

        <Button
          type="button"
          variant="ghost"
          size="icon"
          aria-label="Percakapan baru"
          disabled={creating}
          onClick={handleNewConversation}
          className="min-h-11 min-w-11 text-muted-foreground hover:text-foreground"
        >
          <SquarePen className="size-5" />
        </Button>
      </header>

      <div className="relative">
        <Search className="pointer-events-none absolute top-1/2 left-3.5 size-4 -translate-y-1/2 text-muted-foreground" />
        <Input
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder="Cari percakapan..."
          aria-label="Cari percakapan"
          className="min-h-11 bg-surface pl-10"
        />
      </div>

      {error && (
        <div
          role="alert"
          className="rounded-lg border border-destructive/40 bg-destructive/10 px-3.5 py-2.5 text-xs text-destructive"
        >
          {error}
        </div>
      )}

      {grouped.length === 0 ? (
        <EmptyState
          icon={MessageSquare}
          title={
            conversations.length === 0
              ? "Belum ada riwayat percakapan"
              : "Percakapan tidak ditemukan"
          }
          description="Mulai percakapan baru bersama JAWIR."
          action={
            <Button
              type="button"
              onClick={handleNewConversation}
              disabled={creating}
              className="min-h-11 gap-2"
            >
              <SquarePen className="size-4" />
              <span>Percakapan Baru</span>
            </Button>
          }
        />
      ) : (
        <div className="space-y-6">
          {grouped.map(([groupLabel, items]) => (
            <section key={groupLabel} className="space-y-2">
              <h2 className="px-1 text-xs font-medium uppercase tracking-wider text-muted-foreground">
                {groupLabel}
              </h2>
              <div className="divide-y divide-border overflow-hidden rounded-xl border border-border bg-surface">
                {items.map((item) => (
                  <div
                    key={item.id}
                    className="flex flex-col gap-2 px-4 py-3"
                  >
                    {editingId === item.id ? (
                      <div className="flex items-center gap-2">
                        <Input
                          value={editTitle}
                          onChange={(e) => setEditTitle(e.target.value)}
                          aria-label="Judul baru percakapan"
                          className="min-h-11 flex-1"
                        />
                        <Button
                          type="button"
                          size="icon"
                          aria-label="Simpan judul"
                          disabled={busyId === item.id || !editTitle.trim()}
                          onClick={() => handleRename(item.id)}
                          className="min-h-11 min-w-11 shrink-0"
                        >
                          <Check className="size-4" />
                        </Button>
                        <Button
                          type="button"
                          variant="ghost"
                          size="icon"
                          aria-label="Batal ubah judul"
                          onClick={() => setEditingId(null)}
                          className="min-h-11 min-w-11 shrink-0"
                        >
                          <X className="size-4" />
                        </Button>
                      </div>
                    ) : (
                      <div className="flex items-center justify-between gap-2">
                        <Link
                          href={`/assistant?c=${item.id}`}
                          className="min-w-0 flex-1 py-1"
                        >
                          <p className="truncate text-sm font-medium text-foreground">
                            {item.title}
                          </p>
                          <p className="text-xs text-muted-foreground">
                            {item.updatedLabel}
                          </p>
                        </Link>

                        <div className="flex shrink-0 items-center gap-1">
                          <Button
                            type="button"
                            variant="ghost"
                            size="icon"
                            aria-label={`Ubah judul ${item.title}`}
                            onClick={() => {
                              setEditingId(item.id);
                              setEditTitle(item.title);
                              setConfirmDeleteId(null);
                            }}
                            className="min-h-11 min-w-11 text-muted-foreground hover:text-foreground"
                          >
                            <Pencil className="size-4" />
                          </Button>
                          <Button
                            type="button"
                            variant="ghost"
                            size="icon"
                            aria-label={`Hapus ${item.title}`}
                            onClick={() =>
                              setConfirmDeleteId(
                                confirmDeleteId === item.id ? null : item.id
                              )
                            }
                            className="min-h-11 min-w-11 text-muted-foreground hover:text-destructive"
                          >
                            <Trash2 className="size-4" />
                          </Button>
                        </div>
                      </div>
                    )}

                    {confirmDeleteId === item.id && (
                      <div className="flex items-center justify-between gap-2 rounded-lg border border-destructive/30 bg-destructive/5 px-3 py-2 text-xs">
                        <span className="text-foreground">
                          Hapus percakapan ini?
                        </span>
                        <div className="flex gap-1.5">
                          <Button
                            type="button"
                            variant="destructive"
                            size="sm"
                            disabled={busyId === item.id}
                            onClick={() => handleDelete(item.id)}
                            className="min-h-9"
                          >
                            Hapus
                          </Button>
                          <Button
                            type="button"
                            variant="outline"
                            size="sm"
                            onClick={() => setConfirmDeleteId(null)}
                            className="min-h-9"
                          >
                            Batal
                          </Button>
                        </div>
                      </div>
                    )}
                  </div>
                ))}
              </div>
            </section>
          ))}
        </div>
      )}
    </PageContainer>
  );
}
