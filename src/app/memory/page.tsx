"use client";

import * as React from "react";
import { Bookmark, Plus, Search, X } from "lucide-react";
import { PageContainer } from "@/components/layout/page-container";
import { PageHeader } from "@/components/shared/page-header";
import { SectionHeader } from "@/components/shared/section-header";
import { EmptyState } from "@/components/shared/empty-state";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { MOCK_MEMORIES, type MemoryItem } from "@/lib/mock-data";
import { cn } from "cn";

export default function MemoryPage() {
  const [memories, setMemories] = React.useState<MemoryItem[]>(MOCK_MEMORIES);
  const [query, setQuery] = React.useState("");
  const [selectedTag, setSelectedTag] = React.useState<string | null>(null);
  const [newTitle, setNewTitle] = React.useState("");
  const [newContent, setNewContent] = React.useState("");
  const [composerOpen, setComposerOpen] = React.useState(false);
  const nextIdRef = React.useRef(100);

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

  const handleAddMemory = (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const title = newTitle.trim();
    const content = newContent.trim();
    if (!title || !content) return;

    const entry: MemoryItem = {
      id: `mem-local-${nextIdRef.current++}`,
      title,
      content,
      tags: ["capture"],
      source: "Quick Capture",
      createdAt: "Just now · Local session",
    };

    setMemories((prev) => [entry, ...prev]);
    setNewTitle("");
    setNewContent("");
    setComposerOpen(false);
  };

  return (
    <PageContainer className="space-y-8">
      <PageHeader
        meta={`${memories.length} items · Keyword search`}
        badge="Mock Memory"
        title="Memory"
        description="Personal notes, ideas, and project context with source provenance and timestamps."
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
                Close
              </>
            ) : (
              <>
                <Plus className="size-4" />
                New note
              </>
            )}
          </Button>
        }
      />

      {/* Optional inline note composer */}
      {composerOpen && (
        <form
          onSubmit={handleAddMemory}
          className="space-y-3 rounded-xl border border-border bg-surface p-4 sm:p-5"
        >
          <p className="font-mono text-[11px] text-muted-foreground">
            New note · Stored in local session only
          </p>
          <Input
            value={newTitle}
            onChange={(e) => setNewTitle(e.target.value)}
            placeholder="Short title"
            aria-label="Note title"
            className="min-h-11 bg-background"
          />
          <textarea
            value={newContent}
            onChange={(e) => setNewContent(e.target.value)}
            placeholder="Write a note, decision, or idea..."
            aria-label="Note content"
            rows={3}
            className="w-full rounded-lg border border-input bg-background px-3 py-2.5 text-sm text-foreground placeholder:text-muted-foreground focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50 focus-visible:outline-none"
          />
          <div className="flex justify-end gap-2">
            <Button
              type="button"
              variant="ghost"
              onClick={() => setComposerOpen(false)}
              className="min-h-11"
            >
              Cancel
            </Button>
            <Button
              type="submit"
              disabled={!newTitle.trim() || !newContent.trim()}
              className="min-h-11 px-4"
            >
              Save to session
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
            placeholder="Search notes, ideas, or tags..."
            aria-label="Search memory"
            className="min-h-11 bg-surface pl-10"
          />
        </div>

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
      </div>

      {/* Memory entries */}
      <section aria-label="Memory entries">
        <SectionHeader
          title={selectedTag ? `Tagged #${selectedTag}` : "Saved Context"}
          count={filtered.length}
        />

        {filtered.length === 0 ? (
          <EmptyState
            icon={Bookmark}
            title="No matching memories"
            description="Try a different keyword or clear the active tag filter."
            action={
              <Button
                type="button"
                variant="outline"
                onClick={() => {
                  setQuery("");
                  setSelectedTag(null);
                }}
                className="min-h-11"
              >
                Reset filters
              </Button>
            }
          />
        ) : (
          <div className="divide-y divide-border border-y border-border">
            {filtered.map((item) => (
              <article key={item.id} className="space-y-2 py-4">
                <div className="flex flex-wrap items-baseline justify-between gap-2">
                  <h3 className="text-sm font-medium text-foreground">
                    {item.title}
                  </h3>
                  <span className="font-mono text-xs text-muted-foreground">
                    {item.createdAt}
                  </span>
                </div>
                <p className="text-sm leading-relaxed text-muted-foreground">
                  {item.content}
                </p>
                <div className="flex flex-wrap items-center gap-2 pt-1">
                  <span className="font-mono text-[11px] text-muted-foreground">
                    {item.source}
                  </span>
                  {item.project && (
                    <>
                      <span aria-hidden="true" className="text-muted-foreground">
                        ·
                      </span>
                      <span className="font-mono text-[11px] text-muted-foreground">
                        {item.project}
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
