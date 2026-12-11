"use client";

import * as React from "react";
import { useRouter, useSearchParams } from "next/navigation";
import {
  ArrowLeft,
  Bookmark,
  CheckCircle2,
  ChevronRight,
  GitBranch,
  History,
  Lock,
  Pencil,
  Plus,
  Search,
  Sparkles,
  Trash2,
  Unlock,
  X,
} from "lucide-react";
import { PageContainer } from "@/components/layout/page-container";
import { PageHeader } from "@/components/shared/page-header";
import { SectionHeader } from "@/components/shared/section-header";
import { EmptyState } from "@/components/shared/empty-state";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { KnowledgeGraphPanel } from "@/components/memory/knowledge-graph-panel";
import {
  DocumentLibraryPanel,
  type DocumentLibraryItem,
} from "@/components/memory/document-library-panel";
import { FileText } from "lucide-react";
import {
  MEMORY_TYPES,
  MEMORY_TYPE_LABELS,
  VERIFICATION_STATUS_LABELS,
  type KnowledgeVerificationStatus,
  type MemoryType,
} from "@/core/knowledge/types";
import type {
  KnowledgeGraphEdgeView,
  KnowledgeGraphNodeView,
  KnowledgeSuggestionView,
} from "@/core/knowledge/retrieval";
import {
  createMemoryAction,
  deleteMemoryAction,
  toggleMemorySensitivityAction,
} from "@/lib/workspace/actions";
import {
  correctMemoryAction,
  suggestKnowledgeWithGeminiAction,
  updateMemoryVerificationAction,
} from "@/lib/workspace/knowledge-actions";
import { cn } from "cn";

export interface MemoryViewItem {
  id: string;
  title: string;
  content: string;
  tags: string[];
  source: string;
  isSensitive: boolean;
  memoryType: string;
  provenance: string;
  verificationStatus: string;
  accessScope: string;
  aiProcessingAllowed: boolean;
  supersededBy: string | null;
  createdAt: string;
  updatedAt: string;
  projectName: string | null;
}

export interface ProjectOption {
  id: string;
  name: string;
}

interface MemoryViewProps {
  memories: MemoryViewItem[];
  projects: ProjectOption[];
  graphNodes: KnowledgeGraphNodeView[];
  graphEdges: KnowledgeGraphEdgeView[];
  suggestions: KnowledgeSuggestionView[];
  documents: DocumentLibraryItem[];
}

export function MemoryView({
  memories,
  projects,
  graphNodes,
  graphEdges,
  suggestions,
  documents,
}: MemoryViewProps) {
  const router = useRouter();
  const searchParams = useSearchParams();
  const viewParam = searchParams.get("view");
  const [tabOverride, setTabOverride] = React.useState<
    "memories" | "graph" | "documents" | null
  >(null);
  const [typeOverride, setTypeOverride] = React.useState<string | null>(null);
  const activeTab: "memories" | "graph" | "documents" =
    tabOverride ??
    (viewParam === "documents"
      ? "documents"
      : viewParam === "graph"
        ? "graph"
        : "memories");
  const setActiveTab = React.useCallback(
    (next: "memories" | "graph" | "documents") => setTabOverride(next),
    []
  );
  const [query, setQuery] = React.useState("");
  const [selectedTag, setSelectedTag] = React.useState<string | null>(null);
  const selectedType =
    typeOverride ??
    (viewParam &&
    viewParam !== "documents" &&
    viewParam !== "graph" &&
    viewParam !== "all"
      ? viewParam
      : "all");
  const setSelectedType = React.useCallback(
    (next: string) => setTypeOverride(next),
    []
  );
  const [showOutdated, setShowOutdated] = React.useState(false);
  const [composerOpen, setComposerOpen] = React.useState(false);

  const [newTitle, setNewTitle] = React.useState("");
  const [newContent, setNewContent] = React.useState("");
  const [newTags, setNewTags] = React.useState("");
  const [newProjectId, setNewProjectId] = React.useState("");
  const [newMemoryType, setNewMemoryType] = React.useState<MemoryType>("semantic");
  const [newSensitive, setNewSensitive] = React.useState(false);
  const [newAiAllowed, setNewAiAllowed] = React.useState(true);

  const [editingId, setEditingId] = React.useState<string | null>(null);
  const [editTitle, setEditTitle] = React.useState("");
  const [editContent, setEditContent] = React.useState("");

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
      if (!showOutdated && (item.supersededBy || item.verificationStatus === "outdated")) {
        return false;
      }
      const matchesType =
        selectedType === "all" || item.memoryType === selectedType;
      const matchesTag = !selectedTag || item.tags.includes(selectedTag);
      const matchesQuery =
        !normalized ||
        item.title.toLowerCase().includes(normalized) ||
        item.content.toLowerCase().includes(normalized) ||
        item.provenance.toLowerCase().includes(normalized) ||
        item.tags.some((tag) => tag.toLowerCase().includes(normalized));
      return matchesType && matchesTag && matchesQuery;
    });
  }, [memories, query, selectedTag, selectedType, showOutdated]);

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
      memoryType: newMemoryType,
      isSensitive: newSensitive,
      aiProcessingAllowed: newSensitive ? false : newAiAllowed,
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
    setNewMemoryType("semantic");
    setNewSensitive(false);
    setNewAiAllowed(true);
    setComposerOpen(false);
    setFeedback({ type: "ok", message: "Ingatan berhasil disimpan." });
  };

  const handleToggleSensitive = async (memoryId: string) => {
    setBusyId(memoryId);
    setFeedback(null);
    const result = await toggleMemorySensitivityAction({ memoryId });
    setBusyId(null);
    if (!result.ok) {
      setFeedback({ type: "error", message: result.error });
      return;
    }
    setFeedback({
      type: "ok",
      message: result.data.isSensitive
        ? "Ditandai sensitif dan dikecualikan dari AI eksternal."
        : "Diizinkan kembali untuk konteks AI non-sensitif.",
    });
  };

  const handleDelete = async (memoryId: string) => {
    setBusyId(memoryId);
    setFeedback(null);
    const result = await deleteMemoryAction({ memoryId });
    setBusyId(null);
    if (!result.ok) {
      setFeedback({ type: "error", message: result.error });
      return;
    }
    setFeedback({
      type: "ok",
      message: "Ingatan beserta sumber dan embedding terkait berhasil dihapus aman.",
    });
  };

  const handleStartCorrection = (item: MemoryViewItem) => {
    setEditingId(item.id);
    setEditTitle(item.title);
    setEditContent(item.content);
  };

  const handleSubmitCorrection = async (memoryId: string) => {
    if (!editTitle.trim() || !editContent.trim()) return;
    setBusyId(memoryId);
    setFeedback(null);
    const res = await correctMemoryAction({
      memoryId,
      title: editTitle,
      content: editContent,
    });
    setBusyId(null);
    if (!res.ok) {
      setFeedback({ type: "error", message: res.error });
      return;
    }
    setEditingId(null);
    setFeedback({
      type: "ok",
      message: "Koreksi disimpan sebagai versi terbaru; riwayat lama tetap terjaga.",
    });
  };

  const handleConfirmMemory = async (memoryId: string) => {
    setBusyId(memoryId);
    const res = await updateMemoryVerificationAction({
      memoryId,
      status: "confirmed",
    });
    setBusyId(null);
    setFeedback(
      res.ok
        ? { type: "ok", message: "Ingatan ditandai sebagai Dikonfirmasi Pemilik." }
        : { type: "error", message: res.error }
    );
  };

  const handleSuggestWithGemini = async (memoryId: string) => {
    setBusyId(memoryId);
    setFeedback(null);
    const res = await suggestKnowledgeWithGeminiAction({ memoryId });
    setBusyId(null);
    setFeedback(
      res.ok
        ? { type: "ok", message: res.data.message }
        : { type: "error", message: res.error }
    );
  };

  return (
    <PageContainer className="space-y-8">
      <PageHeader
        title="Ingatan"
        description="Preferensi, catatan, pengetahuan proyek, pustaka dokumen, dan keputusan yang tersimpan untukmu."
        actions={
          <Button
            type="button"
            onClick={() => {
              setActiveTab("memories");
              setComposerOpen((prev) => !prev);
            }}
            className="min-h-11 gap-2"
          >
            {composerOpen ? <X className="size-4" /> : <Plus className="size-4" />}
            {composerOpen ? "Tutup" : "Catatan Baru"}
          </Button>
        }
      />

      {!viewParam && !query.trim() && !composerOpen ? (
        <div className="space-y-6">
          <div className="relative">
            <Search className="pointer-events-none absolute top-1/2 left-3.5 size-4 -translate-y-1/2 text-muted-foreground" />
            <Input
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Cari ingatan, preferensi, atau keputusan..."
              aria-label="Cari ingatan"
              className="min-h-11 bg-surface pl-10"
            />
          </div>

          <section className="space-y-2">
            <h2 className="px-1 text-xs font-medium uppercase tracking-wider text-muted-foreground">
              Kategori Ingatan
            </h2>
            <div className="divide-y divide-border overflow-hidden rounded-xl border border-border bg-surface">
              {[
                {
                  id: "semantic",
                  label: "Pengetahuan",
                  count: memories.filter((m) => m.memoryType === "semantic").length,
                  icon: Sparkles,
                },
                {
                  id: "preference",
                  label: "Preferensi",
                  count: memories.filter((m) => m.memoryType === "preference").length,
                  icon: Bookmark,
                },
                {
                  id: "documents",
                  label: "Dokumen",
                  count: documents.length,
                  icon: FileText,
                },
                {
                  id: "episodic",
                  label: "Catatan",
                  count: memories.filter((m) => m.memoryType === "episodic").length,
                  icon: History,
                },
                {
                  id: "decision",
                  label: "Keputusan",
                  count: memories.filter((m) => m.memoryType === "decision").length,
                  icon: CheckCircle2,
                },
                {
                  id: "all",
                  label: "Semua Ingatan",
                  count: memories.length,
                  icon: Bookmark,
                },
              ].map((cat) => {
                const Icon = cat.icon;
                return (
                  <button
                    key={cat.id}
                    type="button"
                    onClick={() => router.push(`/memory?view=${cat.id}`)}
                    className="flex min-h-12 w-full items-center justify-between gap-3 px-4 py-3 text-left transition-colors hover:bg-accent/60"
                  >
                    <span className="flex min-w-0 items-center gap-3">
                      <Icon className="size-4 shrink-0 text-muted-foreground" />
                      <span className="truncate text-sm font-medium text-foreground">
                        {cat.label}
                      </span>
                    </span>
                    <span className="flex shrink-0 items-center gap-2">
                      <span className="font-mono text-xs text-muted-foreground">
                        {cat.count}
                      </span>
                      <ChevronRight className="size-4 text-muted-foreground" />
                    </span>
                  </button>
                );
              })}
            </div>
          </section>

          <section className="space-y-2">
            <h2 className="px-1 text-xs font-medium uppercase tracking-wider text-muted-foreground">
              Tampilan Lanjutan
            </h2>
            <div className="overflow-hidden rounded-xl border border-border bg-surface">
              <button
                type="button"
                onClick={() => router.push("/memory?view=graph")}
                className="flex min-h-12 w-full items-center justify-between gap-3 px-4 py-3 text-left transition-colors hover:bg-accent/60"
              >
                <span className="flex min-w-0 items-center gap-3">
                  <GitBranch className="size-4 shrink-0 text-muted-foreground" />
                  <span className="truncate text-sm font-medium text-foreground">
                    Peta Pengetahuan
                  </span>
                </span>
                <span className="flex shrink-0 items-center gap-2">
                  <span className="font-mono text-xs text-muted-foreground">
                    {graphNodes.length} simpul
                  </span>
                  <ChevronRight className="size-4 text-muted-foreground" />
                </span>
              </button>
            </div>
          </section>
        </div>
      ) : (
        <>
          {viewParam && (
            <div className="flex items-center justify-between gap-2 border-b border-border pb-3">
              <Button
                type="button"
                variant="ghost"
                size="sm"
                onClick={() => router.push("/memory")}
                className="min-h-11 gap-2 px-2 text-sm font-medium"
              >
                <ArrowLeft className="size-4" />
                <span>Kembali ke Ingatan</span>
              </Button>
            </div>
          )}

      {/* Tab Switcher */}
      <div className="flex flex-wrap gap-2 border-b border-border pb-3">
        <button
          type="button"
          onClick={() => setActiveTab("memories")}
          className={cn(
            "inline-flex min-h-11 items-center gap-2 rounded-md border px-3.5 text-sm font-medium transition-colors",
            activeTab === "memories"
              ? "border-foreground bg-foreground text-background"
              : "border-border bg-transparent text-muted-foreground hover:text-foreground"
          )}
        >
          <Bookmark className="size-4" />
          Daftar Ingatan ({memories.length})
        </button>
        <button
          type="button"
          onClick={() => setActiveTab("graph")}
          className={cn(
            "inline-flex min-h-11 items-center gap-2 rounded-md border px-3.5 text-sm font-medium transition-colors",
            activeTab === "graph"
              ? "border-foreground bg-foreground text-background"
              : "border-border bg-transparent text-muted-foreground hover:text-foreground"
          )}
        >
          <GitBranch className="size-4" />
          Peta Pengetahuan ({graphNodes.length})
          {suggestions.length > 0 && (
            <span className="rounded-full bg-primary px-1.5 py-0.5 text-[10px] text-primary-foreground">
              {suggestions.length}
            </span>
          )}
        </button>
        <button
          type="button"
          onClick={() => setActiveTab("documents")}
          className={cn(
            "inline-flex min-h-11 items-center gap-2 rounded-md border px-3.5 text-sm font-medium transition-colors",
            activeTab === "documents"
              ? "border-foreground bg-foreground text-background"
              : "border-border bg-transparent text-muted-foreground hover:text-foreground"
          )}
        >
          <FileText className="size-4" />
          Pustaka Dokumen ({documents.length})
        </button>
      </div>

      {feedback && (
        <div
          role="status"
          className={cn(
            "rounded-lg border px-4 py-2.5 text-sm",
            feedback.type === "ok"
              ? "border-border bg-card text-foreground"
              : "border-destructive/40 bg-destructive/10 text-destructive"
          )}
        >
          {feedback.message}
        </div>
      )}

      {activeTab === "documents" ? (
        <DocumentLibraryPanel documents={documents} />
      ) : activeTab === "graph" ? (
        <KnowledgeGraphPanel
          nodes={graphNodes}
          edges={graphEdges}
          suggestions={suggestions}
        />
      ) : (
        <>
          {composerOpen && (
            <form
              onSubmit={handleAddMemory}
              className="space-y-4 rounded-xl border border-border bg-card p-4 sm:p-5"
            >
              <div className="space-y-2">
                <label
                  htmlFor="memory-title"
                  className="text-xs font-medium text-foreground"
                >
                  Judul
                </label>
                <Input
                  id="memory-title"
                  value={newTitle}
                  onChange={(e) => setNewTitle(e.target.value)}
                  placeholder="cth. Preferensi gaya visual untuk campaign"
                  className="min-h-11"
                  required
                />
              </div>
              <div className="space-y-2">
                <label
                  htmlFor="memory-content"
                  className="text-xs font-medium text-foreground"
                >
                  Isi
                </label>
                <textarea
                  id="memory-content"
                  value={newContent}
                  onChange={(e) => setNewContent(e.target.value)}
                  placeholder="Tulis keputusan, fakta, preferensi, atau referensi..."
                  rows={3}
                  required
                  className="w-full rounded-md border border-border bg-transparent px-3 py-2 text-sm text-foreground placeholder:text-muted-foreground focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring"
                />
              </div>
              <div className="grid gap-3 sm:grid-cols-3">
                <div className="space-y-1.5">
                  <label
                    htmlFor="memory-type"
                    className="text-xs font-medium text-foreground"
                  >
                    Kategori Ingatan
                  </label>
                  <select
                    id="memory-type"
                    value={newMemoryType}
                    onChange={(e) => setNewMemoryType(e.target.value as MemoryType)}
                    className="min-h-11 w-full rounded-md border border-border bg-transparent px-3 text-sm text-foreground"
                  >
                    {MEMORY_TYPES.map((mt) => (
                      <option key={mt} value={mt} className="bg-background">
                        {MEMORY_TYPE_LABELS[mt]}
                      </option>
                    ))}
                  </select>
                </div>
                <div className="space-y-1.5">
                  <label
                    htmlFor="memory-tags"
                    className="text-xs font-medium text-foreground"
                  >
                    Tag (dipisah koma)
                  </label>
                  <Input
                    id="memory-tags"
                    value={newTags}
                    onChange={(e) => setNewTags(e.target.value)}
                    placeholder="desain, brand, arsitektur"
                    className="min-h-11"
                  />
                </div>
                <div className="space-y-1.5">
                  <label
                    htmlFor="memory-project"
                    className="text-xs font-medium text-foreground"
                  >
                    Proyek Terkait
                  </label>
                  <select
                    id="memory-project"
                    value={newProjectId}
                    onChange={(e) => setNewProjectId(e.target.value)}
                    className="min-h-11 w-full rounded-md border border-border bg-transparent px-3 text-sm text-foreground"
                  >
                    <option value="" className="bg-background">
                      Tanpa proyek
                    </option>
                    {projects.map((p) => (
                      <option key={p.id} value={p.id} className="bg-background">
                        {p.name}
                      </option>
                    ))}
                  </select>
                </div>
              </div>
              <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
                <div className="flex flex-wrap gap-4">
                  <label className="flex min-h-11 cursor-pointer items-center gap-2 text-xs text-muted-foreground">
                    <input
                      type="checkbox"
                      checked={newSensitive}
                      onChange={(e) => {
                        setNewSensitive(e.target.checked);
                        if (e.target.checked) setNewAiAllowed(false);
                      }}
                      className="size-4 accent-lavender"
                    />
                    Tandai sensitif (kecualikan dari AI)
                  </label>
                  {!newSensitive && (
                    <label className="flex min-h-11 cursor-pointer items-center gap-2 text-xs text-muted-foreground">
                      <input
                        type="checkbox"
                        checked={newAiAllowed}
                        onChange={(e) => setNewAiAllowed(e.target.checked)}
                        className="size-4 accent-lavender"
                      />
                      Izinkan digunakan sebagai konteks agen AI
                    </label>
                  )}
                </div>
                <Button type="submit" disabled={pending} className="min-h-11">
                  {pending ? "Menyimpan..." : "Simpan Ingatan"}
                </Button>
              </div>
            </form>
          )}

          {/* Search and filters */}
          <div className="space-y-3">
            <div className="relative">
              <Search
                aria-hidden="true"
                className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground"
              />
              <Input
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Cari pengetahuan, preferensi, sumber, atau tag..."
                aria-label="Cari ingatan"
                className="min-h-11 pl-9"
              />
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <select
                aria-label="Filter kategori ingatan"
                value={selectedType}
                onChange={(e) => setSelectedType(e.target.value)}
                className="min-h-9 rounded-md border border-border bg-background px-2.5 text-xs"
              >
                <option value="all">Semua Kategori</option>
                {MEMORY_TYPES.map((mt) => (
                  <option key={mt} value={mt}>
                    {MEMORY_TYPE_LABELS[mt]}
                  </option>
                ))}
              </select>
              <label className="flex min-h-9 cursor-pointer items-center gap-1.5 text-xs text-muted-foreground">
                <input
                  type="checkbox"
                  checked={showOutdated}
                  onChange={(e) => setShowOutdated(e.target.checked)}
                  className="size-3.5"
                />
                <History className="size-3.5" />
                Tampilkan riwayat lama (digantikan)
              </label>
            </div>

            {allTags.length > 0 && (
              <div className="flex flex-wrap gap-2">
                <button
                  type="button"
                  onClick={() => setSelectedTag(null)}
                  className={cn(
                    "min-h-9 rounded-md border px-2.5 font-mono text-xs transition-colors",
                    selectedTag === null
                      ? "border-foreground bg-foreground text-background"
                      : "border-border bg-transparent text-muted-foreground hover:text-foreground"
                  )}
                >
                  Semua tag
                </button>
                {allTags.map((tag) => (
                  <button
                    key={tag}
                    type="button"
                    onClick={() =>
                      setSelectedTag((prev) => (prev === tag ? null : tag))
                    }
                    className={cn(
                      "min-h-9 rounded-md border px-2.5 font-mono text-xs transition-colors",
                      selectedTag === tag
                        ? "border-foreground bg-foreground text-background"
                        : "border-border bg-transparent text-muted-foreground hover:text-foreground"
                    )}
                  >
                    #{tag}
                  </button>
                ))}
              </div>
            )}
          </div>

          <section className="space-y-3">
            <SectionHeader title="Ingatan Tersimpan" count={filtered.length} />
            {filtered.length === 0 ? (
              <EmptyState
                icon={Bookmark}
                title={
                  memories.length === 0
                    ? "Belum ada ingatan tersimpan"
                    : "Tidak ada ingatan yang cocok"
                }
                description={
                  memories.length === 0
                    ? "Buat catatan pertamamu atau gunakan Catat Cepat untuk mulai membangun ingatan personal."
                    : "Coba kata kunci lain atau ubah filter yang aktif."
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
                        setSelectedType("all");
                        setShowOutdated(false);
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
                          <span className="rounded bg-surface-subtle px-2 py-0.5 font-mono text-[10px] text-muted-foreground">
                            {MEMORY_TYPE_LABELS[item.memoryType as MemoryType] ??
                              item.memoryType}
                          </span>
                          <span className="rounded border border-border/70 px-2 py-0.5 font-mono text-[10px] text-muted-foreground">
                            {VERIFICATION_STATUS_LABELS[
                              item.verificationStatus as KnowledgeVerificationStatus
                            ] ?? item.verificationStatus}
                          </span>
                          {item.isSensitive && (
                            <span className="inline-flex items-center gap-1 rounded-md border border-lavender/40 bg-lavender-soft px-2 py-0.5 font-mono text-[10px] text-foreground">
                              <Lock className="size-3 text-lavender" />
                              Sensitif · Dikecualikan dari AI
                            </span>
                          )}
                        </div>
                        <span className="block font-mono text-xs text-muted-foreground">
                          {item.updatedAt} · {item.provenance}
                        </span>
                      </div>
                      <div className="flex shrink-0 flex-wrap items-center gap-1">
                        {item.verificationStatus !== "confirmed" &&
                          item.verificationStatus !== "outdated" && (
                            <Button
                              type="button"
                              variant="ghost"
                              size="icon"
                              disabled={busyId === item.id}
                              onClick={() => handleConfirmMemory(item.id)}
                              aria-label={`Konfirmasi ${item.title}`}
                              className="min-h-11 min-w-11 text-muted-foreground hover:text-foreground"
                            >
                              <CheckCircle2 className="size-4" />
                            </Button>
                          )}
                        {!item.isSensitive &&
                          item.aiProcessingAllowed &&
                          item.verificationStatus !== "outdated" && (
                            <Button
                              type="button"
                              variant="ghost"
                              size="icon"
                              disabled={busyId === item.id}
                              onClick={() => handleSuggestWithGemini(item.id)}
                              aria-label={`Ekstrak saran hubungan AI untuk ${item.title}`}
                              className="min-h-11 min-w-11 text-muted-foreground hover:text-primary"
                            >
                              <Sparkles className="size-4" />
                            </Button>
                          )}
                        {item.verificationStatus !== "outdated" && (
                          <Button
                            type="button"
                            variant="ghost"
                            size="icon"
                            disabled={busyId === item.id}
                            onClick={() => handleStartCorrection(item)}
                            aria-label={`Koreksi temporal ${item.title}`}
                            className="min-h-11 min-w-11 text-muted-foreground hover:text-foreground"
                          >
                            <Pencil className="size-4" />
                          </Button>
                        )}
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
                          aria-label={`Hapus aman ingatan ${item.title}`}
                          className="min-h-11 min-w-11 text-muted-foreground hover:text-destructive"
                        >
                          <Trash2 className="size-4" />
                        </Button>
                      </div>
                    </div>

                    {editingId === item.id ? (
                      <div className="space-y-2 rounded-lg border border-border bg-card/50 p-3">
                        <Input
                          value={editTitle}
                          onChange={(e) => setEditTitle(e.target.value)}
                          className="min-h-10 text-sm"
                        />
                        <textarea
                          value={editContent}
                          onChange={(e) => setEditContent(e.target.value)}
                          rows={3}
                          className="w-full rounded-md border border-border bg-transparent px-3 py-2 text-sm"
                        />
                        <div className="flex gap-2">
                          <Button
                            type="button"
                            size="sm"
                            disabled={busyId === item.id}
                            onClick={() => handleSubmitCorrection(item.id)}
                          >
                            Simpan Versi Baru
                          </Button>
                          <Button
                            type="button"
                            size="sm"
                            variant="outline"
                            onClick={() => setEditingId(null)}
                          >
                            Batal
                          </Button>
                        </div>
                      </div>
                    ) : (
                      <p className="text-sm leading-relaxed text-muted-foreground">
                        {item.content}
                      </p>
                    )}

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
        </>
      )}
        </>
      )}
    </PageContainer>
  );
}
