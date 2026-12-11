"use client";

import {
  isAllowedImageMimeType,
  sanitizeImageFileName,
  validateImageDimensionsAndSize,
  validateImageSignature,
} from "./pure";
import {
  DEFAULT_TARGET_LONG_SIDE_PX,
  MAX_IMAGE_BYTES_BEFORE_PROCESSING,
  type AllowedImageMimeType,
  type ProcessedImageAttachmentInput,
} from "./types";

async function sha256Hex(buffer: ArrayBuffer): Promise<string> {
  const hashBuffer = await crypto.subtle.digest("SHA-256", buffer);
  return Array.from(new Uint8Array(hashBuffer))
    .map((b) => b.toString(16).padStart(2, "0"))
    .join("");
}

function loadHtmlImage(srcUrl: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error("File gambar rusak atau tidak dapat dibaca."));
    img.src = srcUrl;
  });
}

/**
 * Client-side image validation, proportional resizing, EXIF metadata stripping
 * (via Canvas re-encode), optional top-strip/bottom-strip redaction, and compression.
 */
export async function processImageFileClient(
  file: File,
  options?: {
    targetLongSidePx?: number;
    redactTopBar?: boolean;
  }
): Promise<ProcessedImageAttachmentInput> {
  if (!isAllowedImageMimeType(file.type)) {
    throw new Error(
      `Format "${file.type || "tidak dikenal"}" tidak didukung. Gunakan JPEG, PNG, atau WEBP.`
    );
  }

  if (file.size <= 0 || file.size > MAX_IMAGE_BYTES_BEFORE_PROCESSING) {
    throw new Error("Ukuran gambar melebihi batas 5 MB sebelum pemrosesan.");
  }

  const rawBuffer = await file.arrayBuffer();
  const sigCheck = validateImageSignature(new Uint8Array(rawBuffer), file.type);
  if (!sigCheck.valid || !sigCheck.detectedMime) {
    throw new Error(sigCheck.reason ?? "Signature gambar tidak valid.");
  }

  const objectUrl = URL.createObjectURL(file);
  try {
    const img = await loadHtmlImage(objectUrl);
    const origCheck = validateImageDimensionsAndSize({
      sizeBytes: file.size,
      width: img.naturalWidth,
      height: img.naturalHeight,
    });
    if (!origCheck.valid) {
      throw new Error(origCheck.reason ?? "Dimensi gambar melebihi batas.");
    }

    const targetLongSide = options?.targetLongSidePx ?? DEFAULT_TARGET_LONG_SIDE_PX;
    const maxDim = Math.max(img.naturalWidth, img.naturalHeight);
    const scale = maxDim > targetLongSide ? targetLongSide / maxDim : 1;
    const outWidth = Math.max(1, Math.round(img.naturalWidth * scale));
    const outHeight = Math.max(1, Math.round(img.naturalHeight * scale));

    const canvas = document.createElement("canvas");
    canvas.width = outWidth;
    canvas.height = outHeight;
    const ctx = canvas.getContext("2d");
    if (!ctx) {
      throw new Error("Canvas 2D tidak tersedia untuk memproses gambar.");
    }

    // Drawing to Canvas strips EXIF/GPS metadata automatically
    ctx.drawImage(img, 0, 0, outWidth, outHeight);

    let redacted = false;
    if (options?.redactTopBar) {
      ctx.fillStyle = "#09090b";
      ctx.fillRect(0, 0, outWidth, Math.max(36, Math.round(outHeight * 0.14)));
      redacted = true;
    }

    const outputMime: AllowedImageMimeType =
      sigCheck.detectedMime === "image/png" ? "image/png" : "image/jpeg";
    const quality = outputMime === "image/jpeg" ? 0.86 : undefined;

    const blob = await new Promise<Blob>((resolve, reject) => {
      canvas.toBlob(
        (b) => (b ? resolve(b) : reject(new Error("Gagal mengompresi gambar."))),
        outputMime,
        quality
      );
    });

    const outBuffer = await blob.arrayBuffer();
    const contentHash = await sha256Hex(outBuffer);

    const dataUrl = await new Promise<string>((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () => resolve(String(reader.result));
      reader.onerror = () => reject(new Error("Gagal membaca hasil gambar."));
      reader.readAsDataURL(blob);
    });

    return {
      fileName: sanitizeImageFileName(file.name),
      mimeType: outputMime,
      width: outWidth,
      height: outHeight,
      sizeBytes: blob.size,
      contentHash,
      redacted,
      dataUrl,
    };
  } finally {
    URL.revokeObjectURL(objectUrl);
  }
}
