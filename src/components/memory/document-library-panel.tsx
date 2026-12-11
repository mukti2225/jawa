"use client";

import * as React from "react";
import {
  FileSpreadsheet,
  FileText,
  Lock,
  Search,
  Trash2,
  Unlock,
  Upload,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { EmptyState } from "@/components/shared/empty-state";
import { detectDocumentKind } from "@/core/documents/pure";
import type { DocumentSpreadsheetSummary } from "@/db/schema";
import {
  deleteDocumentAction,
  toggleDocumentAiPermissionAction,
  uploadBinaryDocumentAction,
  uploadDocumentAction,
} from "@/lib/workspace/document-actions";

export interface DocumentLibraryItem {
  id: string;
  fileName: string;
  documentKind: string;
  sizeBytes: number;
  chunkCount: number;
  status: string;
  aiProcessingAllowed: boolean;
  retentionPolicy: string;
  spreadsheetSummary: DocumentSpreadsheetSummary | null;
  createdAt: string;
}

interface DocumentLibraryPanelProps {
  documents: DocumentLibraryItem[];
}

export function DocumentLibraryPanel({ documents }: DocumentLibraryPanelProps) {
  const [query, setQuery] = React.useState("");
  const [kindFilter, setKindFilter] = React.useState("all");
  const [uploading, setUploading] = React.useState(false);
  const [busyId, setBusyId] = React.useState<string | null>(null);
  const [feedback, setFeedback] = React.useState<string | null>(null);
  const fileRef = React.useRef<HTMLInputElement | null>(null);

  const filtered = React.useMemo(() => {
    const q = query.trim().toLowerCase();
    return documents.filter((d) => {
      const matchKind = kindFilter === "all" || d.documentKind === kindFilter;
      const matchQuery = !q || d.fileName.toLowerCase().includes(q);
      return matchKind && matchQuery;
    });
  }, [documents, query, kindFilter]);

  const handleUpload = async (file: File) => {
    const kindRes = detectDocumentKind(file.name, file.type);
    if (!kindRes.valid || !kindRes.kind) {
      setFeedback(kindRes.reason ?? "Format dokumen tidak didukung.");
      return;
    }

    setUploading(true);
    setFeedback(null);

    try {
      if (
        kindRes.kind === "pdf" ||
        kindRes.kind === "docx" ||
        kindRes.kind === "xlsx"
      ) {
        const base64Data = await new Promise<string>((resolve, reject) => {
          const reader = new FileReader();
          reader.onload = () => resolve(String(reader.result));
          reader.onerror = () => reject(new Error("Gagal membaca berkas biner."));
          reader.readAsDataURL(file);
        });
        const res = await uploadBinaryDocumentAction({
          fileName: file.name,
          mimeType: file.type,
          sizeBytes: file.size,
          base64Data,
        });
        if (!res.ok) {
          setFeedback(res.error);
        } else {
          const warn = res.document.warnings.join(" ");
          setFeedback(
            `Dokumen "${res.document.fileName}" diproses (${res.document.chunkCount} bagian).${warn ? ` ${warn}` : ""}`
          );
        }
      } else {
        const textContent = await file.text();
        const res = await uploadDocumentAction({
          fileName: file.name,
          mimeType: file.type || "text/plain",
          sizeBytes: file.size,
          textContent,
        });
        if (!res.ok) {
          setFeedback(res.error);
        } else {
          setFeedback(
            `Dokumen "${res.document.fileName}" diproses (${res.document.chunkCount} bagian).`
          );
        }
      }
    } finally {
      setUploading(false);
    }
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-border/70 bg-card/40 p-4">
        <div>
          <h2 className="text-sm font-semibold">Pustaka Dokumen</h2>
          <p className="text-xs text-muted-foreground">
            Mendukung PDF, DOCX, XLSX, CSV, TSV, TXT, MD, dan JSON. File asli tidak disimpan permanen; hanya metadata dan potongan teks terizinkan yang diindeks.
          </p>
        </div>
        <Button
          type="button"
          size="sm"
          disabled={uploading}
          onClick={() => fileRef.current?.click()}
          className="min-h-11 gap-2 sm:min-h-9"
        >
          <Upload className="size-4" />
          {uploading ? "Memproses..." : "Unggah Dokumen"}
        </Button>
        <input
          ref={fileRef}
          type="file"
          accept=".pdf,.docx,.xlsx,.csv,.tsv,.txt,.md,.json"
          className="hidden"
          onChange={(e) => {
            const f = e.target.files?.[0];
            if (f) void handleUpload(f);
            e.target.value = "";
          }}
        />
      </div>

      {feedback && (
        <div className="rounded-lg border border-border bg-muted/40 px-4 py-2.5 text-xs">
          {feedback}
        </div>
      )}

      <div className="flex flex-wrap gap-2">
        <div className="relative min-w-[200px] flex-1">
          <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
          <Input
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Cari nama dokumen..."
            className="min-h-11 pl-9"
          />
        </div>
        <select
          aria-label="Filter format dokumen"
          value={kindFilter}
          onChange={(e) => setKindFilter(e.target.value)}
          className="min-h-11 rounded-md border border-border bg-background px-3 text-xs"
        >
          <option value="all">Semua Format</option>
          <option value="pdf">PDF</option>
          <option value="docx">DOCX</option>
          <option value="xlsx">XLSX</option>
          <option value="csv">CSV</option>
          <option value="markdown">Markdown</option>
          <option value="text">TXT</option>
          <option value="json">JSON</option>
        </select>
      </div>

      {filtered.length === 0 ? (
        <EmptyState
          icon={FileText}
          title="Belum ada dokumen di Pustaka Dokumen"
          description="Unggah PDF, DOCX, XLSX, CSV, Markdown, TXT, atau JSON untuk diindeks secara aman."
        />
      ) : (
        <div className="divide-y divide-border rounded-lg border border-border">
          {filtered.map((doc) => (
            <div
              key={doc.id}
              className="flex flex-col justify-between gap-3 p-4 sm:flex-row sm:items-center"
            >
              <div className="min-w-0 space-y-1">
                <div className="flex flex-wrap items-center gap-2">
                  {doc.documentKind === "xlsx" || doc.documentKind === "csv" ? (
                    <FileSpreadsheet className="size-4 text-primary" />
                  ) : (
                    <FileText className="size-4 text-primary" />
                  )}
                  <span className="truncate text-sm font-medium">{doc.fileName}</span>
                  <span className="rounded bg-surface-subtle px-2 py-0.5 font-mono text-[10px] uppercase text-muted-foreground">
                    {doc.documentKind}
                  </span>
                </div>
                <p className="font-mono text-[11px] text-muted-foreground">
                  {doc.chunkCount} bagian · {Math.max(1, Math.round(doc.sizeBytes / 1024))} KB · {doc.createdAt}
                  {doc.spreadsheetSummary
                    ? ` · ${doc.spreadsheetSummary.rowCount} baris × ${doc.spreadsheetSummary.columnCount} kolom`
                    : ""}
                </p>
              </div>
              <div className="flex shrink-0 items-center gap-1.5">
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  disabled={busyId === doc.id}
                  onClick={async () => {
                    setBusyId(doc.id);
                    await toggleDocumentAiPermissionAction({
                      documentId: doc.id,
                      allowed: !doc.aiProcessingAllowed,
                    });
                    setBusyId(null);
                  }}
                  className="min-h-10 gap-1.5 text-xs"
                >
                  {doc.aiProcessingAllowed ? (
                    <>
                      <Unlock className="size-3.5" />
                      AI Diizinkan
                    </>
                  ) : (
                    <>
                      <Lock className="size-3.5 text-lavender" />
                      AI Dibatasi
                    </>
                  )}
                </Button>
                <Button
                  type="button"
                  size="icon"
                  variant="ghost"
                  disabled={busyId === doc.id}
                  aria-label={`Hapus ${doc.fileName}`}
                  onClick={async () => {
                    setBusyId(doc.id);
                    await deleteDocumentAction({ documentId: doc.id });
                    setBusyId(null);
                    setFeedback(`Dokumen "${doc.fileName}" dan seluruh bagian teksnya dihapus.`);
                  }}
                  className="min-h-10 min-w-10 text-muted-foreground hover:text-destructive"
                >
                  <Trash2 className="size-4" />
                </Button>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
