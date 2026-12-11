import type { MessageContentPartData } from "../../db/schema.ts";
import {
  MAX_COMBINED_EXTRACTED_CHARS,
  MAX_MIXED_PAYLOAD_BYTES,
  type ModalityCapabilityId,
} from "./types.ts";

/**
 * Pure Unified Multimodal validation, routing, and message part builders.
 * Zero `@/` imports so unit tests can import directly.
 */

export function validateMixedAttachmentBatch(params: {
  images: Array<{ sizeBytes: number; width: number; height: number }>;
  documents: Array<{ sizeBytes: number; textLength: number }>;
}): { valid: boolean; reason?: string } {
  if (params.images.length > 3) {
    return { valid: false, reason: "Maksimal 3 gambar per instruksi." };
  }
  if (params.documents.length > 3) {
    return { valid: false, reason: "Maksimal 3 dokumen per instruksi." };
  }

  const totalBytes =
    params.images.reduce((s, img) => s + img.sizeBytes, 0) +
    params.documents.reduce((s, doc) => s + doc.sizeBytes, 0);

  if (totalBytes > MAX_MIXED_PAYLOAD_BYTES) {
    return {
      valid: false,
      reason: `Total ukuran gabungan lampiran (${(totalBytes / (1024 * 1024)).toFixed(2)} MB) melebihi batas aman 3.8 MB.`,
    };
  }

  const totalPixels = params.images.reduce(
    (s, img) => s + img.width * img.height,
    0
  );
  if (totalPixels > 25_000_000) {
    return {
      valid: false,
      reason: "Total piksel gabungan gambar melebihi batas aman 25 megapiksel.",
    };
  }

  const totalChars = params.documents.reduce((s, d) => s + d.textLength, 0);
  if (totalChars > MAX_COMBINED_EXTRACTED_CHARS) {
    return {
      valid: false,
      reason: "Total teks gabungan dokumen melebihi batas aman 150.000 karakter.",
    };
  }

  return { valid: true };
}

export interface MultimodalRoutePlan {
  agentId: string;
  requiredCapabilities: ModalityCapabilityId[];
  useVisual: boolean;
  useDocuments: boolean;
  useKnowledge: boolean;
  useVoiceSummary: boolean;
  requiresCollaboration: boolean;
  routingReason: string;
}

export function routeMultimodalIntent(params: {
  prompt: string;
  hasVoiceTranscript: boolean;
  imageCount: number;
  documentCount: number;
  hasSpreadsheet: boolean;
  manualAgentId?: string | null;
}): MultimodalRoutePlan {
  const lower = params.prompt.toLowerCase();
  const useVisual = params.imageCount > 0;
  const useDocuments = params.documentCount > 0;
  const useKnowledge =
    /\b(preferensi|brand|proyek|ingatan|memori|sebelumnya|keputusan|tujuan|goal|tugas)\b/i.test(
      lower
    ) || useVisual;

  const caps: ModalityCapabilityId[] = ["text_understanding"];
  if (params.hasVoiceTranscript) caps.push("voice_transcript_processing");
  if (useVisual) caps.push("image_understanding");
  if (useDocuments) caps.push("document_retrieval");
  if (params.hasSpreadsheet) caps.push("spreadsheet_analysis");
  if (useKnowledge) caps.push("knowledge_retrieval");
  if (useVisual && useDocuments) caps.push("multimodal_synthesis");

  let agentId = "general_agent";
  let routingReason = "Percakapan & konteks personal umum";

  if (params.manualAgentId && params.manualAgentId !== "auto") {
    agentId = params.manualAgentId;
    routingReason = `Dipilih manual oleh pemilik (${agentId})`;
  } else if (
    useVisual &&
    /\b(desain|design|brand|kreatif|feed|poster|carousel|copywriting|warna)\b/i.test(
      lower
    )
  ) {
    agentId = "creative_agent";
    routingReason = "Analisis desain/brand multimodal oleh Agen Kreatif";
  } else if (
    useVisual &&
    /\b(error|bug|terminal|console|ui\/ux|antarmuka|screenshot|kode)\b/i.test(
      lower
    )
  ) {
    agentId = "coding_agent";
    routingReason = "Troubleshooting & review antarmuka oleh Agen Pengembangan";
  } else if (params.hasSpreadsheet || (useDocuments && useVisual)) {
    agentId = "analyst_agent";
    routingReason = "Sintesis data/dokumen & visual oleh Agen Analisis";
  } else if (useDocuments) {
    agentId = "research_agent";
    routingReason = "Penelusuran & tanya jawab dokumen oleh Agen Riset";
  } else if (
    /\b(jadwal|agenda|deadline|prioritas|rencana|minggu)\b/i.test(lower)
  ) {
    agentId = "planning_agent";
    routingReason = "Perencanaan agenda & tugas oleh Agen Perencanaan";
  }

  const requiresCollaboration =
    useVisual &&
    useDocuments &&
    /\b(kolaborasi|tim agen|content plan|workflow lengkap)\b/i.test(lower);

  return {
    agentId,
    requiredCapabilities: caps,
    useVisual,
    useDocuments,
    useKnowledge,
    useVoiceSummary: params.hasVoiceTranscript,
    requiresCollaboration,
    routingReason,
  };
}

export function buildMultimodalUserParts(params: {
  prompt: string;
  hasVoiceTranscript: boolean;
  images: Array<{ fileName: string; contentHash: string }>;
  documents: Array<{ id: string; fileName: string }>;
  nowIso?: string;
}): MessageContentPartData[] {
  const now = params.nowIso ?? new Date().toISOString();
  const parts: MessageContentPartData[] = [
    {
      id: `part-txt-${now}`,
      type: params.hasVoiceTranscript ? "voice_transcript" : "text",
      label: params.prompt.slice(0, 120),
      status: "processed",
      accessScope: "agents_allowed",
      sensitivity: "normal",
      retentionPolicy: "permanent",
      createdAt: now,
    },
  ];

  for (const img of params.images) {
    parts.push({
      id: `part-img-${img.contentHash.slice(0, 10)}`,
      type: "image_ref",
      label: img.fileName,
      sourceRef: img.contentHash,
      status: "processed",
      accessScope: "agents_allowed",
      sensitivity: "normal",
      retentionPolicy: "metadata_only",
      createdAt: now,
    });
  }

  for (const doc of params.documents) {
    parts.push({
      id: `part-doc-${doc.id}`,
      type: "document_ref",
      label: doc.fileName,
      sourceRef: doc.id,
      status: "processed",
      accessScope: "agents_allowed",
      sensitivity: "normal",
      retentionPolicy: "extracted_only",
      createdAt: now,
    });
  }

  return parts;
}
