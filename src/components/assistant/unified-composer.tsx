"use client";

import * as React from "react";
import {
  FileText,
  ImagePlus,
  Mic,
  MicOff,
  Send,
  Volume2,
  VolumeX,
  X,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  detectDocumentKind,
  validateDocumentBatchCount,
  validateDocumentPayload,
} from "@/core/documents/pure";
import { processImageFileClient } from "@/core/visual/client-processing";
import { MAX_IMAGES_PER_REQUEST, type ProcessedImageAttachmentInput } from "@/core/visual/types";
import {
  speakWithBrowserSynthesis,
  startBrowserVoiceCapture,
  stopBrowserSpeech,
  type ActiveVoiceCaptureSession,
} from "@/core/voice/client";
import type { VoiceSettingsConfig } from "@/core/voice/types";
import { sendUnifiedMultimodalAction } from "@/lib/workspace/multimodal-actions";
import { uploadBinaryDocumentAction } from "@/lib/workspace/document-actions";

export interface ExistingDocumentOption {
  id: string;
  fileName: string;
  documentKind: string;
  chunkCount: number;
}

interface NewDocumentAttachment {
  fileName: string;
  mimeType: string;
  sizeBytes: number;
  textContent: string;
}

interface UnifiedComposerProps {
  voiceSettings: VoiceSettingsConfig;
  existingDocuments: ExistingDocumentOption[];
  latestAssistantContent?: string;
  onSuccessFeedback?: (message: string) => void;
  onErrorFeedback?: (message: string) => void;
}

export function UnifiedComposer({
  voiceSettings,
  existingDocuments,
  latestAssistantContent,
  onSuccessFeedback,
  onErrorFeedback,
}: UnifiedComposerProps) {
  const [prompt, setPrompt] = React.useState("");
  const [hasVoiceTranscript, setHasVoiceTranscript] = React.useState(false);
  const [images, setImages] = React.useState<ProcessedImageAttachmentInput[]>([]);
  const [newDocs, setNewDocs] = React.useState<NewDocumentAttachment[]>([]);
  const [selectedDocIds, setSelectedDocIds] = React.useState<string[]>([]);
  const [manualAgentId, setManualAgentId] = React.useState<string>("auto");
  const [sending, setSending] = React.useState(false);
  const [listening, setListening] = React.useState(false);
  const [speaking, setSpeaking] = React.useState(false);
  const [dragging, setDragging] = React.useState(false);

  const imgInputRef = React.useRef<HTMLInputElement | null>(null);
  const docInputRef = React.useRef<HTMLInputElement | null>(null);
  const captureRef = React.useRef<ActiveVoiceCaptureSession | null>(null);

  React.useEffect(() => {
    return () => {
      if (captureRef.current) {
        captureRef.current.cancel();
        captureRef.current = null;
      }
      stopBrowserSpeech();
    };
  }, []);

  const handleImages = async (files: FileList | File[]) => {
    const incoming = Array.from(files).filter((f) => f.type.startsWith("image/"));
    if (incoming.length === 0) return;
    if (images.length + incoming.length > MAX_IMAGES_PER_REQUEST) {
      onErrorFeedback?.(`Maksimal ${MAX_IMAGES_PER_REQUEST} gambar per pesan.`);
      return;
    }
    try {
      const processed: ProcessedImageAttachmentInput[] = [];
      for (const file of incoming) {
        processed.push(await processImageFileClient(file));
      }
      setImages((prev) => [...prev, ...processed].slice(0, MAX_IMAGES_PER_REQUEST));
    } catch (err) {
      onErrorFeedback?.(
        err instanceof Error ? err.message : "Gagal memproses gambar."
      );
    }
  };

  const handleDocuments = async (files: FileList | File[]) => {
    const incoming = Array.from(files);
    if (incoming.length === 0) return;
    const countCheck = validateDocumentBatchCount(newDocs.length + incoming.length);
    if (!countCheck.valid) {
      onErrorFeedback?.(countCheck.reason ?? "Maksimal 3 dokumen per pesan.");
      return;
    }

    for (const file of incoming) {
      const kind = detectDocumentKind(file.name, file.type);
      if (!kind.valid || !kind.kind) {
        onErrorFeedback?.(kind.reason ?? "Format dokumen belum didukung.");
        continue;
      }
      if (
        kind.kind === "pdf" ||
        kind.kind === "docx" ||
        kind.kind === "xlsx"
      ) {
        const base64Data = await new Promise<string>((resolve, reject) => {
          const reader = new FileReader();
          reader.onload = () => resolve(String(reader.result));
          reader.onerror = () => reject(new Error("Gagal membaca file biner."));
          reader.readAsDataURL(file);
        });
        const uploaded = await uploadBinaryDocumentAction({
          fileName: file.name,
          mimeType: file.type,
          sizeBytes: file.size,
          base64Data,
        });
        if (!uploaded.ok) {
          onErrorFeedback?.(uploaded.error);
          continue;
        }
        setSelectedDocIds((prev) =>
          prev.includes(uploaded.document.id)
            ? prev
            : [...prev, uploaded.document.id].slice(0, 3)
        );
        if (uploaded.document.warnings.length > 0) {
          onSuccessFeedback?.(uploaded.document.warnings.join(" "));
        }
        continue;
      }
      const textContent = await file.text();
      const check = validateDocumentPayload({
        fileName: file.name,
        mimeType: file.type,
        sizeBytes: file.size,
        textContent,
      });
      if (!check.valid) {
        onErrorFeedback?.(check.reason ?? "Dokumen tidak valid.");
        continue;
      }
      setNewDocs((prev) => [
        ...prev,
        {
          fileName: file.name,
          mimeType: file.type || "text/plain",
          sizeBytes: file.size,
          textContent,
        },
      ]);
    }
  };

  const handleToggleMic = async () => {
    if (listening && captureRef.current) {
      captureRef.current.stop();
      captureRef.current = null;
      setListening(false);
      return;
    }
    if (!voiceSettings.enabled) {
      onErrorFeedback?.("Fitur suara dinonaktifkan di Pengaturan.");
      return;
    }
    stopBrowserSpeech();
    setSpeaking(false);

    try {
      const session = await startBrowserVoiceCapture({
        language: voiceSettings.language || "id-ID",
        onInterim: (text) => {
          setPrompt(text);
          setHasVoiceTranscript(true);
        },
        onFinal: (text) => {
          setPrompt(text);
          setHasVoiceTranscript(true);
        },
        onAmplitude: () => {},
        onError: (msg) => {
          setListening(false);
          captureRef.current = null;
          onErrorFeedback?.(msg);
        },
        onEnd: () => {
          setListening(false);
          captureRef.current = null;
        },
      });
      captureRef.current = session;
      setListening(true);
    } catch (err) {
      setListening(false);
      onErrorFeedback?.(
        err instanceof Error ? err.message : "Gagal mengaktifkan mikrofon."
      );
    }
  };

  const handleSpeakLatest = () => {
    if (speaking) {
      stopBrowserSpeech();
      setSpeaking(false);
      return;
    }
    if (!latestAssistantContent) return;
    const ok = speakWithBrowserSynthesis({
      text: latestAssistantContent,
      settings: voiceSettings,
      onStart: () => setSpeaking(true),
      onEnd: () => setSpeaking(false),
      onError: () => setSpeaking(false),
    });
    if (!ok) {
      onErrorFeedback?.("SpeechSynthesis tidak tersedia atau suara dinonaktifkan.");
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!prompt.trim() || sending) return;
    setSending(true);
    onErrorFeedback?.("");

    const res = await sendUnifiedMultimodalAction({
      prompt: prompt.trim(),
      hasVoiceTranscript,
      manualAgentId,
      images,
      newDocuments: newDocs,
      existingDocumentIds: selectedDocIds,
    });

    setSending(false);
    if (!res.ok) {
      onErrorFeedback?.(res.error);
      return;
    }

    setPrompt("");
    setHasVoiceTranscript(false);
    setImages([]);
    setNewDocs([]);
    setSelectedDocIds([]);
    onSuccessFeedback?.(
      `Diproses oleh ${res.data.agentId} (${res.data.tokensUsed} token)`
    );
  };

  return (
    <form
      onSubmit={handleSubmit}
      onDragOver={(e) => {
        e.preventDefault();
        setDragging(true);
      }}
      onDragLeave={() => setDragging(false)}
      onDrop={async (e) => {
        e.preventDefault();
        setDragging(false);
        if (!e.dataTransfer.files) return;
        await handleImages(e.dataTransfer.files);
        const nonImages = Array.from(e.dataTransfer.files).filter(
          (f) => !f.type.startsWith("image/")
        );
        if (nonImages.length > 0) await handleDocuments(nonImages);
      }}
      onPaste={async (e) => {
        const items = e.clipboardData?.items;
        if (!items) return;
        const imgs: File[] = [];
        for (let i = 0; i < items.length; i++) {
          if (items[i].type.startsWith("image/")) {
            const f = items[i].getAsFile();
            if (f) imgs.push(f);
          }
        }
        if (imgs.length > 0) {
          e.preventDefault();
          await handleImages(imgs);
        }
      }}
      className={`space-y-3 rounded-xl border p-3 transition-colors ${
        dragging ? "border-primary bg-primary/5" : "border-border bg-card/50"
      }`}
    >
      {/* Attachment Tray */}
      {(images.length > 0 || newDocs.length > 0 || selectedDocIds.length > 0) && (
        <div className="flex flex-wrap gap-2">
          {images.map((img, idx) => (
            <span
              key={`${img.contentHash}-${idx}`}
              className="inline-flex items-center gap-1.5 rounded-md border border-border bg-background px-2 py-1 text-xs"
            >
              <ImagePlus className="size-3.5 text-primary" />
              <span className="max-w-[140px] truncate">{img.fileName}</span>
              <button
                type="button"
                aria-label={`Hapus ${img.fileName}`}
                onClick={() => setImages((p) => p.filter((_, i) => i !== idx))}
              >
                <X className="size-3 text-muted-foreground" />
              </button>
            </span>
          ))}
          {newDocs.map((doc, idx) => (
            <span
              key={`${doc.fileName}-${idx}`}
              className="inline-flex items-center gap-1.5 rounded-md border border-border bg-background px-2 py-1 text-xs"
            >
              <FileText className="size-3.5 text-primary" />
              <span className="max-w-[140px] truncate">{doc.fileName}</span>
              <button
                type="button"
                aria-label={`Hapus ${doc.fileName}`}
                onClick={() => setNewDocs((p) => p.filter((_, i) => i !== idx))}
              >
                <X className="size-3 text-muted-foreground" />
              </button>
            </span>
          ))}
          {selectedDocIds.map((docId) => {
            const doc = existingDocuments.find((d) => d.id === docId);
            return (
              <span
                key={docId}
                className="inline-flex items-center gap-1.5 rounded-md border border-primary/40 bg-primary/5 px-2 py-1 text-xs"
              >
                <FileText className="size-3.5 text-primary" />
                <span className="max-w-[140px] truncate">
                  {doc?.fileName ?? "Dokumen"}
                </span>
                <button
                  type="button"
                  aria-label="Hapus referensi dokumen"
                  onClick={() =>
                    setSelectedDocIds((p) => p.filter((id) => id !== docId))
                  }
                >
                  <X className="size-3 text-muted-foreground" />
                </button>
              </span>
            );
          })}
        </div>
      )}

      {/* Main Prompt Input */}
      <div className="flex flex-col gap-2 sm:flex-row">
        <Input
          value={prompt}
          onChange={(e) => setPrompt(e.target.value)}
          placeholder="Tanya JAWIR, tempel gambar, lampirkan dokumen, atau ucapkan perintah..."
          className="min-h-11 flex-1"
          disabled={sending}
        />
        <Button
          type="submit"
          disabled={!prompt.trim() || sending}
          className="min-h-11 gap-2"
        >
          <Send className="size-4" />
          {sending ? "Memproses..." : "Kirim"}
        </Button>
      </div>

      {/* Modality & Agent Controls */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-1.5">
          <Button
            type="button"
            variant={listening ? "destructive" : "outline"}
            size="sm"
            className="min-h-10 gap-1.5 text-xs"
            onClick={handleToggleMic}
          >
            {listening ? <MicOff className="size-3.5" /> : <Mic className="size-3.5" />}
            {listening ? "Stop Suara" : "Suara"}
          </Button>
          <Button
            type="button"
            variant="outline"
            size="sm"
            className="min-h-10 gap-1.5 text-xs"
            onClick={() => imgInputRef.current?.click()}
          >
            <ImagePlus className="size-3.5" />
            Gambar
          </Button>
          <Button
            type="button"
            variant="outline"
            size="sm"
            className="min-h-10 gap-1.5 text-xs"
            onClick={() => docInputRef.current?.click()}
          >
            <FileText className="size-3.5" />
            Dokumen
          </Button>
          {latestAssistantContent && (
            <Button
              type="button"
              variant="outline"
              size="sm"
              className="min-h-10 gap-1.5 text-xs"
              onClick={handleSpeakLatest}
            >
              {speaking ? (
                <VolumeX className="size-3.5" />
              ) : (
                <Volume2 className="size-3.5" />
              )}
              {speaking ? "Hentikan" : "Bacakan"}
            </Button>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {existingDocuments.length > 0 && (
            <select
              aria-label="Pilih dokumen tersimpan"
              value=""
              onChange={(e) => {
                const id = e.target.value;
                if (id && !selectedDocIds.includes(id) && selectedDocIds.length < 3) {
                  setSelectedDocIds((p) => [...p, id]);
                }
              }}
              className="min-h-9 rounded-md border border-border bg-background px-2 text-xs"
            >
              <option value="">+ Dokumen Tersimpan</option>
              {existingDocuments.map((d) => (
                <option key={d.id} value={d.id}>
                  {d.fileName} ({d.chunkCount} bagian)
                </option>
              ))}
            </select>
          )}

          <select
            aria-label="Pilih agen"
            value={manualAgentId}
            onChange={(e) => setManualAgentId(e.target.value)}
            className="min-h-9 rounded-md border border-border bg-background px-2 text-xs"
          >
            <option value="auto">Agen: Otomatis</option>
            <option value="creative_agent">Agen Kreatif</option>
            <option value="coding_agent">Agen Pengembangan</option>
            <option value="analyst_agent">Agen Analisis</option>
            <option value="research_agent">Agen Riset</option>
            <option value="planning_agent">Agen Perencanaan</option>
            <option value="memory_agent">Agen Ingatan</option>
          </select>
        </div>
      </div>

      <input
        ref={imgInputRef}
        type="file"
        accept="image/jpeg,image/png,image/webp"
        multiple
        className="hidden"
        onChange={(e) => {
          if (e.target.files) void handleImages(e.target.files);
          e.target.value = "";
        }}
      />
      <input
        ref={docInputRef}
        type="file"
        accept=".pdf,.docx,.xlsx,.txt,.md,.csv,.tsv,.json,application/pdf,application/vnd.openxmlformats-officedocument.wordprocessingml.document,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet,text/plain,text/markdown,text/csv,application/json"
        multiple
        className="hidden"
        onChange={(e) => {
          if (e.target.files) void handleDocuments(e.target.files);
          e.target.value = "";
        }}
      />
    </form>
  );
}
