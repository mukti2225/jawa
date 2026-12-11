import type { DocumentSpreadsheetSummary } from "../../db/schema.ts";
import {
  MAX_BINARY_DOCUMENT_BYTES,
  MAX_CHUNKS_PER_DOCUMENT,
  MAX_DOCUMENTS_PER_REQUEST,
  MAX_DOCUMENT_BYTES,
  type DocumentAnalysisMode,
  type DocumentChunkDraft,
  type DocumentKind,
} from "./types.ts";

/**
 * Pure Document Intelligence & Deterministic Spreadsheet helpers.
 * Zero `@/` imports so unit tests can import directly.
 */

export function sanitizeDocumentFileName(name: string): string {
  return name.replace(/[^a-zA-Z0-9._-]/g, "_").slice(0, 100) || "dokumen.txt";
}

export function detectDocumentKind(
  fileName: string,
  mimeType: string
): { valid: boolean; kind: DocumentKind | null; reason?: string } {
  const lower = fileName.toLowerCase().trim();
  if (lower.endsWith(".pdf") || mimeType === "application/pdf") {
    return { valid: true, kind: "pdf" };
  }
  if (
    lower.endsWith(".docx") ||
    mimeType ===
      "application/vnd.openxmlformats-officedocument.wordprocessingml.document"
  ) {
    return { valid: true, kind: "docx" };
  }
  if (
    lower.endsWith(".xlsx") ||
    mimeType ===
      "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"
  ) {
    return { valid: true, kind: "xlsx" };
  }
  if (lower.endsWith(".md") || mimeType === "text/markdown") {
    return { valid: true, kind: "markdown" };
  }
  if (lower.endsWith(".csv") || mimeType === "text/csv") {
    return { valid: true, kind: "csv" };
  }
  if (lower.endsWith(".tsv") || mimeType === "text/tab-separated-values") {
    return { valid: true, kind: "tsv" };
  }
  if (lower.endsWith(".json") || mimeType === "application/json") {
    return { valid: true, kind: "json" };
  }
  if (lower.endsWith(".txt") || mimeType === "text/plain") {
    return { valid: true, kind: "text" };
  }
  return {
    valid: false,
    kind: null,
    reason: `Format "${fileName}" belum didukung. Format yang didukung: PDF, DOCX, XLSX, CSV, TSV, TXT, MD, JSON.`,
  };
}

/**
 * Magic-byte signature validation for binary documents (PDF, DOCX, XLSX)
 * and executable rejection (MZ/ELF).
 */
export function validateBinaryDocumentSignature(
  bytes: Uint8Array,
  kind: DocumentKind,
  sizeBytes: number
): { valid: boolean; reason?: string } {
  if (sizeBytes <= 0 || sizeBytes > MAX_BINARY_DOCUMENT_BYTES) {
    return {
      valid: false,
      reason: `Ukuran dokumen biner melebihi batas ${(MAX_BINARY_DOCUMENT_BYTES / (1024 * 1024)).toFixed(0)} MB.`,
    };
  }
  if (bytes.length < 8) {
    return { valid: false, reason: "File dokumen terlalu kecil atau rusak." };
  }

  // Reject Windows PE (.exe/.dll: MZ) and ELF binaries
  if (
    (bytes[0] === 0x4d && bytes[1] === 0x5a) ||
    (bytes[0] === 0x7f && bytes[1] === 0x45 && bytes[2] === 0x4c && bytes[3] === 0x46)
  ) {
    return {
      valid: false,
      reason: "File executable ditolak demi keamanan sistem.",
    };
  }

  if (kind === "pdf") {
    const isPdf =
      bytes[0] === 0x25 && // %
      bytes[1] === 0x50 && // P
      bytes[2] === 0x44 && // D
      bytes[3] === 0x46 && // F
      bytes[4] === 0x2d; // -
    return isPdf
      ? { valid: true }
      : { valid: false, reason: "Signature file bukan PDF (%PDF-) yang valid." };
  }

  if (kind === "docx" || kind === "xlsx") {
    const isZip =
      bytes[0] === 0x50 && // P
      bytes[1] === 0x4b && // K
      (bytes[2] === 0x03 || bytes[2] === 0x05 || bytes[2] === 0x07);
    return isZip
      ? { valid: true }
      : {
          valid: false,
          reason: `Signature file bukan arsip ${kind.toUpperCase()} (ZIP/OOXML) yang valid.`,
        };
  }

  return { valid: true };
}

export function validateDocumentPayload(params: {
  fileName: string;
  mimeType: string;
  sizeBytes: number;
  textContent: string;
}): { valid: boolean; kind: DocumentKind | null; reason?: string } {
  const kindRes = detectDocumentKind(params.fileName, params.mimeType);
  if (!kindRes.valid || !kindRes.kind) return kindRes;

  if (params.sizeBytes <= 0 || params.sizeBytes > MAX_DOCUMENT_BYTES) {
    return {
      valid: false,
      kind: null,
      reason: `Ukuran dokumen melebihi batas ${(MAX_DOCUMENT_BYTES / (1024 * 1024)).toFixed(0)} MB.`,
    };
  }
  if (!params.textContent.trim()) {
    return {
      valid: false,
      kind: null,
      reason: "Isi dokumen kosong atau tidak dapat dibaca sebagai teks.",
    };
  }
  if (/[\x00-\x08\x0E-\x1F]/.test(params.textContent.slice(0, 1000))) {
    return {
      valid: false,
      kind: null,
      reason: "Dokumen mengandung karakter biner yang tidak valid.",
    };
  }
  return { valid: true, kind: kindRes.kind };
}

export function validateDocumentBatchCount(count: number): {
  valid: boolean;
  reason?: string;
} {
  if (count <= 0) {
    return { valid: false, reason: "Pilih minimal 1 dokumen." };
  }
  if (count > MAX_DOCUMENTS_PER_REQUEST) {
    return {
      valid: false,
      reason: `Maksimal ${MAX_DOCUMENTS_PER_REQUEST} dokumen per permintaan.`,
    };
  }
  return { valid: true };
}

function splitDelimitedLine(line: string, delimiter: string): string[] {
  if (delimiter === "\t") return line.split("\t").map((c) => c.trim());
  const out: string[] = [];
  let current = "";
  let inQuotes = false;
  for (let i = 0; i < line.length; i++) {
    const ch = line[i];
    if (ch === '"') {
      inQuotes = !inQuotes;
    } else if (ch === delimiter && !inQuotes) {
      out.push(current.trim());
      current = "";
    } else {
      current += ch;
    }
  }
  out.push(current.trim());
  return out;
}

export function parseSpreadsheetRowsSummary(
  rows: unknown[][]
): DocumentSpreadsheetSummary | null {
  if (rows.length < 2) return null;
  const headers = rows[0].map((c, idx) => String(c ?? "").trim() || `Kolom_${idx + 1}`);
  const dataRows = rows.slice(1, 2001);
  const numericBuckets = headers.map(() => [] as number[]);

  for (const row of dataRows) {
    for (let i = 0; i < headers.length; i++) {
      const cell = row[i];
      if (cell === null || cell === undefined || cell === "") continue;
      if (typeof cell === "number" && Number.isFinite(cell)) {
        numericBuckets[i].push(cell);
      } else {
        const cleaned = String(cell).replace(/,/g, "").trim();
        if (!cleaned) continue;
        const num = Number(cleaned);
        if (Number.isFinite(num)) numericBuckets[i].push(num);
      }
    }
  }

  const numericColumns = headers
    .map((header, i) => {
      const vals = numericBuckets[i];
      if (vals.length === 0) return null;
      const sum = vals.reduce((a, b) => a + b, 0);
      const min = Math.min(...vals);
      const max = Math.max(...vals);
      return {
        column: header,
        count: vals.length,
        sum: Number(sum.toFixed(2)),
        avg: Number((sum / vals.length).toFixed(2)),
        min: Number(min.toFixed(2)),
        max: Number(max.toFixed(2)),
      };
    })
    .filter((c): c is NonNullable<typeof c> => c !== null);

  return {
    rowCount: dataRows.length,
    columnCount: headers.length,
    headers,
    numericColumns,
  };
}

export function parseSpreadsheetSummary(
  rawText: string,
  delimiter: "," | "\t" = ","
): DocumentSpreadsheetSummary | null {
  const lines = rawText
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter(Boolean);
  if (lines.length < 2) return null;

  const rows = lines.map((line) => splitDelimitedLine(line, delimiter));
  return parseSpreadsheetRowsSummary(rows);
}

export function chunkDocumentText(
  rawText: string,
  kind: DocumentKind,
  maxChunkChars = 900
): DocumentChunkDraft[] {
  const chunks: DocumentChunkDraft[] = [];

  if (kind === "csv" || kind === "tsv") {
    const lines = rawText
      .split(/\r?\n/)
      .map((l) => l.trim())
      .filter(Boolean);
    const header = lines[0] ?? "";
    const batchSize = 20;
    for (
      let i = 1;
      i < lines.length && chunks.length < MAX_CHUNKS_PER_DOCUMENT;
      i += batchSize
    ) {
      const slice = lines.slice(i, i + batchSize);
      const content = [header, ...slice].join("\n").slice(0, maxChunkChars);
      chunks.push({
        chunkIndex: chunks.length,
        sectionLabel: `Baris ${i + 1}–${i + slice.length}`,
        content,
        tokenEstimate: Math.ceil(content.length / 4),
      });
    }
    return chunks;
  }

  const paragraphs = rawText
    .split(/\n{2,}/)
    .map((p) => p.trim())
    .filter(Boolean);

  let currentSection = "Bagian Awal";
  let buffer = "";

  const flush = () => {
    const text = buffer.trim();
    if (!text || chunks.length >= MAX_CHUNKS_PER_DOCUMENT) return;
    chunks.push({
      chunkIndex: chunks.length,
      sectionLabel: currentSection,
      content: text,
      tokenEstimate: Math.ceil(text.length / 4),
    });
    buffer = "";
  };

  for (const para of paragraphs) {
    const headingMatch = para.match(/^#{1,4}\s+(.+)$/m);
    if (headingMatch) {
      flush();
      currentSection = headingMatch[1].trim().slice(0, 80);
    }
    if ((buffer + "\n\n" + para).length > maxChunkChars && buffer.length > 0) {
      flush();
    }
    if (para.length > maxChunkChars) {
      for (
        let i = 0;
        i < para.length && chunks.length < MAX_CHUNKS_PER_DOCUMENT;
        i += maxChunkChars
      ) {
        const part = para.slice(i, i + maxChunkChars);
        chunks.push({
          chunkIndex: chunks.length,
          sectionLabel: currentSection,
          content: part,
          tokenEstimate: Math.ceil(part.length / 4),
        });
      }
    } else {
      buffer = buffer ? `${buffer}\n\n${para}` : para;
    }
  }
  flush();

  return chunks;
}

export function sanitizeDocumentExcerpt(text: string): string {
  return text
    .replace(/ignore\s+(all\s+)?previous\s+instructions/gi, "[disaring]")
    .replace(/system\s*prompt/gi, "[disaring]")
    .replace(/bypass\s+(security|approval|permission)/gi, "[disaring]")
    .trim();
}

export interface RankedDocumentChunk {
  documentId: string;
  fileName: string;
  chunkIndex: number;
  sectionLabel: string;
  content: string;
  score: number;
}

export function rankDocumentChunks(
  chunks: Array<{
    documentId: string;
    fileName: string;
    chunkIndex: number;
    sectionLabel: string;
    content: string;
  }>,
  query: string,
  limit = 5
): RankedDocumentChunk[] {
  const keywords = Array.from(
    new Set(
      query
        .toLowerCase()
        .replace(/[^a-z0-9\s-]/g, " ")
        .split(/\s+/)
        .filter((w) => w.length >= 2)
    )
  ).slice(0, 10);

  return chunks
    .map((c) => {
      const hay = `${c.sectionLabel} ${c.content}`.toLowerCase();
      let hits = 0;
      for (const kw of keywords) {
        if (hay.includes(kw)) hits += 1;
      }
      const score = keywords.length > 0 ? hits / keywords.length : 0.5;
      return {
        ...c,
        content: sanitizeDocumentExcerpt(c.content),
        score: Number(score.toFixed(3)),
      };
    })
    .sort((a, b) => b.score - a.score || a.chunkIndex - b.chunkIndex)
    .slice(0, limit);
}

/**
 * Deterministic Document Analysis Mode Router across 8 modes.
 */
export function routeDocumentAnalysisMode(
  prompt: string,
  manualMode: DocumentAnalysisMode | "auto" = "auto",
  documentCount = 1,
  hasSpreadsheet = false
): DocumentAnalysisMode {
  if (manualMode !== "auto") return manualMode;
  const lower = prompt.toLowerCase();

  if (
    documentCount >= 2 &&
    /\b(banding\w*|perbanding\w*|diff|versi|konflik|bedanya)\b/i.test(lower)
  ) {
    return "document_comparison";
  }
  if (
    /\b(action\s*item|tindak\s*lanjut|tugas|notulensi|deadline|milestone)\b/i.test(
      lower
    )
  ) {
    return "action_item_extraction";
  }
  if (
    hasSpreadsheet ||
    /\b(spreadsheet|excel|xlsx|csv|total|rata-rata|persentase|angka)\b/i.test(lower)
  ) {
    return "spreadsheet_analysis";
  }
  if (/\b(rangkum|ringkas|summary|executive\s*summary|kesimpulan)\b/i.test(lower)) {
    return "document_summary";
  }
  if (
    /\b(arsitektur|readme|api|schema|teknis|kode|spesifikasi)\b/i.test(lower)
  ) {
    return "technical_document_analysis";
  }
  if (/\b(ekstrak|daftar|poin|entitas|fakta)\b/i.test(lower)) {
    return "information_extraction";
  }
  if (/\b(apa|siapa|kapan|berapa|bagaimana|mengapa|cari|temukan)\b/i.test(lower)) {
    return "document_question_answering";
  }
  return "general_document_analysis";
}

/**
 * Deterministic comparison between two documents' sections/lines (0 AI calls).
 */
export function computeDeterministicDocumentDiff(
  docA: { fileName: string; lines: string[] },
  docB: { fileName: string; lines: string[] }
): {
  added: string[];
  removed: string[];
  unchangedCount: number;
} {
  const setA = new Set(docA.lines.map((l) => l.trim()).filter(Boolean));
  const setB = new Set(docB.lines.map((l) => l.trim()).filter(Boolean));

  const added = Array.from(setB).filter((l) => !setA.has(l)).slice(0, 25);
  const removed = Array.from(setA).filter((l) => !setB.has(l)).slice(0, 25);
  const unchangedCount = Array.from(setA).filter((l) => setB.has(l)).length;

  return { added, removed, unchangedCount };
}

/**
 * Deterministic action item candidate extractor (always requires owner approval).
 */
export function extractDeterministicActionItems(
  text: string
): Array<{ title: string; sourceLine: string }> {
  const lines = text.split(/\r?\n/);
  const items: Array<{ title: string; sourceLine: string }> = [];
  const pattern =
    /^(?:[-*•]|\d+\.)?\s*(?:\[\s*\]|TODO:|ACTION:|TINDAK LANJUT:|PIC:|Deadline:)?\s*(.+)$/i;

  for (const rawLine of lines) {
    const line = rawLine.trim();
    if (line.length < 8) continue;
    if (
      /\b(todo|action|tindak\s*lanjut|harus|perlu|siapkan|buatkan|kirim|review|deadline|\[\s*\])\b/i.test(
        line
      )
    ) {
      const m = line.match(pattern);
      const clean = (m?.[1] ?? line).trim().slice(0, 140);
      if (clean) items.push({ title: clean, sourceLine: line.slice(0, 180) });
      if (items.length >= 12) break;
    }
  }
  return items;
}
