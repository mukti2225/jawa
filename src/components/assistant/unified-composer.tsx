"use client";

import * as React from "react";
import {
  Camera,
  FileText,
  Globe,
  ImagePlus,
  Mic,
  MicOff,
  Plus,
  Send,
  SlidersHorizontal,
  Square,
  Volume2,
  VolumeX,
  X,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
} from "@/components/ui/sheet";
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
  conversationId?: string;
  projects?: Array<{ id: string; name: string; status: string }>;
  initialProjectId?: string | null;
  voiceSettings: VoiceSettingsConfig;
  existingDocuments: ExistingDocumentOption[];
  latestAssistantContent?: string;
  onSendingChange?: (sending: boolean, statusLabel: string | null) => void;
  onSuccessFeedback?: (message: string) => void;
  onErrorFeedback?: (message: string) => void;
}

export function UnifiedComposer({
  conversationId,
  projects = [],
  initialProjectId = null,
  voiceSettings,
  existingDocuments,
  latestAssistantContent,
  onSendingChange,
  onSuccessFeedback,
  onErrorFeedback,
}: UnifiedComposerProps) {
  const [prompt, setPrompt] = React.useState("");
  const [hasVoiceTranscript, setHasVoiceTranscript] = React.useState(false);
  const [images, setImages] = React.useState<ProcessedImageAttachmentInput[]>([]);
  const [newDocs, setNewDocs] = React.useState<NewDocumentAttachment[]>([]);
  const [selectedDocIds, setSelectedDocIds] = React.useState<string[]>([]);
  const [manualAgentId, setManualAgentId] = React.useState<string>("auto");
  const [selectedProjectId, setSelectedProjectId] = React.useState<string>(
    initialProjectId ?? ""
  );
  const [executionModePreference, setExecutionModePreference] = React.useState<
    "auto" | "quick" | "deep" | "agent"
  >("auto");
  const [searchPreference, setSearchPreference] = React.useState<
    "auto" | "on" | "off"
  >("auto");
  const [sending, setSending] = React.useState(false);
  const [showToolsTray, setShowToolsTray] = React.useState(false);
  const [listening, setListening] = React.useState(false);
  const [speaking, setSpeaking] = React.useState(false);
  const [dragging, setDragging] = React.useState(false);

  const textareaRef = React.useRef<HTMLTextAreaElement | null>(null);
  const imgInputRef = React.useRef<HTMLInputElement | null>(null);
  const cameraInputRef = React.useRef<HTMLInputElement | null>(null);
  const docInputRef = React.useRef<HTMLInputElement | null>(null);
  const captureRef = React.useRef<ActiveVoiceCaptureSession | null>(null);
  const cancelledRef = React.useRef(false);

  React.useEffect(() => {
    const el = textareaRef.current;
    if (!el) return;
    el.style.height = "auto";
    el.style.height = `${Math.min(el.scrollHeight, 144)}px`;
  }, [prompt]);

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
        onStart: () => {
          setListening(true);
        },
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
    cancelledRef.current = false;
    const hasUrl = /https?:\/\//i.test(prompt);
    const statusLabel =
      images.length > 0
        ? "Menganalisis gambar..."
        : newDocs.length > 0 || selectedDocIds.length > 0
          ? "Membaca dokumen..."
          : searchPreference === "on" || hasUrl
            ? "Mencari informasi..."
            : manualAgentId !== "auto"
              ? "Mengerjakan permintaanmu..."
              : "Menyiapkan jawaban...";
    setSending(true);
    onSendingChange?.(true, statusLabel);
    onErrorFeedback?.("");

    const res = await sendUnifiedMultimodalAction({
      conversationId,
      projectId: selectedProjectId || null,
      prompt: prompt.trim(),
      hasVoiceTranscript,
      manualAgentId,
      executionModePreference,
      searchPreference,
      images,
      newDocuments: newDocs,
      existingDocumentIds: selectedDocIds,
    });

    if (cancelledRef.current) return;
    setSending(false);
    onSendingChange?.(false, null);
    if (!res.ok) {
      onErrorFeedback?.(res.error);
      return;
    }

    setPrompt("");
    setHasVoiceTranscript(false);
    setImages([]);
    setNewDocs([]);
    setSelectedDocIds([]);
    onSuccessFeedback?.("");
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

      {/* Main Prompt Input (4 core controls: + Lampiran, Instruksi, Mikrofon, Kirim) */}
      <div className="flex items-end gap-1.5">
        <Button
          type="button"
          variant={showToolsTray ? "secondary" : "outline"}
          size="icon"
          aria-label="Tambah lampiran atau pengaturan lanjutan"
          aria-expanded={showToolsTray}
          className="min-h-11 min-w-11 shrink-0"
          onClick={() => setShowToolsTray((prev) => !prev)}
          disabled={sending}
        >
          <Plus className="size-4" />
        </Button>

        <textarea
          ref={textareaRef}
          rows={1}
          value={prompt}
          onChange={(e) => setPrompt(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === "Enter" && !e.shiftKey) {
              e.preventDefault();
              if (prompt.trim() && !sending) {
                e.currentTarget.form?.requestSubmit();
              }
            }
          }}
          placeholder="Tanya JAWIR..."
          aria-label="Kolom instruksi JAWIR"
          className="min-h-11 max-h-36 min-w-0 flex-1 resize-none rounded-lg border border-input bg-background px-3 py-2.5 text-[15px] leading-relaxed text-foreground placeholder:text-muted-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:opacity-50"
          disabled={sending}
        />

        <Button
          type="button"
          variant={listening ? "destructive" : "outline"}
          size="icon"
          aria-label={listening ? "Hentikan mikrofon" : "Gunakan mikrofon"}
          className="min-h-11 min-w-11 shrink-0"
          onClick={handleToggleMic}
          disabled={sending}
        >
          {listening ? (
            <MicOff className="size-4" />
          ) : (
            <Mic className="size-4" />
          )}
        </Button>

        {sending ? (
          <Button
            type="button"
            variant="destructive"
            size="icon"
            aria-label="Hentikan respons"
            onClick={() => {
              cancelledRef.current = true;
              setSending(false);
              onSendingChange?.(false, null);
            }}
            className="min-h-11 min-w-11 shrink-0"
          >
            <Square className="size-4" />
          </Button>
        ) : (
          <Button
            type="submit"
            size="icon"
            aria-label="Kirim perintah"
            disabled={!prompt.trim()}
            className="min-h-11 min-w-11 shrink-0"
          >
            <Send className="size-4" />
          </Button>
        )}
      </div>

      {/* Bottom Sheet for Attachments & Advanced Agent Selection */}
      <Sheet open={showToolsTray} onOpenChange={setShowToolsTray}>
        <SheetContent side="bottom" className="pb-safe rounded-t-2xl">
          <SheetHeader className="pb-2">
            <SheetTitle>Tambah Lampiran &amp; Pengaturan</SheetTitle>
            <SheetDescription>
              Pilih gambar, kamera, dokumen, atau atur agen secara manual.
            </SheetDescription>
          </SheetHeader>

          <div className="space-y-4 px-4 pb-5">
            <div className="grid grid-cols-3 gap-2">
              <Button
                type="button"
                variant="outline"
                className="min-h-12 flex-col gap-1 py-2 text-xs"
                onClick={() => {
                  setShowToolsTray(false);
                  imgInputRef.current?.click();
                }}
              >
                <ImagePlus className="size-4" />
                <span>Gambar</span>
              </Button>
              <Button
                type="button"
                variant="outline"
                className="min-h-12 flex-col gap-1 py-2 text-xs"
                onClick={() => {
                  setShowToolsTray(false);
                  cameraInputRef.current?.click();
                }}
              >
                <Camera className="size-4" />
                <span>Kamera</span>
              </Button>
              <Button
                type="button"
                variant="outline"
                className="min-h-12 flex-col gap-1 py-2 text-xs"
                onClick={() => {
                  setShowToolsTray(false);
                  docInputRef.current?.click();
                }}
              >
                <FileText className="size-4" />
                <span>Dokumen</span>
              </Button>
            </div>

            {existingDocuments.length > 0 && (
              <div className="space-y-1.5">
                <label className="text-xs font-medium text-foreground">
                  Dokumen Tersimpan
                </label>
                <select
                  aria-label="Pilih dokumen tersimpan"
                  value=""
                  onChange={(e) => {
                    const id = e.target.value;
                    if (
                      id &&
                      !selectedDocIds.includes(id) &&
                      selectedDocIds.length < 3
                    ) {
                      setSelectedDocIds((p) => [...p, id]);
                      setShowToolsTray(false);
                    }
                  }}
                  className="min-h-11 w-full rounded-md border border-border bg-background px-3 text-sm"
                >
                  <option value="">+ Pilih dokumen dari Ingatan</option>
                  {existingDocuments.map((d) => (
                    <option key={d.id} value={d.id}>
                      {d.fileName} ({d.chunkCount} bagian)
                    </option>
                  ))}
                </select>
              </div>
            )}

            <div className="space-y-1.5">
              <label className="flex items-center gap-1.5 text-xs font-medium text-foreground">
                <Globe className="size-3.5 text-muted-foreground" />
                Pencarian Web &amp; URL Publik
              </label>
              <select
                aria-label="Mode pencarian web"
                value={searchPreference}
                onChange={(e) =>
                  setSearchPreference(e.target.value as "auto" | "on" | "off")
                }
                className="min-h-11 w-full rounded-md border border-border bg-background px-3 text-sm"
              >
                <option value="auto">Web: Otomatis (Saat relevan / ada URL)</option>
                <option value="on">Web: Aktif</option>
                <option value="off">Web: Nonaktif</option>
              </select>
            </div>

            <div className="space-y-1.5">
              <label
                htmlFor="composer-project-select"
                className="flex items-center gap-1.5 text-xs font-medium text-foreground"
              >
                Konteks Proyek
              </label>
              <select
                id="composer-project-select"
                aria-label="Konteks Proyek"
                value={selectedProjectId}
                onChange={(e) => setSelectedProjectId(e.target.value)}
                className="min-h-11 w-full rounded-md border border-border bg-background px-3 text-sm"
              >
                <option value="">Umum (Semua Konteks)</option>
                {projects.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.name} ({p.status})
                  </option>
                ))}
              </select>
            </div>

            <div className="space-y-1.5">
              <label className="flex items-center gap-1.5 text-xs font-medium text-foreground">
                <SlidersHorizontal className="size-3.5 text-muted-foreground" />
                Mode Eksekusi &amp; Agen
              </label>
              <select
                aria-label="Mode eksekusi"
                value={executionModePreference}
                onChange={(e) =>
                  setExecutionModePreference(
                    e.target.value as "auto" | "quick" | "deep" | "agent"
                  )
                }
                className="min-h-11 w-full rounded-md border border-border bg-background px-3 text-sm"
              >
                <option value="auto">Mode: Otomatis (Disarankan)</option>
                <option value="quick">Cepat (Quick Mode)</option>
                <option value="deep">Mendalam (Deep Mode)</option>
                <option value="agent">Agen (Agent Mode)</option>
              </select>
              <select
                aria-label="Pengaturan lanjutan agen"
                value={manualAgentId}
                onChange={(e) => setManualAgentId(e.target.value)}
                className="min-h-11 w-full rounded-md border border-border bg-background px-3 text-sm"
              >
                <option value="auto">Otomatis (Disarankan)</option>
                <option value="creative_agent">Agen Kreatif</option>
                <option value="coding_agent">Agen Pengembangan</option>
                <option value="analyst_agent">Agen Analisis</option>
                <option value="research_agent">Agen Riset</option>
                <option value="planning_agent">Agen Perencanaan</option>
                <option value="memory_agent">Agen Ingatan</option>
              </select>
            </div>

            {latestAssistantContent && (
              <Button
                type="button"
                variant="outline"
                className="min-h-11 w-full gap-2 text-sm"
                onClick={() => {
                  handleSpeakLatest();
                  setShowToolsTray(false);
                }}
              >
                {speaking ? (
                  <VolumeX className="size-4" />
                ) : (
                  <Volume2 className="size-4" />
                )}
                {speaking ? "Hentikan Suara" : "Bacakan Jawaban Terakhir"}
              </Button>
            )}
          </div>
        </SheetContent>
      </Sheet>

      <input
        ref={cameraInputRef}
        type="file"
        accept="image/jpeg,image/png,image/webp"
        capture="environment"
        className="hidden"
        onChange={(e) => {
          if (e.target.files) void handleImages(e.target.files);
          e.target.value = "";
        }}
      />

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
