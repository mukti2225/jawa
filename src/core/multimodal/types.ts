/**
 * Phase 10D — Unified Multimodal Agent Integration types and Capability Registry.
 */

export const ATTACHMENT_LIFECYCLE_STATES = [
  "selected",
  "validating",
  "ready",
  "processing",
  "processed",
  "failed",
  "removed",
  "expired",
] as const;

export type AttachmentLifecycleState =
  (typeof ATTACHMENT_LIFECYCLE_STATES)[number];

export const ATTACHMENT_LIFECYCLE_LABELS: Record<
  AttachmentLifecycleState,
  string
> = {
  selected: "Dipilih",
  validating: "Memvalidasi",
  ready: "Siap Dikirim",
  processing: "Sedang Diproses",
  processed: "Selesai Diproses",
  failed: "Gagal",
  removed: "Dihapus",
  expired: "Kedaluwarsa",
};

export const MODALITY_CAPABILITY_IDS = [
  "text_understanding",
  "voice_transcript_processing",
  "image_understanding",
  "document_retrieval",
  "spreadsheet_analysis",
  "knowledge_retrieval",
  "multimodal_synthesis",
  "voice_response",
] as const;

export type ModalityCapabilityId = (typeof MODALITY_CAPABILITY_IDS)[number];

export interface ModalityCapabilitySpec {
  id: ModalityCapabilityId;
  name: string;
  supportedInputs: string[];
  requiredModelCapabilities: string[];
  dataPermission: string;
  resourceLimit: string;
  available: boolean;
  fallbackBehavior: string;
}

export const MULTIMODAL_CAPABILITY_REGISTRY: Record<
  ModalityCapabilityId,
  ModalityCapabilitySpec
> = {
  text_understanding: {
    id: "text_understanding",
    name: "Pemahaman Teks",
    supportedInputs: ["text"],
    requiredModelCapabilities: ["text_generation"],
    dataPermission: "owner_conversation",
    resourceLimit: "Maks 1000 karakter per prompt",
    available: true,
    fallbackBehavior: "Respons deterministik dasar jika kuota habis",
  },
  voice_transcript_processing: {
    id: "voice_transcript_processing",
    name: "Pemrosesan Transkrip Suara",
    supportedInputs: ["voice_transcript"],
    requiredModelCapabilities: ["text_generation"],
    dataPermission: "explicit_mic_permission",
    resourceLimit: "Maks 60 detik per sesi suara",
    available: true,
    fallbackBehavior: "Input teks manual jika SpeechRecognition tidak didukung",
  },
  image_understanding: {
    id: "image_understanding",
    name: "Pemahaman Gambar Multimodal",
    supportedInputs: ["image/jpeg", "image/png", "image/webp"],
    requiredModelCapabilities: ["multimodal_image_input"],
    dataPermission: "explicit_upload_no_permanent_binary",
    resourceLimit: "Maks 3 gambar, 5 MB/file sebelum kompresi",
    available: true,
    fallbackBehavior: "Gunakan hasil analisis metadata sebelumnya jika ada",
  },
  document_retrieval: {
    id: "document_retrieval",
    name: "Pencarian Dokumen (RAG)",
    supportedInputs: [".txt", ".md", ".csv", ".tsv", ".json"],
    requiredModelCapabilities: ["text_generation"],
    dataPermission: "owner_document_ai_allowed",
    resourceLimit: "Maks 3 dokumen, 2 MB/file",
    available: true,
    fallbackBehavior: "Pencarian chunk deterministik tanpa AI",
  },
  spreadsheet_analysis: {
    id: "spreadsheet_analysis",
    name: "Analisis Spreadsheet Deterministik",
    supportedInputs: [".csv", ".tsv"],
    requiredModelCapabilities: [],
    dataPermission: "owner_document",
    resourceLimit: "Maks 2000 baris kalkulasi deterministik",
    available: true,
    fallbackBehavior: "Ringkasan agregasi numerik lokal (0 panggilan AI)",
  },
  knowledge_retrieval: {
    id: "knowledge_retrieval",
    name: "Penelusuran Knowledge Graph",
    supportedInputs: ["text", "entity_ref"],
    requiredModelCapabilities: [],
    dataPermission: "per_agent_least_privilege",
    resourceLimit: "Maks kedalaman 2 hop, 25 node",
    available: true,
    fallbackBehavior: "Hybrid retrieval deterministik",
  },
  multimodal_synthesis: {
    id: "multimodal_synthesis",
    name: "Sintesis Lintas Modality",
    supportedInputs: ["text", "voice_transcript", "image_ref", "document_ref"],
    requiredModelCapabilities: ["multimodal_image_input", "structured_output"],
    dataPermission: "ai_budget_manager_enforced",
    resourceLimit: "Total payload gabungan maks 3.8 MB",
    available: true,
    fallbackBehavior: "Laporan terpisah per sumber deterministik",
  },
  voice_response: {
    id: "voice_response",
    name: "Pembacaan Respons Suara (TTS)",
    supportedInputs: ["text"],
    requiredModelCapabilities: [],
    dataPermission: "browser_speech_synthesis",
    resourceLimit: "Maks 1200 karakter per ucapan",
    available: true,
    fallbackBehavior: "Tampilan teks selalu tersedia di layar",
  },
};

export const MAX_MIXED_PAYLOAD_BYTES = 3_800_000; // ~3.8 MB safe for Vercel serverless
export const MAX_COMBINED_EXTRACTED_CHARS = 150_000;
