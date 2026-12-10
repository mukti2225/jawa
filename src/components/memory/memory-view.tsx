"use client";

import * as React from "react";
import { Bookmark, Lock, Plus, Search, Trash2, Unlock, X } from "lucide-react";
import { PageContainer } from "@/components/layout/page-container";
import { PageHeader } from "@/components/shared/page-header";
import { SectionHeader } from "@/components/shared/section-header";
import { EmptyState } from "@/components/shared/empty-state";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  createMemoryAction,
  deleteMemoryAction,
  toggleMemorySensitivityAction,
} from "@/lib/workspace/actions";
import { cn } from "cn";

export interface MemoryViewItem {
  id: string;
  title: string;
  content: string;
  tags: string[];
  source: string;
  isSensitive: boolean;
  createdAt: string;
  projectName: string | null;
}

export interface ProjectOption {
  id: string;
  name: string;
}

interface MemoryViewProps {
  memories: MemoryViewItem[];
  projects: ProjectOption[];
}

export function MemoryView({ memories, projects }: MemoryViewProps) {
  const [query, setQuery] = React.useState("");
  const [selectedTag, setSelectedTag] = React.useState<string | null>(null);
  const [composerOpen, setComposerOpen] = React.useState(false);

  const [newTitle, setNewTitle] = React.useState("");
  const [newContent, setNewContent] = React.useState("");
  const [newTags, setNewTags] = React.useState("");
  const [newProjectId, setNewProjectId] = React.useState("");
  const [newSensitive, setNewSensitive] = React.useState(false);

  const [pending, setPending] = React.useState(false);
  const [busyId, setBusyId] = React.useState<string | null>(null);
  const [feedback, setFeedback] = React.useState<{
    type: "ok" | "error";
    message: string;
  } | null>(null);

  const allTags = React.useMemo(() => {
    const tagSet = new Set<string>();
    for (const item of memories) {
      for (const tag of item.tags) tagSet.add(tag);
    }
    return Array.from(tagSet).sort();
  }, [memories]);

  const filtered = React.useMemo(() => {
    const normalized = query.trim().toLowerCase();
    return memories.filter((item) => {
      const matchesTag = !selectedTag || item.tags.includes(selectedTag);
      const matchesQuery =
        !normalized ||
        item.title.toLowerCase().includes(normalized) ||
        item.content.toLowerCase().includes(normalized) ||
        item.tags.some((tag) => tag.toLowerCase().includes(normalized));
      return matchesTag && matchesQuery;
    });
  }, [memories, query, selectedTag]);

  const handleAddMemory = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!newTitle.trim() || !newContent.trim()) return;

    setPending(true);
    setFeedback(null);
    const result = await createMemoryAction({
      title: newTitle,
      content: newContent,
      tags: newTags,
      source: "Manual",
      projectId: newProjectId || null,
      isSensitive: newSensitive,
    });
    setPending(false);

    if (!result.ok) {
      setFeedback({ type: "error", message: result.error });
      return;
    }

    setNewTitle("");
    setNewContent("");
    setNewTags("");
    setNewProjectId("");
    setNewSensitive(false);
    setComposerOpen(false);
    setFeedback({ type: "ok", message: "Ingatan berhasil disimpan ke Neon PostgreSQL." });
  };

  const handleToggleSensitive = async (memoryId: string) => {
    setBusyId(memoryId);
    setFeedback(null);
    const result = await toggleMemorySensitivityAction({ memoryId });
    setBusyId(null);
    if (!result.ok) {
      setFeedback({ type: "error", message: result.error });
    } else {
      setFeedback({
        type: "ok",
        message: result.data.isSensitive
          ? "Ditandai sensitif (dikecualikan dari AI)."
          : "Tanda sensitif dihapus.",
      });
    }
  };

  const handleDelete = async (memoryId: string) => {
    setBusyId(memoryId);
    setFeedback(null);
    const result = await deleteMemoryAction({ memoryId });
    setBusyId(null);
    if (!result.ok) {
      setFeedback({ type: "error", message: result.error });
    } else {
      setFeedback({ type: "ok", message: "Ingatan dihapus." });
    }
  };

  return (
    <PageContainer className="space-y-8">
      <PageHeader
        meta={`${memories.length} entri · Pencarian kata kunci`}
        badge="Neon Terhubung"
        title="Ingatan"
        description="Catatan personal, ide, dan konteks proyek lengkap dengan sumber dan waktu."
        actions={
          <Button
            type="button"
            variant={composerOpen ? "outline" : "default"}
            onClick={() => setComposerOpen((prev) => !prev)}
            className="min-h-11 gap-2 px-4"
          >
            {composerOpen ? (
              <>
                <X className="size-4" />
                Tutup
              </>
            ) : (
              <>
                <Plus className="size-4" />
                Catatan Baru
              </>
            )}
          </Button>
        }
      />

      {feedback && (
        <div
          role={feedback.type === "error" ? "alert" : "status"}
          className={cn(
            "rounded-lg border px-3.5 py-2.5 font-mono text-xs",
            feedback.type === "error"
              ? "border-destructive/40 bg-destructive/10 text-destructive"
              : "border-lavender/40 bg-lavender-soft text-foreground"
          )}
        >
          {feedback.message}
        </div>
      )}

      {composerOpen && (
        <form
          onSubmit={handleAddMemory}
          className="space-y-3 rounded-xl border border-border bg-surface p-4 sm:p-5"
        >
          <p className="font-mono text-[11px] text-muted-foreground">
            Catatan baru · Tersimpan di Neon PostgreSQL
          </p>
          <Input
            value={newTitle}
            onChange={(e) => setNewTitle(e.target.value)}
            placeholder="Judul singkat"
            aria-label="Judul catatan"
            className="min-h-11 bg-background"
          />
          <textarea
            value={newContent}
            onChange={(e) => setNewContent(e.target.value)}
            placeholder="Tulis catatan, keputusan, atau ide..."
            aria-label="Isi catatan"
            rows={3}
            className="w-full rounded-lg border border-input bg-background px-3 py-2.5 text-sm text-foreground placeholder:text-muted-foreground focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50 focus-visible:outline-none"
          />
          <div className="grid gap-3 sm:grid-cols-2">
            <Input
              value={newTags}
              onChange={(e) => setNewTags(e.target.value)}
              placeholder="Tag (pisahkan koma, cth. rls, arsitektur)"
              aria-label="Tag"
              className="min-h-11 bg-background"
            />
            <select
              value={newProjectId}
              onChange={(e) => setNewProjectId(e.target.value)}
              aria-label="Tautkan ke proyek"
              className="min-h-11 rounded-lg border border-input bg-background px-3 text-sm text-foreground focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50 focus-visible:outline-none"
            >
              <option value="">Tanpa proyek tertaut</option>
              {projects.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.name}
                </option>
              ))}
            </select>
          </div>
          <label className="flex min-h-11 cursor-pointer items-center gap-2.5 text-xs text-muted-foreground">
            <input
              type="checkbox"
              checked={newSensitive}
              onChange={(e) => setNewSensitive(e.target.checked)}
              className="size-4 accent-lavender"
            />
            <span>
              Tandai sebagai sensitif (dikecualikan dari pemrosesan Gemini AI)
            </span>
          </label>
          <div className="flex justify-end gap-2">
            <Button
              type="button"
              variant="ghost"
              onClick={() => setComposerOpen(false)}
              className="min-h-11"
            >
              Batalkan
            </Button>
            <Button
              type="submit"
              disabled={pending || !newTitle.trim() || !newContent.trim()}
              className="min-h-11 px-4"
            >
              {pending ? "Menyimpan..." : "Simpan catatan"}
            </Button>
          </div>
        </form>
      )}

      {/* Search & Tag Filters */}
      <div className="space-y-3">
        <div className="relative">
          <Search
            aria-hidden="true"
            className="pointer-events-none absolute top-1/2 left-3.5 size-4 -translate-y-1/2 text-muted-foreground"
          />
          <Input
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Cari catatan, ide, atau tag..."
            aria-label="Cari ingatan"
            className="min-h-11 bg-surface pl-10"
          />
        </div>

        {allTags.length > 0 && (
          <div className="flex flex-wrap gap-1.5">
            <button
              type="button"
              onClick={() => setSelectedTag(null)}
              className={cn(
                "min-h-10 rounded-lg border px-3 font-mono text-xs transition-colors",
                selectedTag === null
                  ? "border-lavender/50 bg-lavender-soft text-foreground"
                  : "border-border bg-surface-subtle text-muted-foreground hover:text-foreground"
              )}
            >
              All tags
            </button>
            {allTags.map((tag) => (
              <button
                key={tag}
                type="button"
                onClick={() =>
                  setSelectedTag((current) => (current === tag ? null : tag))
                }
                className={cn(
                  "min-h-10 rounded-lg border px-3 font-mono text-xs transition-colors",
                  selectedTag === tag
                    ? "border-lavender/50 bg-lavender-soft text-foreground"
                    : "border-border bg-surface-subtle text-muted-foreground hover:text-foreground"
                )}
              >
                #{tag}
              </button>
            ))}
          </div>
        )}
      </div>

      {/* Memory entries */}
      <section aria-label="Daftar ingatan">
        <SectionHeader
          title={selectedTag ? `Tag #${selectedTag}` : "Konteks Tersimpan"}
          count={filtered.length}
        />

        {filtered.length === 0 ? (
          <EmptyState
            icon={Bookmark}
            title={memories.length === 0 ? "Belum ada ingatan" : "Tidak ada ingatan yang cocok"}
            description={
              memories.length === 0
                ? "Buat catatan pertamamu atau gunakan Catat Cepat untuk mulai membangun ingatan personal."
                : "Coba kata kunci lain atau hapus filter tag yang aktif."
            }
            action={
              memories.length === 0 ? (
                <Button
                  type="button"
                  onClick={() => setComposerOpen(true)}
                  className="min-h-11 gap-2"
                >
                  <Plus className="size-4" />
                  Buat catatan pertama
                </Button>
              ) : (
                <Button
                  type="button"
                  variant="outline"
                  onClick={() => {
                    setQuery("");
                    setSelectedTag(null);
                  }}
                  className="min-h-11"
                >
                  Atur ulang filter
                </Button>
              )
            }
          />
        ) : (
          <div className="divide-y divide-border border-y border-border">
            {filtered.map((item) => (
              <article key={item.id} className="space-y-2 py-4">
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0 space-y-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <h3 className="text-sm font-medium text-foreground">
                        {item.title}
                      </h3>
                      {item.isSensitive && (
                        <span className="inline-flex items-center gap-1 rounded-md border border-lavender/40 bg-lavender-soft px-2 py-0.5 font-mono text-[10px] text-foreground">
                          <Lock className="size-3 text-lavender" />
                          Sensitif · Dikecualikan dari AI
                        </span>
                      )}
                    </div>
                    <span className="block font-mono text-xs text-muted-foreground">
                      {item.createdAt}
                    </span>
                  </div>
                  <div className="flex shrink-0 items-center gap-1">
                    <Button
                      type="button"
                      variant="ghost"
                      size="icon"
                      disabled={busyId === item.id}
                      onClick={() => handleToggleSensitive(item.id)}
                      aria-label={
                        item.isSensitive
                          ? `Izinkan akses AI untuk ${item.title}`
                          : `Kecualikan ${item.title} dari AI`
                      }
                      className="min-h-11 min-w-11 text-muted-foreground hover:text-foreground"
                    >
                      {item.isSensitive ? (
                        <Lock className="size-4 text-lavender" />
                      ) : (
                        <Unlock className="size-4" />
                      )}
                    </Button>
                    <Button
                      type="button"
                      variant="ghost"
                      size="icon"
                      disabled={busyId === item.id}
                      onClick={() => handleDelete(item.id)}
                      aria-label={`Hapus ingatan ${item.title}`}
                      className="min-h-11 min-w-11 text-muted-foreground hover:text-destructive"
                    >
                      <Trash2 className="size-4" />
                    </Button>
                  </div>
                </div>
                <p className="text-sm leading-relaxed text-muted-foreground">
                  {item.content}
                </p>
                <div className="flex flex-wrap items-center gap-2 pt-1">
                  <span className="font-mono text-[11px] text-muted-foreground">
                    {item.source}
                  </span>
                  {item.projectName && (
                    <>
                      <span aria-hidden="true" className="text-muted-foreground">
                        ·
                      </span>
                      <span className="font-mono text-[11px] text-muted-foreground">
                        {item.projectName}
                      </span>
                    </>
                  )}
                  <div className="flex flex-wrap gap-1.5 sm:ml-auto">
                    {item.tags.map((tag) => (
                      <span
                        key={tag}
                        className="rounded-md bg-surface-subtle px-2 py-0.5 font-mono text-[11px] text-muted-foreground"
                      >
                        #{tag}
                      </span>
                    ))}
                  </div>
                </div>
              </article>
            ))}
          </div>
        )}
      </section>
    </PageContainer>
  );
}
