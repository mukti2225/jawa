/**
 * Phase 10B — Visual Intelligence System types and constants.
 */

export const VISUAL_ANALYSIS_MODES = [
  "general_image_analysis",
  "design_review",
  "ui_ux_review",
  "screenshot_troubleshooting",
  "text_extraction",
  "visual_comparison",
] as const;

export type VisualAnalysisMode = (typeof VISUAL_ANALYSIS_MODES)[number];

export const VISUAL_MODE_LABELS: Record<VisualAnalysisMode, string> = {
  general_image_analysis: "Analisis Gambar Umum",
  design_review: "Review Desain & Brand",
  ui_ux_review: "Review UI/UX",
  screenshot_troubleshooting: "Troubleshooting Screenshot",
  text_extraction: "Ekstraksi Teks (OCR)",
  visual_comparison: "Perbandingan Visual (2–3 Gambar)",
};

export const ALLOWED_IMAGE_MIME_TYPES = [
  "image/jpeg",
  "image/png",
  "image/webp",
] as const;

export type AllowedImageMimeType = (typeof ALLOWED_IMAGE_MIME_TYPES)[number];

export const MAX_IMAGES_PER_REQUEST = 3;
export const MAX_IMAGE_BYTES_BEFORE_PROCESSING = 5 * 1024 * 1024; // 5 MB
export const MAX_PROCESSED_IMAGE_BYTES = 2 * 1024 * 1024; // 2 MB after client compression
export const MAX_IMAGE_DIMENSION = 8192;
export const MAX_TOTAL_PIXELS = 25_000_000;
export const DEFAULT_TARGET_LONG_SIDE_PX = 2048;

export interface ProcessedImageAttachmentInput {
  fileName: string;
  mimeType: AllowedImageMimeType;
  width: number;
  height: number;
  sizeBytes: number;
  contentHash: string;
  redacted: boolean;
  dataUrl: string;
}
