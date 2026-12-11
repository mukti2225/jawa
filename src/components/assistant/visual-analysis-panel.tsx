"use client";

import * as React from "react";
import {
  AlertTriangle,
  BookmarkPlus,
  Camera,
  Check,
  Copy,
  ImagePlus,
  Send,
  Trash2,
  X,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { MarkdownContent } from "@/components/shared/markdown-content";
import { processImageFileClient } from "@/core/visual/client-processing";
import { detectSensitiveVisualHints } from "@/core/visual/pure";
import {
  MAX_IMAGES_PER_REQUEST,
  VISUAL_ANALYSIS_MODES,
  VISUAL_MODE_LABELS,
  type ProcessedImageAttachmentInput,
  type VisualAnalysisMode,
} from "@/core/visual/types";
import type { VisualStructuredResult } from "@/db/schema";
import {
  analyzeVisualAttachmentsAction,
  deleteVisualAnalysisAction,
  saveVisualAnalysisToMemoryAction,
} from "@/lib/workspace/visual-actions";

export interface VisualAnalysisHistoryItem {
  id: string;
  analysisMode: string;
  agentId: string;
  prompt: string;
  resultStructured: VisualStructuredResult;
  tokensUsed: number;
  createdAt: string;
}

interface VisualAnalysisPanelProps {
  history: VisualAnalysisHistoryItem[];
}

export function VisualAnalysisPanel({ history }: VisualAnalysisPanelProps) {
  const [attachments, setAttachments] = React.useState<
    ProcessedImageAttachmentInput[]
  >([]);
  const [mode, setMode] = React.useState<VisualAnalysisMode | "auto">("auto");
  const [prompt, setPrompt] = React.useState("");
  const [redactTopBar, setRedactTopBar] = React.useState(false);
  const [allowSensitiveConfirm, setAllowSensitiveConfirm] = React.useState(false);
  const [dragging, setDragging] = React.useState(false);
  const [processingFiles, setProcessingFiles] = React.useState(false);
  const [analyzing, setAnalyzing] = React.useState(false);
  const [errorMsg, setErrorMsg] = React.useState<string | null>(null);
  const [statusMsg, setStatusMsg] = React.useState<string | null>(null);
  const [copiedId, setCopiedId] = React.useState<string | null>(null);
  const [latestResult, setLatestResult] = React.useState<{
    analysisId: string;
    mode: VisualAnalysisMode;
    agentId: string;
    result: VisualStructuredResult;
    tokensUsed: number;
  } | null>(null);

  const fileInputRef = React.useRef<HTMLInputElement | null>(null);
  const cameraInputRef = React.useRef<HTMLInputElement | null>(null);

  const sensitiveHint = React.useMemo(
    () =>
      detectSensitiveVisualHints(
        prompt,
        attachments.map((a) => a.fileName)
      ),
    [prompt, attachments]
  );

  const handleFiles = async (fileList: FileList | File[]) => {
    const incoming = Array.from(fileList);
    if (incoming.length === 0) return;

    if (attachments.length + incoming.length > MAX_IMAGES_PER_REQUEST) {
      setErrorMsg(`Maksimal ${MAX_IMAGES_PER_REQUEST} gambar per instruksi.`);
      return;
    }

    setProcessingFiles(true);
    setErrorMsg(null);
    const processed: ProcessedImageAttachmentInput[] = [];

    try {
      for (const file of incoming) {
        const targetLongSide =
          mode === "text_extraction" || mode === "screenshot_troubleshooting"
            ? 2400
            : 2048;
        const item = await processImageFileClient(file, {
          targetLongSidePx: targetLongSide,
          redactTopBar,
        });
        processed.push(item);
      }
      setAttachments((prev) => [...prev, ...processed].slice(0, MAX_IMAGES_PER_REQUEST));
    } catch (err) {
      setErrorMsg(
        err instanceof Error ? err.message : "Gagal memproses file gambar."
      );
    } finally {
      setProcessingFiles(false);
    }
  };

  const handlePaste = async (event: React.ClipboardEvent<HTMLDivElement>) => {
    const items = event.clipboardData?.items;
    if (!items) return;
    const imageFiles: File[] = [];
    for (let i = 0; i < items.length; i++) {
      if (items[i].type.startsWith("image/")) {
        const file = items[i].getAsFile();
        if (file) imageFiles.push(file);
      }
    }
    if (imageFiles.length > 0) {
      event.preventDefault();
      await handleFiles(imageFiles);
    }
  };

  const handleAnalyze = async (e: React.FormEvent) => {
    e.preventDefault();
    if (attachments.length === 0 || analyzing) return;
    if (sensitiveHint.hasWarning && !allowSensitiveConfirm) {
      setErrorMsg(
        "Konfirmasi terlebih dahulu bahwa informasi rahasia pada gambar sudah disensor."
      );
      return;
    }

    setAnalyzing(true);
    setErrorMsg(null);
    setStatusMsg(null);

    const res = await analyzeVisualAttachmentsAction({
      prompt: prompt.trim() || "Analisis gambar ini secara terstruktur.",
      mode,
      attachments,
      allowSensitiveOverride: allowSensitiveConfirm,
    });

    setAnalyzing(false);
    if (!res.ok) {
      setErrorMsg(res.error);
      return;
    }

    setLatestResult(res.data);
    setStatusMsg(
      `Analisis selesai oleh ${res.data.agentId} (${res.data.tokensUsed} token). Gambar asli tidak disimpan permanen.`
    );
  };

  const formatStructuredText = (r: VisualStructuredResult) =>
    [
      `Ringkasan: ${r.summary}`,
      r.observations.length ? `Observasi Visual:\n- ${r.observations.join("\n- ")}` : "",
      r.findings.length ? `Temuan Utama:\n- ${r.findings.join("\n- ")}` : "",
      r.priorities.length ? `Prioritas:\n- ${r.priorities.join("\n- ")}` : "",
      r.recommendations.length ? `Rekomendasi:\n- ${r.recommendations.join("\n- ")}` : "",
      r.limitations.length ? `Keterbatasan:\n- ${r.limitations.join("\n- ")}` : "",
      r.nextActions.length ? `Tindakan Berikutnya:\n- ${r.nextActions.join("\n- ")}` : "",
    ]
      .filter(Boolean)
      .join("\n\n");

  const handleCopy = async (id: string, r: VisualStructuredResult) => {
    await navigator.clipboard.writeText(formatStructuredText(r));
    setCopiedId(id);
    setTimeout(() => setCopiedId(null), 1800);
  };

  const handleSaveToMemory = async (
    analysisId: string,
    modeLabel: string,
    r: VisualStructuredResult
  ) => {
    const res = await saveVisualAnalysisToMemoryAction({
      analysisId,
      title: `Referensi Visual: ${modeLabel}`,
      summaryText: formatStructuredText(r),
    });
    if (!res.ok) {
      setErrorMsg(res.error);
      return;
    }
    setStatusMsg("Hasil analisis visual disimpan ke Ingatan.");
  };

  return (
    <div className="space-y-6" onPaste={handlePaste}>
      <form
        onSubmit={handleAnalyze}
        className="space-y-4 rounded-xl border border-border bg-card p-5"
      >
        <div className="flex flex-wrap items-start justify-between gap-2">
          <div>
            <h2 className="text-base font-semibold">Analisis Visual JAWIR</h2>
            <p className="text-xs text-muted-foreground">
              Unggah hingga 3 gambar (JPEG, PNG, WEBP · maks. 5 MB/file). Metadata EXIF dihapus otomatis; gambar asli tidak disimpan permanen.
            </p>
          </div>
        </div>

        {/* Dropzone + Input buttons */}
        <div
          onDragOver={(e) => {
            e.preventDefault();
            setDragging(true);
          }}
          onDragLeave={() => setDragging(false)}
          onDrop={async (e) => {
            e.preventDefault();
            setDragging(false);
            if (e.dataTransfer.files) await handleFiles(e.dataTransfer.files);
          }}
          className={`flex flex-col items-center justify-center gap-3 rounded-xl border border-dashed p-5 text-center transition-colors ${
            dragging ? "border-primary bg-primary/5" : "border-border bg-background/60"
          }`}
        >
          <p className="text-xs text-muted-foreground">
            Seret & lepas gambar ke sini, tempel (Ctrl/Cmd+V), atau pilih file:
          </p>
          <div className="flex flex-wrap justify-center gap-2">
            <Button
              type="button"
              variant="outline"
              size="sm"
              className="min-h-11 gap-2 sm:min-h-9"
              onClick={() => fileInputRef.current?.click()}
              disabled={processingFiles || attachments.length >= MAX_IMAGES_PER_REQUEST}
            >
              <ImagePlus className="size-4" />
              Pilih Gambar
            </Button>
            <Button
              type="button"
              variant="outline"
              size="sm"
              className="min-h-11 gap-2 sm:min-h-9"
              onClick={() => cameraInputRef.current?.click()}
              disabled={processingFiles || attachments.length >= MAX_IMAGES_PER_REQUEST}
            >
              <Camera className="size-4" />
              Ambil Foto
            </Button>
          </div>
          <input
            ref={fileInputRef}
            type="file"
            accept="image/jpeg,image/png,image/webp"
            multiple
            className="hidden"
            onChange={(e) => {
              if (e.target.files) void handleFiles(e.target.files);
              e.target.value = "";
            }}
          />
          <input
            ref={cameraInputRef}
            type="file"
            accept="image/jpeg,image/png,image/webp"
            capture="environment"
            className="hidden"
            onChange={(e) => {
              if (e.target.files) void handleFiles(e.target.files);
              e.target.value = "";
            }}
          />
        </div>

        {/* Attachment Previews */}
        {attachments.length > 0 && (
          <div className="grid gap-3 sm:grid-cols-3">
            {attachments.map((att, idx) => (
              <div
                key={`${att.contentHash}-${idx}`}
                className="relative overflow-hidden rounded-lg border border-border bg-background p-2"
              >
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src={att.dataUrl}
                  alt={att.fileName}
                  className="h-28 w-full rounded object-cover"
                />
                <div className="mt-1.5 flex items-center justify-between gap-1 text-[11px] text-muted-foreground">
                  <span className="truncate">
                    {att.width}×{att.height} · {Math.round(att.sizeBytes / 1024)} KB
                  </span>
                  <button
                    type="button"
                    aria-label={`Hapus ${att.fileName}`}
                    onClick={() =>
                      setAttachments((prev) => prev.filter((_, i) => i !== idx))
                    }
                    className="rounded p-1 hover:bg-surface-subtle"
                  >
                    <X className="size-3.5" />
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}

        <div className="grid gap-3 sm:grid-cols-[220px_1fr]">
          <select
            aria-label="Mode analisis visual"
            value={mode}
            onChange={(e) => setMode(e.target.value as VisualAnalysisMode | "auto")}
            className="min-h-11 rounded-md border border-border bg-background px-3 text-xs"
          >
            <option value="auto">Otomatis (Router Deterministik)</option>
            {VISUAL_ANALYSIS_MODES.map((m) => (
              <option key={m} value={m}>
                {VISUAL_MODE_LABELS[m]}
              </option>
            ))}
          </select>
          <Input
            value={prompt}
            onChange={(e) => setPrompt(e.target.value)}
            placeholder="Instruksi: cth. Review hierarki desain feed ini atau cek error screenshot"
            className="min-h-11"
          />
        </div>

        <label className="flex min-h-10 cursor-pointer items-center gap-2 text-xs text-muted-foreground">
          <input
            type="checkbox"
            checked={redactTopBar}
            onChange={(e) => setRedactTopBar(e.target.checked)}
            className="size-4 accent-lavender"
          />
          Sensor otomatis bilah atas gambar baru (berguna untuk menyembunyikan URL/header sensitif)
        </label>

        {sensitiveHint.hasWarning && (
          <div className="space-y-2 rounded-lg border border-amber-500/40 bg-amber-500/10 p-3 text-xs">
            <p className="flex items-center gap-2 font-medium text-foreground">
              <AlertTriangle className="size-4 text-amber-500" />
              {sensitiveHint.warningMessage}
            </p>
            <label className="flex cursor-pointer items-center gap-2 text-muted-foreground">
              <input
                type="checkbox"
                checked={allowSensitiveConfirm}
                onChange={(e) => setAllowSensitiveConfirm(e.target.checked)}
                className="size-4"
              />
              Saya sudah memeriksa dan menyensor informasi rahasia pada gambar ini.
            </label>
          </div>
        )}

        {errorMsg && (
          <p className="text-xs text-destructive">{errorMsg}</p>
        )}
        {statusMsg && (
          <p className="text-xs text-muted-foreground">{statusMsg}</p>
        )}

        <Button
          type="submit"
          disabled={attachments.length === 0 || analyzing || processingFiles}
          className="min-h-11 gap-2"
        >
          <Send className="size-4" />
          {analyzing ? "Menganalisis dengan Gemini..." : "Analisis Gambar"}
        </Button>
      </form>

      {/* Latest Result */}
      {latestResult && (
        <section className="space-y-3 rounded-xl border border-border bg-card p-5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <span className="font-mono text-[11px] text-primary">
                {VISUAL_MODE_LABELS[latestResult.mode]} · {latestResult.agentId}
              </span>
              <h3 className="text-sm font-semibold">Hasil Analisis Visual</h3>
            </div>
            <div className="flex flex-wrap gap-2">
              <Button
                type="button"
                size="sm"
                variant="outline"
                onClick={() =>
                  handleCopy(latestResult.analysisId, latestResult.result)
                }
              >
                {copiedId === latestResult.analysisId ? (
                  <Check className="size-3.5" />
                ) : (
                  <Copy className="size-3.5" />
                )}
                Salin
              </Button>
              <Button
                type="button"
                size="sm"
                variant="outline"
                onClick={() =>
                  handleSaveToMemory(
                    latestResult.analysisId,
                    VISUAL_MODE_LABELS[latestResult.mode],
                    latestResult.result
                  )
                }
              >
                <BookmarkPlus className="size-3.5" />
                Simpan ke Ingatan
              </Button>
            </div>
          </div>
          <MarkdownContent content={latestResult.result.summary} />
          {[
            { label: "Observasi Visual", items: latestResult.result.observations },
            { label: "Temuan Utama", items: latestResult.result.findings },
            { label: "Prioritas Perbaikan", items: latestResult.result.priorities },
            { label: "Rekomendasi", items: latestResult.result.recommendations },
            { label: "Keterbatasan", items: latestResult.result.limitations },
            { label: "Tindakan Berikutnya", items: latestResult.result.nextActions },
          ].map(
            (sec) =>
              sec.items.length > 0 && (
                <div key={sec.label} className="space-y-1 pt-1">
                  <h4 className="text-xs font-semibold text-muted-foreground">
                    {sec.label}
                  </h4>
                  <ul className="list-disc space-y-1 pl-4 text-xs leading-relaxed">
                    {sec.items.map((item, i) => (
                      <li key={i}>{item}</li>
                    ))}
                  </ul>
                </div>
              )
          )}
        </section>
      )}

      {/* Metadata-only History */}
      {history.length > 0 && (
        <section className="space-y-3">
          <h3 className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
            Riwayat Analisis Visual (Hanya Metadata · Gambar Asli Tidak Disimpan)
          </h3>
          <div className="space-y-2">
            {history.map((item) => (
              <div
                key={item.id}
                className="flex items-start justify-between gap-3 rounded-lg border border-border/70 bg-card/40 p-3"
              >
                <div className="min-w-0">
                  <p className="text-xs font-medium">
                    {VISUAL_MODE_LABELS[item.analysisMode as VisualAnalysisMode] ??
                      item.analysisMode}{" "}
                    · {item.createdAt}
                  </p>
                  <MarkdownContent
                    content={item.resultStructured.summary}
                    className="mt-1 text-sm text-muted-foreground"
                  />
                </div>
                <Button
                  type="button"
                  size="icon-xs"
                  variant="ghost"
                  aria-label="Hapus riwayat analisis"
                  onClick={() => deleteVisualAnalysisAction({ analysisId: item.id })}
                >
                  <Trash2 className="size-3.5 text-muted-foreground" />
                </Button>
              </div>
            ))}
          </div>
        </section>
      )}
    </div>
  );
}
