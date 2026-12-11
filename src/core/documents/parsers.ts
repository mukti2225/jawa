import mammoth from "mammoth";
import readXlsxFile from "read-excel-file/node";
import { extractText } from "unpdf";
import {
  chunkDocumentText,
  parseSpreadsheetRowsSummary,
  sanitizeDocumentExcerpt,
} from "./pure.ts";
import { MAX_CHUNKS_PER_DOCUMENT, MAX_PDF_PAGES, type DocumentChunkDraft } from "./types.ts";
import type { DocumentSpreadsheetSummary } from "@/db/schema";

export interface ParsedBinaryDocumentResult {
  chunks: DocumentChunkDraft[];
  pageCount?: number;
  isScannedPdf?: boolean;
  spreadsheetSummary?: DocumentSpreadsheetSummary | null;
  warnings: string[];
}

export async function parsePdfBuffer(
  buffer: Buffer
): Promise<ParsedBinaryDocumentResult> {
  const warnings: string[] = [];
  let extracted: { totalPages: number; text: string[] };

  try {
    extracted = await extractText(new Uint8Array(buffer), { mergePages: false });
  } catch (err) {
    const msg = err instanceof Error ? err.message : "";
    if (/password|encrypted/i.test(msg)) {
      throw new Error(
        "PDF terproteksi password tidak dapat diproses. Buka proteksi PDF terlebih dahulu."
      );
    }
    throw new Error("File PDF rusak atau tidak dapat dibaca.");
  }

  const totalPages = extracted.totalPages ?? extracted.text.length;
  const pagesToProcess = extracted.text.slice(0, MAX_PDF_PAGES);
  if (totalPages > MAX_PDF_PAGES) {
    warnings.push(
      `PDF memiliki ${totalPages} halaman; hanya ${MAX_PDF_PAGES} halaman pertama yang diproses sesuai batas aman.`
    );
  }

  const chunks: DocumentChunkDraft[] = [];
  let nonEmptyChars = 0;

  pagesToProcess.forEach((pageText, idx) => {
    const clean = sanitizeDocumentExcerpt(pageText.replace(/\s+/g, " ").trim());
    nonEmptyChars += clean.length;
    if (!clean) return;
    for (
      let offset = 0;
      offset < clean.length && chunks.length < MAX_CHUNKS_PER_DOCUMENT;
      offset += 900
    ) {
      const part = clean.slice(offset, offset + 900);
      chunks.push({
        chunkIndex: chunks.length,
        sectionLabel: `Halaman ${idx + 1}`,
        content: part,
        tokenEstimate: Math.ceil(part.length / 4),
      });
    }
  });

  const isScannedPdf = totalPages > 0 && nonEmptyChars < 40;
  if (isScannedPdf) {
    warnings.push(
      "PDF terdeteksi sebagai hasil scan/gambar dengan teks sangat minim. Gunakan Mode Analisis Visual untuk membaca halaman sebagai gambar."
    );
  }

  return {
    chunks,
    pageCount: totalPages,
    isScannedPdf,
    warnings,
  };
}

export async function parseDocxBuffer(
  buffer: Buffer
): Promise<ParsedBinaryDocumentResult> {
  const warnings: string[] = [];
  let rawText = "";
  try {
    const res = await mammoth.extractRawText({ buffer });
    rawText = res.value ?? "";
  } catch {
    throw new Error("File DOCX rusak atau tidak dapat dibaca.");
  }

  if (!rawText.trim()) {
    warnings.push("Dokumen Word tidak memiliki teks yang dapat diekstrak.");
    return { chunks: [], warnings };
  }

  const chunks = chunkDocumentText(rawText, "text", 900);
  return { chunks, warnings };
}

export async function parseXlsxBuffer(
  buffer: Buffer
): Promise<ParsedBinaryDocumentResult> {
  const warnings: string[] = [];
  let sheets: Awaited<ReturnType<typeof readXlsxFile>> = [];
  try {
    sheets = await readXlsxFile(buffer);
  } catch {
    throw new Error("File XLSX rusak, terproteksi, atau tidak valid.");
  }

  if (sheets.length === 0) {
    throw new Error("Workbook XLSX tidak memiliki worksheet.");
  }

  const primary = sheets[0];
  const targetSheet = primary.sheet;
  if (sheets.length > 1) {
    warnings.push(
      `Workbook memiliki ${sheets.length} sheet; sheet utama "${targetSheet}" diproses terlebih dahulu.`
    );
  }

  const rows = primary.data;
  const spreadsheetSummary = parseSpreadsheetRowsSummary(rows);
  const chunks: DocumentChunkDraft[] = [];

  const headerLine = (rows[0] ?? []).map((c) => String(c ?? "")).join(" | ");
  const batchSize = 20;
  for (
    let i = 1;
    i < rows.length && chunks.length < MAX_CHUNKS_PER_DOCUMENT;
    i += batchSize
  ) {
    const slice = rows.slice(i, i + batchSize);
    const body = slice
      .map((r) => r.map((c) => String(c ?? "")).join(" | "))
      .join("\n");
    const content = sanitizeDocumentExcerpt(`${headerLine}\n${body}`).slice(0, 900);
    chunks.push({
      chunkIndex: chunks.length,
      sectionLabel: `Sheet "${targetSheet}" · Baris ${i + 1}–${i + slice.length}`,
      content,
      tokenEstimate: Math.ceil(content.length / 4),
    });
  }

  return {
    chunks,
    spreadsheetSummary,
    warnings,
  };
}
