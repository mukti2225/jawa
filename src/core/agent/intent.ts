import type { AgentIntentType } from "./types.ts";

export type AgentScenario =
  | "personal_planning"
  | "creative_ideation"
  | "project_intelligence"
  | "reference_research"
  | "productivity_analysis"
  | "memory_retrieval"
  | "intelligence_review"
  | "action_proposal"
  | "unsupported"
  | "clarification"
  | "simple";

export interface IntentClassification {
  intentType: AgentIntentType;
  scenario: AgentScenario;
  reason: string;
}

const UNSUPPORTED_PATTERNS = [
  /\b(send|reply|delete|archive)\s+(an?\s+)?(email|gmail|message)\b/i,
  /\b(kirim|balas|hapus|arsipkan)\s+(email|gmail|pesan)\b/i,
  /\b(run|execute|jalankan)\s+(shell|bash|terminal|sql|command|perintah)\b/i,
  /\b(push|commit|merge|delete)\s+(to\s+)?(github|repo|branch)\b/i,
  /\b(browse|open\s+browser|click\s+on\s+website|transfer\s+money|transfer\s+uang)\b/i,
];

const SIMPLE_PATTERNS = [
  /^(hi|hello|hey|halo|pagi|siang|sore|malam|ping|quota|kuota|status)\b[!?.]*$/i,
];

/**
 * Deterministic Objective & Intent Classifier.
 * Routes simple queries, unsupported external write/system requests,
 * clarification-needed inputs, and 6 specialized multi-step scenarios without AI calls.
 */
export function classifyAgentObjective(
  rawObjective: string
): IntentClassification {
  const objective = rawObjective.trim();

  for (const pat of SIMPLE_PATTERNS) {
    if (pat.test(objective)) {
      return {
        intentType: "simple_question",
        scenario: "simple",
        reason:
          "Sapaan atau pertanyaan status sederhana; gunakan Obrolan biasa atau Beranda alih-alih Mode Agen.",
      };
    }
  }

  if (objective.length < 6) {
    return {
      intentType: "needs_clarification",
      scenario: "clarification",
      reason:
        "Tujuan terlalu singkat. Jelaskan sasaran atau proyek yang ingin dituju.",
    };
  }

  for (const pat of UNSUPPORTED_PATTERNS) {
    if (pat.test(objective)) {
      return {
        intentType: "unsupported_request",
        scenario: "unsupported",
        reason:
          "Mutasi eksternal (mengirim email, push kode, eksekusi terminal/SQL, atau kontrol browser) dilarang.",
      };
    }
  }

  if (
    /\b(create|prepare|add|propose|buat|siapkan|tambah|usulkan)\b.*\b(task|tasks|tugas)\b/i.test(
      objective
    )
  ) {
    return {
      intentType: "requires_approval",
      scenario: "action_proposal",
      reason:
        "Tujuan mengusulkan perubahan tugas dan memerlukan persetujuan eksplisit pemilik.",
    };
  }

  if (
    /\b(instagram|konten|content|carousel|reels|story|copywriting|headline|storyboard|kampanye|campaign|kreatif|creative|brand)\b/i.test(
      objective
    )
  ) {
    return {
      intentType: "multi_step_objective",
      scenario: "creative_ideation",
      reason: "Pengembangan ide konten dan materi kreatif berbasis konteks brand.",
    };
  }

  if (
    /\b(riset|research|referensi|reference|bandingkan|compare|sumber|source|artikel|literatur)\b/i.test(
      objective
    )
  ) {
    return {
      intentType: "multi_step_objective",
      scenario: "reference_research",
      reason: "Riset dan perbandingan referensi tersimpan beserta atribusi sumber.",
    };
  }

  if (
    /\b(analisis|analisa|analysis|statistik|evaluasi|minggu|weekly|metrik|metrics|pencapaian|completion|produktivitas)\b/i.test(
      objective
    )
  ) {
    return {
      intentType: "multi_step_objective",
      scenario: "productivity_analysis",
      reason: "Analisis deterministik penyelesaian tugas, proyek, dan aktivitas.",
    };
  }

  if (
    /\b(ingatan|memory|memories|catatan|keputusan|duplikasi|duplikat|recall|temukan\s+kembali|arsip)\b/i.test(
      objective
    )
  ) {
    return {
      intentType: "multi_step_objective",
      scenario: "memory_retrieval",
      reason: "Pencarian kembali ingatan non-sensitif dan keterkaitan catatan.",
    };
  }

  if (
    /\b(project|progress|github|repo|repository|commit|issue|pull\s+request|proyek|progres|pengembangan|kode)\b/i.test(
      objective
    )
  ) {
    return {
      intentType: "multi_step_objective",
      scenario: "project_intelligence",
      reason: "Evaluasi proyek pengembangan dan aktivitas repositori GitHub read-only.",
    };
  }

  if (
    /\b(tomorrow|priority|priorities|plan|planning|schedule|calendar|agenda|besok|prioritas|rencana|jadwal|kalender|waktu\s+kosong)\b/i.test(
      objective
    )
  ) {
    return {
      intentType: "multi_step_objective",
      scenario: "personal_planning",
      reason: "Perencanaan prioritas dan agenda berdasarkan tugas serta kalender.",
    };
  }

  if (/\b(attention|insight|alert|urgent|triage|perhatian|peringatan|mendesak)\b/i.test(objective)) {
    return {
      intentType: "multi_step_objective",
      scenario: "intelligence_review",
      reason: "Evaluasi insight kecerdasan dan prioritas penting.",
    };
  }

  return {
    intentType: "multi_step_objective",
    scenario: "intelligence_review",
    reason: "Evaluasi kecerdasan ruang kerja bertahap.",
  };
}
