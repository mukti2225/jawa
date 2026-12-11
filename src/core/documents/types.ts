/**
 * Phase 10C — Document Intelligence & Document RAG types and limits.
 */

export const DOCUMENT_KINDS = [
  "text",
  "markdown",
  "csv",
  "tsv",
  "json",
  "pdf",
  "docx",
  "xlsx",
] as const;

export type DocumentKind = (typeof DOCUMENT_KINDS)[number];

export const ALLOWED_DOCUMENT_EXTENSIONS = [
  ".pdf",
  ".docx",
  ".xlsx",
  ".csv",
  ".tsv",
  ".txt",
  ".md",
  ".json",
] as const;

export const DOCUMENT_ANALYSIS_MODES = [
  "general_document_analysis",
  "document_summary",
  "document_question_answering",
  "information_extraction",
  "document_comparison",
  "spreadsheet_analysis",
  "technical_document_analysis",
  "action_item_extraction",
] as const;

export type DocumentAnalysisMode = (typeof DOCUMENT_ANALYSIS_MODES)[number];

export const DOCUMENT_MODE_LABELS: Record<DocumentAnalysisMode, string> = {
  general_document_analysis: "Analisis Dokumen Umum",
  document_summary: "Ringkasan Dokumen",
  document_question_answering: "Tanya Jawab Dokumen (RAG)",
  information_extraction: "Ekstraksi Informasi Terstruktur",
  document_comparison: "Perbandingan Dokumen",
  spreadsheet_analysis: "Analisis Spreadsheet Deterministik",
  technical_document_analysis: "Analisis Dokumen Teknis",
  action_item_extraction: "Ekstraksi Action Items & Tugas",
};

export const MAX_DOCUMENTS_PER_REQUEST = 3;
export const MAX_DOCUMENT_BYTES = 2 * 1024 * 1024; // 2 MB text document
export const MAX_BINARY_DOCUMENT_BYTES = 4 * 1024 * 1024; // 4 MB PDF/DOCX/XLSX
export const MAX_PDF_PAGES = 30;
export const MAX_CHUNKS_PER_DOCUMENT = 60;

export interface DocumentChunkDraft {
  chunkIndex: number;
  sectionLabel: string;
  content: string;
  tokenEstimate: number;
}

export interface DocumentUploadPayload {
  fileName: string;
  mimeType: string;
  sizeBytes: number;
  textContent: string;
  projectId?: string | null;
  aiProcessingAllowed?: boolean;
}

export interface BinaryDocumentUploadPayload {
  fileName: string;
  mimeType: string;
  sizeBytes: number;
  base64Data: string;
  projectId?: string | null;
  aiProcessingAllowed?: boolean;
}
