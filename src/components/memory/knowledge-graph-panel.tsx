"use client";

import * as React from "react";
import {
  Check,
  GitBranch,
  Maximize2,
  RefreshCw,
  Trash2,
  X,
  ZoomIn,
  ZoomOut,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  ENTITY_TYPES,
  ENTITY_TYPE_LABELS,
  RELATIONSHIP_TYPES,
  RELATIONSHIP_TYPE_LABELS,
  VERIFICATION_STATUS_LABELS,
  type KnowledgeEntityType,
  type KnowledgeRelationshipType,
  type KnowledgeVerificationStatus,
} from "@/core/knowledge/types";
import type {
  KnowledgeGraphEdgeView,
  KnowledgeGraphNodeView,
  KnowledgeSuggestionView,
} from "@/core/knowledge/retrieval";
import {
  deleteKnowledgeEntityAction,
  reviewKnowledgeSuggestionAction,
  syncKnowledgeGraphAction,
} from "@/lib/workspace/knowledge-actions";

interface KnowledgeGraphPanelProps {
  nodes: KnowledgeGraphNodeView[];
  edges: KnowledgeGraphEdgeView[];
  suggestions: KnowledgeSuggestionView[];
}

export function KnowledgeGraphPanel({
  nodes,
  edges,
  suggestions,
}: KnowledgeGraphPanelProps) {
  const [entityFilter, setEntityFilter] = React.useState<string>("all");
  const [relFilter, setRelFilter] = React.useState<string>("all");
  const [selectedId, setSelectedId] = React.useState<string | null>(
    nodes[0]?.id ?? null
  );
  const [focusedOnly, setFocusedOnly] = React.useState(false);
  const [zoom, setZoom] = React.useState(1);
  const [syncing, setSyncing] = React.useState(false);
  const [busyId, setBusyId] = React.useState<string | null>(null);
  const [feedback, setFeedback] = React.useState<string | null>(null);

  const filteredEdges = React.useMemo(() => {
    return edges.filter((e) =>
      relFilter === "all" ? true : e.relationshipType === relFilter
    );
  }, [edges, relFilter]);

  const visibleNodes = React.useMemo(() => {
    let base = nodes.filter((n) =>
      entityFilter === "all" ? true : n.entityType === entityFilter
    );
    if (focusedOnly && selectedId) {
      const neighborIds = new Set<string>([selectedId]);
      for (const e of filteredEdges) {
        if (e.sourceId === selectedId) neighborIds.add(e.targetId);
        if (e.targetId === selectedId) neighborIds.add(e.sourceId);
      }
      base = base.filter((n) => neighborIds.has(n.id));
    }
    return base.slice(0, 40);
  }, [nodes, entityFilter, focusedOnly, selectedId, filteredEdges]);

  const visibleNodeSet = React.useMemo(
    () => new Set(visibleNodes.map((n) => n.id)),
    [visibleNodes]
  );

  const visibleEdges = React.useMemo(
    () =>
      filteredEdges.filter(
        (e) => visibleNodeSet.has(e.sourceId) && visibleNodeSet.has(e.targetId)
      ),
    [filteredEdges, visibleNodeSet]
  );

  // Deterministic circular coordinates inside 640x380 viewBox
  const positions = React.useMemo(() => {
    const map = new Map<string, { x: number; y: number }>();
    const cx = 320;
    const cy = 190;
    const count = Math.max(visibleNodes.length, 1);
    visibleNodes.forEach((node, idx) => {
      if (count === 1) {
        map.set(node.id, { x: cx, y: cy });
        return;
      }
      const angle = (2 * Math.PI * idx) / count - Math.PI / 2;
      const ring = idx % 2 === 0 ? 135 : 85;
      map.set(node.id, {
        x: cx + Math.cos(angle) * ring * 1.45,
        y: cy + Math.sin(angle) * ring,
      });
    });
    return map;
  }, [visibleNodes]);

  const selectedNode = React.useMemo(
    () => nodes.find((n) => n.id === selectedId) ?? visibleNodes[0] ?? null,
    [nodes, selectedId, visibleNodes]
  );

  const selectedNodeEdges = React.useMemo(() => {
    if (!selectedNode) return [];
    const nodeMap = new Map(nodes.map((n) => [n.id, n]));
    return edges
      .filter(
        (e) => e.sourceId === selectedNode.id || e.targetId === selectedNode.id
      )
      .map((e) => {
        const isOut = e.sourceId === selectedNode.id;
        const other = nodeMap.get(isOut ? e.targetId : e.sourceId);
        return {
          edge: e,
          direction: isOut ? "keluar" : "masuk",
          otherLabel: other?.label ?? "Entitas lain",
        };
      });
  }, [selectedNode, edges, nodes]);

  const handleSync = async () => {
    setSyncing(true);
    setFeedback(null);
    const res = await syncKnowledgeGraphAction();
    setSyncing(false);
    if (!res.ok) {
      setFeedback(res.error);
      return;
    }
    setFeedback(
      `Sinkronisasi selesai: ${res.data.entitiesCreated} entitas baru, ${res.data.relationshipsCreated} relasi, ${res.data.suggestionsCreated} saran tinjauan.`
    );
  };

  const handleReviewSuggestion = async (
    suggestionId: string,
    decision: "approved" | "rejected" | "dismissed"
  ) => {
    setBusyId(suggestionId);
    const res = await reviewKnowledgeSuggestionAction({ suggestionId, decision });
    setBusyId(null);
    setFeedback(res.ok ? res.message : res.error);
  };

  const handleDeleteEntity = async (entityId: string) => {
    setBusyId(entityId);
    const res = await deleteKnowledgeEntityAction({ entityId });
    setBusyId(null);
    if (res.ok) {
      setSelectedId(null);
      setFeedback("Entitas dan relasi terkait dihapus.");
    } else {
      setFeedback(res.error);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-border/70 bg-card/40 px-4 py-3">
        <div>
          <h2 className="text-sm font-medium">Peta Pengetahuan Pribadi</h2>
          <p className="text-xs text-muted-foreground">
            {nodes.length} entitas aktif · {edges.length} hubungan terhubung (maks. 40 node dirender)
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <Button
            type="button"
            variant="outline"
            size="sm"
            className="min-h-[44px] sm:min-h-0"
            onClick={handleSync}
            disabled={syncing}
          >
            <RefreshCw className={`size-3.5 ${syncing ? "animate-spin" : ""}`} />
            {syncing ? "Menyinkronkan..." : "Sinkronkan Peta"}
          </Button>
        </div>
      </div>

      {feedback && (
        <div className="rounded-lg border border-border/70 bg-muted/40 px-4 py-2.5 text-xs text-foreground">
          {feedback}
        </div>
      )}

      {/* Pending Knowledge Suggestions */}
      {suggestions.length > 0 && (
        <section className="space-y-2 rounded-lg border border-primary/30 bg-primary/5 p-4">
          <h3 className="text-xs font-semibold uppercase tracking-wider text-primary">
            Saran Pengetahuan Menunggu Persetujuan ({suggestions.length})
          </h3>
          <div className="space-y-2">
            {suggestions.map((s) => (
              <div
                key={s.id}
                className="flex flex-col justify-between gap-3 rounded-md border border-border/60 bg-background/80 p-3 sm:flex-row sm:items-center"
              >
                <div className="min-w-0">
                  <p className="text-sm font-medium">{s.title}</p>
                  <p className="text-xs text-muted-foreground">{s.description}</p>
                  <p className="mt-1 text-[11px] text-muted-foreground">
                    {s.confidenceNote}
                  </p>
                </div>
                <div className="flex shrink-0 items-center gap-2">
                  <Button
                    type="button"
                    size="sm"
                    className="min-h-[44px] sm:min-h-0"
                    disabled={busyId === s.id}
                    onClick={() => handleReviewSuggestion(s.id, "approved")}
                  >
                    <Check className="size-3.5" />
                    Setujui
                  </Button>
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    className="min-h-[44px] sm:min-h-0"
                    disabled={busyId === s.id}
                    onClick={() => handleReviewSuggestion(s.id, "rejected")}
                  >
                    <X className="size-3.5" />
                    Tolak
                  </Button>
                </div>
              </div>
            ))}
          </div>
        </section>
      )}

      {/* Filters */}
      <div className="flex flex-wrap items-center gap-2">
        <select
          aria-label="Filter jenis entitas"
          value={entityFilter}
          onChange={(e) => setEntityFilter(e.target.value)}
          className="min-h-[44px] rounded-md border border-border bg-background px-3 text-xs sm:min-h-9"
        >
          <option value="all">Semua Jenis Entitas</option>
          {ENTITY_TYPES.map((t) => (
            <option key={t} value={t}>
              {ENTITY_TYPE_LABELS[t]}
            </option>
          ))}
        </select>
        <select
          aria-label="Filter jenis hubungan"
          value={relFilter}
          onChange={(e) => setRelFilter(e.target.value)}
          className="min-h-[44px] rounded-md border border-border bg-background px-3 text-xs sm:min-h-9"
        >
          <option value="all">Semua Jenis Hubungan</option>
          {RELATIONSHIP_TYPES.map((r) => (
            <option key={r} value={r}>
              {RELATIONSHIP_TYPE_LABELS[r]}
            </option>
          ))}
        </select>
        <Button
          type="button"
          variant={focusedOnly ? "secondary" : "outline"}
          size="sm"
          className="min-h-[44px] sm:min-h-9"
          onClick={() => setFocusedOnly((prev) => !prev)}
          disabled={!selectedNode}
        >
          <Maximize2 className="size-3.5" />
          {focusedOnly ? "Tampilkan Semua" : "Fokus Entitas"}
        </Button>
      </div>

      {/* Desktop SVG Graph + Detail Panel */}
      <div className="grid gap-4 lg:grid-cols-[1.4fr_1fr]">
        <div className="rounded-lg border border-border/70 bg-card/30 p-3">
          {visibleNodes.length === 0 ? (
            <div className="flex h-64 flex-col items-center justify-center text-center text-sm text-muted-foreground">
              <GitBranch className="mb-2 size-6 opacity-60" />
              <p>Belum ada entitas pada filter ini. Klik &ldquo;Sinkronkan Peta&rdquo; untuk membangun grafik deterministik.</p>
            </div>
          ) : (
            <>
              {/* Desktop SVG Canvas */}
              <div className="hidden md:block">
                <div className="mb-2 flex items-center justify-between text-xs text-muted-foreground">
                  <span>Klik simpul untuk menelusuri hubungan</span>
                  <div className="flex items-center gap-1">
                    <Button
                      type="button"
                      variant="ghost"
                      size="icon-xs"
                      aria-label="Perkecil grafik"
                      onClick={() => setZoom((z) => Math.max(0.6, z - 0.15))}
                    >
                      <ZoomOut className="size-3.5" />
                    </Button>
                    <span className="w-10 text-center">{Math.round(zoom * 100)}%</span>
                    <Button
                      type="button"
                      variant="ghost"
                      size="icon-xs"
                      aria-label="Perbesar grafik"
                      onClick={() => setZoom((z) => Math.min(1.6, z + 0.15))}
                    >
                      <ZoomIn className="size-3.5" />
                    </Button>
                  </div>
                </div>
                <div className="overflow-hidden rounded-md border border-border/50 bg-background/60">
                  <svg
                    viewBox="0 0 640 380"
                    className="h-[340px] w-full select-none"
                    role="img"
                    aria-label="Visualisasi Peta Pengetahuan Pribadi"
                  >
                    <g
                      transform={`translate(${320 * (1 - zoom)}, ${190 * (1 - zoom)}) scale(${zoom})`}
                    >
                      {visibleEdges.map((edge) => {
                        const s = positions.get(edge.sourceId);
                        const t = positions.get(edge.targetId);
                        if (!s || !t) return null;
                        const isHighlighted =
                          selectedNode &&
                          (edge.sourceId === selectedNode.id ||
                            edge.targetId === selectedNode.id);
                        return (
                          <line
                            key={edge.id}
                            x1={s.x}
                            y1={s.y}
                            x2={t.x}
                            y2={t.y}
                            stroke={isHighlighted ? "#a78bfa" : "currentColor"}
                            strokeOpacity={isHighlighted ? 0.85 : 0.22}
                            strokeWidth={isHighlighted ? 2 : 1}
                          />
                        );
                      })}
                      {visibleNodes.map((node) => {
                        const pos = positions.get(node.id);
                        if (!pos) return null;
                        const isSelected = selectedNode?.id === node.id;
                        return (
                          <g
                            key={node.id}
                            transform={`translate(${pos.x}, ${pos.y})`}
                            onClick={() => setSelectedId(node.id)}
                            className="cursor-pointer"
                          >
                            <circle
                              r={isSelected ? 11 : 8}
                              fill={isSelected ? "#a78bfa" : "currentColor"}
                              fillOpacity={isSelected ? 0.95 : 0.65}
                              stroke={isSelected ? "#ffffff" : "none"}
                              strokeWidth={1.5}
                            />
                            <text
                              y={20}
                              textAnchor="middle"
                              className="fill-foreground text-[10px] font-medium"
                            >
                              {node.label.slice(0, 18)}
                              {node.label.length > 18 ? "…" : ""}
                            </text>
                          </g>
                        );
                      })}
                    </g>
                  </svg>
                </div>
              </div>

              {/* Mobile Accessible List/Tree View */}
              <div className="space-y-2 md:hidden">
                {visibleNodes.map((node) => {
                  const isSelected = selectedNode?.id === node.id;
                  return (
                    <button
                      key={node.id}
                      type="button"
                      onClick={() => setSelectedId(node.id)}
                      className={`flex min-h-[44px] w-full items-center justify-between rounded-md border px-3 py-2 text-left text-sm transition-colors ${
                        isSelected
                          ? "border-primary/60 bg-primary/10"
                          : "border-border/60 bg-background/60"
                      }`}
                    >
                      <span className="truncate font-medium">{node.label}</span>
                      <span className="ml-2 shrink-0 text-xs text-muted-foreground">
                        {ENTITY_TYPE_LABELS[node.entityType]}
                      </span>
                    </button>
                  );
                })}
              </div>
            </>
          )}
        </div>

        {/* Entity Detail Panel */}
        <div className="rounded-lg border border-border/70 bg-card/30 p-4">
          {selectedNode ? (
            <div className="space-y-3">
              <div className="flex items-start justify-between gap-2">
                <div>
                  <span className="text-[11px] uppercase tracking-wider text-primary">
                    {ENTITY_TYPE_LABELS[selectedNode.entityType as KnowledgeEntityType] ??
                      selectedNode.entityType}
                  </span>
                  <h3 className="text-base font-semibold">{selectedNode.label}</h3>
                </div>
                <Button
                  type="button"
                  variant="ghost"
                  size="icon-xs"
                  aria-label="Hapus entitas"
                  disabled={busyId === selectedNode.id}
                  onClick={() => handleDeleteEntity(selectedNode.id)}
                >
                  <Trash2 className="size-3.5 text-muted-foreground" />
                </Button>
              </div>
              <p className="text-xs leading-relaxed text-muted-foreground">
                {selectedNode.description || "Tidak ada deskripsi tambahan."}
              </p>
              <div className="space-y-1 text-xs text-muted-foreground">
                <p>
                  <strong className="text-foreground">Status:</strong>{" "}
                  {VERIFICATION_STATUS_LABELS[
                    selectedNode.verificationStatus as KnowledgeVerificationStatus
                  ] ?? selectedNode.verificationStatus}
                </p>
                <p>
                  <strong className="text-foreground">Sumber:</strong>{" "}
                  {selectedNode.sourceSummary}
                </p>
                {selectedNode.aliases.length > 0 && (
                  <p>
                    <strong className="text-foreground">Alias:</strong>{" "}
                    {selectedNode.aliases.join(", ")}
                  </p>
                )}
              </div>

              <div className="border-t border-border/60 pt-3">
                <h4 className="mb-2 text-xs font-medium text-muted-foreground">
                  Hubungan Terkait ({selectedNodeEdges.length})
                </h4>
                {selectedNodeEdges.length === 0 ? (
                  <p className="text-xs text-muted-foreground">
                    Belum ada hubungan tercatat untuk entitas ini.
                  </p>
                ) : (
                  <ul className="space-y-1.5">
                    {selectedNodeEdges.map(({ edge, direction, otherLabel }) => (
                      <li
                        key={edge.id}
                        className="rounded border border-border/50 bg-background/60 px-2.5 py-1.5 text-xs"
                      >
                        <span className="font-medium text-primary">
                          {RELATIONSHIP_TYPE_LABELS[
                            edge.relationshipType as KnowledgeRelationshipType
                          ] ?? edge.relationshipType}
                        </span>{" "}
                        <span className="text-muted-foreground">({direction})</span>{" "}
                        <span className="font-medium">{otherLabel}</span>
                        {edge.evidence && (
                          <p className="mt-0.5 text-[11px] text-muted-foreground">
                            Bukti: {edge.evidence}
                          </p>
                        )}
                      </li>
                    ))}
                  </ul>
                )}
              </div>
            </div>
          ) : (
            <p className="text-xs text-muted-foreground">
              Pilih sebuah entitas pada grafik atau daftar untuk melihat detail, sumber, dan hubungannya.
            </p>
          )}
        </div>
      </div>
    </div>
  );
}
