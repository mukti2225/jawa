/**
 * Phase 09 — Personal Knowledge Graph & Intelligent Memory types and Indonesian labels.
 */

export const MEMORY_TYPES = [
  "semantic",
  "episodic",
  "procedural",
  "preference",
  "project",
  "goal",
] as const;

export type MemoryType = (typeof MEMORY_TYPES)[number];

export const MEMORY_TYPE_LABELS: Record<MemoryType, string> = {
  semantic: "Semantik (Fakta & Pengetahuan)",
  episodic: "Episodik (Kejadian & Pengalaman)",
  procedural: "Prosedural (Langkah & Kebiasaan)",
  preference: "Preferensi (Gaya & Pilihan)",
  project: "Proyek (Konteks Proyek)",
  goal: "Tujuan (Konteks Target)",
};

export const ENTITY_TYPES = [
  "person",
  "organization",
  "brand",
  "project",
  "task",
  "goal",
  "topic",
  "concept",
  "technology",
  "preference",
  "decision",
  "event",
  "document_ref",
  "deliverable_ref",
] as const;

export type KnowledgeEntityType = (typeof ENTITY_TYPES)[number];

export const ENTITY_TYPE_LABELS: Record<KnowledgeEntityType, string> = {
  person: "Orang",
  organization: "Organisasi",
  brand: "Brand",
  project: "Proyek",
  task: "Tugas",
  goal: "Tujuan",
  topic: "Topik",
  concept: "Konsep",
  technology: "Teknologi",
  preference: "Preferensi",
  decision: "Keputusan",
  event: "Acara",
  document_ref: "Referensi Dokumen",
  deliverable_ref: "Referensi Deliverable",
};

export const RELATIONSHIP_TYPES = [
  "belongs_to",
  "related_to",
  "works_on",
  "depends_on",
  "uses",
  "supports",
  "has_preference",
  "has_goal",
  "references",
  "derived_from",
  "supersedes",
  "contradicts",
] as const;

export type KnowledgeRelationshipType = (typeof RELATIONSHIP_TYPES)[number];

export const RELATIONSHIP_TYPE_LABELS: Record<KnowledgeRelationshipType, string> = {
  belongs_to: "Bagian Dari",
  related_to: "Terkait Dengan",
  works_on: "Mengerjakan",
  depends_on: "Bergantung Pada",
  uses: "Menggunakan",
  supports: "Mendukung",
  has_preference: "Memiliki Preferensi",
  has_goal: "Memiliki Tujuan",
  references: "Mereferensikan",
  derived_from: "Berasal Dari",
  supersedes: "Menggantikan",
  contradicts: "Bertentangan Dengan",
};

export const VERIFICATION_STATUSES = [
  "confirmed",
  "source_backed",
  "suggested",
  "unverified",
  "contradicted",
  "outdated",
  "archived",
] as const;

export type KnowledgeVerificationStatus = (typeof VERIFICATION_STATUSES)[number];

export const VERIFICATION_STATUS_LABELS: Record<
  KnowledgeVerificationStatus,
  string
> = {
  confirmed: "Dikonfirmasi Pemilik",
  source_backed: "Berbasis Sumber",
  suggested: "Saran AI / Sistem",
  unverified: "Belum Diverifikasi",
  contradicted: "Bertentangan",
  outdated: "Kedaluwarsa / Digantikan",
  archived: "Diarsipkan",
};

export const ACCESS_SCOPES = ["owner", "agents_allowed", "restricted"] as const;
export type KnowledgeAccessScope = (typeof ACCESS_SCOPES)[number];

export const RETENTION_POLICIES = ["permanent", "temporary", "ephemeral"] as const;
export type KnowledgeRetentionPolicy = (typeof RETENTION_POLICIES)[number];

export interface HybridRetrievalCandidate {
  id: string;
  kind: "memory" | "entity";
  title: string;
  content: string;
  entityType?: KnowledgeEntityType;
  memoryType?: MemoryType;
  tags: string[];
  aliases?: string[];
  verificationStatus: KnowledgeVerificationStatus;
  sensitivity: "normal" | "sensitive";
  accessScope: KnowledgeAccessScope;
  aiProcessingAllowed: boolean;
  sourceLabel: string;
  updatedAt: Date;
  validFrom?: Date | null;
  validUntil?: Date | null;
  supersededBy?: string | null;
  graphDistance?: number;
}

export interface RankedKnowledgeResult {
  candidate: HybridRetrievalCandidate;
  score: number;
  scoreBreakdown: {
    exactMatch: number;
    keywordMatch: number;
    graphProximity: number;
    verification: number;
    recency: number;
  };
}
