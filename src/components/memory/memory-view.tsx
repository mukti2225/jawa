"use client";

import * as React from "react";
import { useRouter, useSearchParams } from "next/navigation";
import {
  Archive,
  ArrowLeft,
  ArrowUpRight,
  Bookmark,
  Brain,
  CheckCircle2,
  FolderKanban,
  GitBranch,
  History,
  Lock,
  Pencil,
  Plus,
  Search,
  SlidersHorizontal,
  Sparkles,
  Trash2,
  Unlock,
  User,
  X,
} from "lucide-react";
import { PageContainer } from "@/components/layout/page-container";
import { PageHint } from "@/components/guide/page-hint";
import { SectionHeader } from "@/components/shared/section-header";
import { EmptyState } from "@/components/shared/empty-state";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
} from "@/components/ui/sheet";
import { KnowledgeGraphPanel } from "@/components/memory/knowledge-graph-panel";
import {
  DocumentLibraryPanel,
  type DocumentLibraryItem,
} from "@/components/memory/document-library-panel";
import { OwnerWorkContextCard } from "@/components/memory/owner-work-context-card";
import type { OwnerWorkProfile } from "@/core/ai/owner-context-pure";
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
import { detectMemoryConsolidationCandidates } from "@/core/ai/memory-intelligence";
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
  projectId: string | null;
  validUntilIso?: string | null;
  projectName: string | null;
}

export interface ProjectOption {
  id: string;
  name: string;
}

interface MemoryViewProps {
  workProfile: OwnerWorkProfile;
  memories: MemoryViewItem[];
  projects: ProjectOption[];
  graphNodes: KnowledgeGraphNodeView[];
  graphEdges: KnowledgeGraphEdgeView[];
  suggestions: KnowledgeSuggestionView[];
  documents: DocumentLibraryItem[];
}

export function MemoryView({
  workProfile,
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
  const [selectedProjectId, setSelectedProjectId] = React.useState<string>("all");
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
  const [detailMemory, setDetailMemory] = React.useState<MemoryViewItem | null>(null);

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

  const consolidationCandidates = React.useMemo(
    () =>
      detectMemoryConsolidationCandidates(
        memories.map((m) => ({
          id: m.id,
          title: m.title,
          content: m.content,
          projectId: m.projectId,
          verificationStatus: m.verificationStatus,
          validUntil: m.validUntilIso ? new Date(m.validUntilIso) : null,
        }))
      ),
    [memories]
  );

  const filtered = React.useMemo(() => {
    const normalized = query.trim().toLowerCase();
    return memories.filter((item) => {
      if (
        !showOutdated &&
        (item.supersededBy ||
          item.verificationStatus === "outdated" ||
          item.verificationStatus === "archived")
      ) {
        return false;
      }
      const matchesType =
        selectedType === "all" ||
        (selectedType === "tentang_saya"
          ? ["semantic", "episodic", "routine", "personal_profile", "work_context", "general_knowledge"].includes(item.memoryType)
          : selectedType === "proyek"
            ? Boolean(item.projectId) || item.memoryType === "project_knowledge"
            : selectedType === "preference"
              ? item.memoryType === "preference" || item.memoryType === "preferences"
              : selectedType === "decision"
                ? item.memoryType === "decision" || item.memoryType === "decisions"
                : item.memoryType === selectedType);
      const matchesProject =
        selectedProjectId === "all" ||
        (selectedProjectId === "global"
          ? !item.projectId
          : item.projectId === selectedProjectId);
      const matchesTag = !selectedTag || item.tags.includes(selectedTag);
      const matchesQuery =
        !normalized ||
        item.title.toLowerCase().includes(normalized) ||
        item.content.toLowerCase().includes(normalized) ||
        item.provenance.toLowerCase().includes(normalized) ||
        item.tags.some((tag) => tag.toLowerCase().includes(normalized));
      return matchesType && matchesProject && matchesTag && matchesQuery;
    });
  }, [memories, query, selectedProjectId, selectedTag, selectedType, showOutdated]);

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

  const handleVerifyStatus = async (
    memoryId: string,
    status: KnowledgeVerificationStatus
  ) => {
    setBusyId(memoryId);
    const res = await updateMemoryVerificationAction({ memoryId, status });
    setBusyId(null);
    setFeedback(
      res.ok
        ? {
            type: "ok",
            message:
              status === "archived"
                ? "Ingatan diarsipkan."
                : "Status ingatan diperbarui.",
          }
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

  const activeMemories = React.useMemo(
    () =>
      memories.filter(
        (m) =>
          !m.supersededBy &&
          m.verificationStatus !== "outdated" &&
          m.verificationStatus !== "archived"
      ),
    [memories]
  );

  const tentangSayaCount = activeMemories.filter((m) =>
    ["semantic", "episodic", "routine", "personal_profile", "work_context", "general_knowledge"].includes(m.memoryType)
  ).length;
  const preferensiCount = activeMemories.filter(
    (m) => m.memoryType === "preference" || m.memoryType === "preferences"
  ).length;
  const proyekCount = activeMemories.filter(
    (m) => Boolean(m.projectId) || m.memoryType === "project_knowledge"
  ).length;
  const keputusanCount = activeMemories.filter(
    (m) => m.memoryType === "decision" || m.memoryType === "decisions"
  ).length;

  return (
    <PageContainer className="space-y-4">
      <header className="flex items-center justify-between gap-3">
        <h1 className="text-xl font-semibold tracking-tight text-foreground">
          Ingatan
        </h1>
        <Button
          type="button"
          size="icon"
          onClick={() => {
            setActiveTab("memories");
            setComposerOpen((prev) => !prev);
          }}
          aria-label={composerOpen ? "Tutup form ingatan" : "Tambah ingatan"}
          className="size-10 rounded-full bg-primary text-primary-foreground hover:bg-primary/90"
        >
          {composerOpen ? <X className="size-4" /> : <Plus className="size-4" />}
        </Button>
      </header>
      <PageHint feature="memory" />

      {!viewParam && !query.trim() && !composerOpen ? (
        <div className="space-y-4">
          <OwnerWorkContextCard initialProfile={workProfile} />

          {/* Memory Summary Card */}
          <section
            aria-label="Ringkasan ingatan"
            className="rounded-[18px] border border-border/70 bg-[#F0E9E1] p-4 dark:bg-surface-subtle"
          >
            <div className="flex items-start justify-between gap-3">
              <div className="space-y-1">
                <div className="flex items-center gap-2 text-[#43291C] dark:text-primary">
                  <Brain className="size-4 shrink-0" />
                  <span className="text-sm font-semibold">
                    JAWIR semakin mengenalmu
                  </span>
                </div>
                <div className="pt-1 flex items-baseline gap-2">
                  <span className="text-3xl font-bold tracking-tight tabular-nums text-[#43291C] dark:text-foreground">
                    {activeMemories.length}
                  </span>
                  <span className="text-xs text-[#594236] dark:text-muted-foreground">
                    Ingatan tersimpan
                  </span>
                </div>
              </div>
              {(suggestions.length > 0 || consolidationCandidates.length > 0) && (
                <button
                  type="button"
                  onClick={() =>
                    router.push(
                      suggestions.length > 0 ? "/memory?view=graph" : "/memory?view=all"
                    )
                  }
                  className="shrink-0 rounded-full border border-[#43291C]/20 bg-white/80 px-2.5 py-1 text-[11px] font-medium text-[#43291C] hover:bg-white dark:bg-background dark:text-foreground"
                >
                  {suggestions.length + consolidationCandidates.length} perlu ditinjau
                </button>
              )}
            </div>
          </section>

          {/* Compact Search */}
          <div className="relative">
            <Search className="pointer-events-none absolute top-1/2 left-3.5 size-4 -translate-y-1/2 text-muted-foreground" />
            <Input
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Cari ingatan..."
              aria-label="Cari ingatan"
              className="min-h-11 rounded-[16px] border-border bg-surface pl-10"
            />
          </div>

          {/* 4 Main Memory Categories (2-Column Grid) */}
          <section aria-label="Kategori ingatan" className="grid grid-cols-2 gap-3">
            {[
              {
                id: "tentang_saya",
                label: "Tentang Saya",
                count: tentangSayaCount,
                icon: User,
              },
              {
                id: "preference",
                label: "Preferensi",
                count: preferensiCount,
                icon: SlidersHorizontal,
              },
              {
                id: "proyek",
                label: "Proyek",
                count: proyekCount,
                icon: FolderKanban,
              },
              {
                id: "decision",
                label: "Keputusan",
                count: keputusanCount,
                icon: CheckCircle2,
              },
            ].map((cat) => {
              const Icon = cat.icon;
              return (
                <button
                  key={cat.id}
                  type="button"
                  onClick={() => router.push(`/memory?view=${cat.id}`)}
                  className="group flex flex-col justify-between gap-3 rounded-[18px] border border-border bg-surface p-4 text-left transition-colors hover:bg-surface-subtle"
                >
                  <div className="flex w-full items-start justify-between">
                    <span className="flex size-9 items-center justify-center rounded-full bg-[#F0E9E1] text-[#43291C] dark:bg-surface-subtle dark:text-primary">
                      <Icon className="size-4" />
                    </span>
                    <ArrowUpRight className="size-4 text-muted-foreground transition-transform group-hover:translate-x-0.5 group-hover:-translate-y-0.5" />
                  </div>
                  <div className="space-y-0.5">
                    <div className="text-sm font-semibold text-foreground">
                      {cat.label}
                    </div>
                    <div className="text-xs text-muted-foreground tabular-nums">
                      {cat.count} ingatan
                    </div>
                  </div>
                </button>
              );
            })}
          </section>

          {/* Recent Memories */}
          <section aria-label="Ingatan terbaru" className="space-y-2.5">
            <div className="flex items-center justify-between">
              <h2 className="text-sm font-semibold text-foreground">
                Ingatan terbaru
              </h2>
              <button
                type="button"
                onClick={() => router.push("/memory?view=all")}
                className="text-xs font-medium text-[#43291C] hover:underline dark:text-primary"
              >
                Lihat semua
              </button>
            </div>

            {activeMemories.length === 0 ? (
              <div className="rounded-[18px] border border-border bg-surface p-4 text-xs text-muted-foreground">
                Belum ada ingatan tersimpan. Tekan tombol + di pojok kanan atas untuk menambahkan ingatan pertama.
              </div>
            ) : (
              <div className="space-y-2.5">
                {activeMemories.slice(0, 3).map((item) => (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => setDetailMemory(item)}
                    className="w-full rounded-[16px] border border-border bg-surface p-3.5 text-left transition-colors hover:bg-surface-subtle"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-[11px] font-medium text-[#594236] dark:text-primary">
                        {item.projectName
                          ? item.projectName
                          : MEMORY_TYPE_LABELS[item.memoryType as MemoryType] ??
                            item.memoryType}
                      </span>
                      <span className="text-[11px] text-muted-foreground">
                        {item.updatedAt}
                      </span>
                    </div>
                    <p className="mt-1 text-sm font-medium text-foreground truncate">
                      {item.title}
                    </p>
                    <p className="mt-0.5 line-clamp-2 text-xs text-muted-foreground">
                      {item.isSensitive
                        ? "Konten sensitif (tersembunyi pada pratinjau)"
                        : item.content}
                    </p>
                  </button>
                ))}
              </div>
            )}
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
              <select
                aria-label="Filter proyek ingatan"
                value={selectedProjectId}
                onChange={(e) => setSelectedProjectId(e.target.value)}
                className="min-h-9 rounded-md border border-border bg-background px-2.5 text-xs text-foreground"
              >
                <option value="all">Semua Scope</option>
                <option value="global">Global Memory</option>
                {projects.map((p) => (
                  <option key={p.id} value={p.id}>
                    Proyek: {p.name}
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

          {consolidationCandidates.length > 0 && (
            <section
              aria-label="Rekomendasi konsolidasi ingatan"
              className="rounded-xl border border-border bg-surface-subtle p-3.5 space-y-2"
            >
              <p className="text-xs font-semibold text-foreground">
                Rekomendasi Konsolidasi ({consolidationCandidates.length})
              </p>
              <ul className="space-y-1.5">
                {consolidationCandidates.slice(0, 3).map((c, idx) => (
                  <li
                    key={`${c.primaryId}-${idx}`}
                    className="flex items-center justify-between gap-2 text-xs"
                  >
                    <div className="min-w-0">
                      <p className="truncate font-medium text-foreground">
                        {c.title}
                      </p>
                      <p className="truncate text-[11px] text-muted-foreground">
                        {c.detail}
                      </p>
                    </div>
                    <Button
                      type="button"
                      size="sm"
                      variant="outline"
                      disabled={busyId === (c.secondaryId ?? c.primaryId)}
                      onClick={() =>
                        handleVerifyStatus(
                          c.secondaryId ?? c.primaryId,
                          "archived"
                        )
                      }
                      className="h-7 shrink-0 text-[11px]"
                    >
                      Arsipkan
                    </Button>
                  </li>
                ))}
              </ul>
            </section>
          )}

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
                        {item.verificationStatus !== "archived" && (
                          <Button
                            type="button"
                            variant="ghost"
                            size="icon"
                            disabled={busyId === item.id}
                            onClick={() => handleVerifyStatus(item.id, "archived")}
                            aria-label={`Arsipkan ${item.title}`}
                            className="min-h-11 min-w-11 text-muted-foreground hover:text-foreground"
                          >
                            <Archive className="size-4" />
                          </Button>
                        )}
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

      {/* Detail Sheet untuk Ingatan Terbaru */}
      <Sheet
        open={Boolean(detailMemory)}
        onOpenChange={(open) => {
          if (!open) setDetailMemory(null);
        }}
      >
        <SheetContent side="bottom" className="max-h-[85dvh] overflow-y-auto rounded-t-2xl">
          {detailMemory && (
            <>
              <SheetHeader className="text-left">
                <SheetTitle>{detailMemory.title}</SheetTitle>
                <SheetDescription>
                  {detailMemory.projectName
                    ? `Proyek: ${detailMemory.projectName}`
                    : MEMORY_TYPE_LABELS[detailMemory.memoryType as MemoryType] ??
                      detailMemory.memoryType}{" "}
                  · {detailMemory.updatedAt}
                </SheetDescription>
              </SheetHeader>
              <div className="mt-4 space-y-4 pb-6">
                <div className="rounded-[16px] border border-border bg-surface-subtle p-4 text-sm text-foreground whitespace-pre-wrap">
                  {detailMemory.content}
                </div>
                <div className="flex flex-wrap gap-2">
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    onClick={() => {
                      const target = detailMemory;
                      setDetailMemory(null);
                      setEditingId(target.id);
                      setEditTitle(target.title);
                      setEditContent(target.content);
                      router.push("/memory?view=all");
                    }}
                    className="gap-1.5"
                  >
                    <Pencil className="size-3.5" />
                    Edit
                  </Button>
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    disabled={busyId === detailMemory.id}
                    onClick={async () => {
                      const id = detailMemory.id;
                      await handleVerifyStatus(id, "archived");
                      setDetailMemory(null);
                    }}
                    className="gap-1.5"
                  >
                    <Archive className="size-3.5" />
                    Arsipkan
                  </Button>
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    disabled={busyId === detailMemory.id}
                    onClick={async () => {
                      const id = detailMemory.id;
                      await handleDelete(id);
                      setDetailMemory(null);
                    }}
                    className="gap-1.5 text-destructive hover:text-destructive"
                  >
                    <Trash2 className="size-3.5" />
                    Hapus
                  </Button>
                </div>
              </div>
            </>
          )}
        </SheetContent>
      </Sheet>
    </PageContainer>
  );
}
