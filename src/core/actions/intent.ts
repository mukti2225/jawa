import type { ActionIntentKind } from "./types.ts";

export interface ActionIntentClassification {
  kind: ActionIntentKind;
  isMutationRequest: boolean;
  targetDomain: "google_calendar" | "tasks" | "projects" | "memories" | "reminders" | "general";
  confidence: "high" | "medium";
  reason: string;
}

const READ_PATTERNS = [
  /^(apa|siapa|kapan|mana|lihat|tampilkan|cek|periksa|daftar|list)\b/i,
  /\b(apa agenda|ada jadwal apa|daftar tugas|progres proyek)\b/i,
];

const ANALYZE_PATTERNS = [
  /\b(menurutmu|saran|rekomendasi|kapan waktu yang cocok|evaluasi|analisis|bandingkan|konflik)\b/i,
];

const DELETE_PATTERNS = [
  /\b(hapus|batalkan agenda|delete|remove)\b/i,
];

const UPDATE_PATTERNS = [
  /\b(pindahkan|ubah|ganti|geser|reschedule|perbarui|update|tandai selesai|selesaikan|prioritaskan)\b/i,
];

const CREATE_SCHEDULE_PATTERNS = [
  /\b(buatkan|jadwalkan|tambah|tambahkan|catat|simpan|ingatkan|schedule|create)\b/i,
];

/**
 * Deterministic Action Intent Understanding.
 * Clearly separates read ("Apa agenda besok?"), analyze ("Kapan waktu cocok?"),
 * and create/update/delete ("Buatkan agenda besok jam 10").
 */
export function classifyActionIntent(prompt: string): ActionIntentClassification {
  const text = prompt.trim();
  const lower = text.toLowerCase();

  let targetDomain: ActionIntentClassification["targetDomain"] = "general";
  if (/\b(agenda|meeting|rapat|kalender|calendar|jadwal)\b/i.test(lower)) {
    targetDomain = "google_calendar";
  } else if (/\b(ingatkan|pengingat|reminder)\b/i.test(lower)) {
    targetDomain = "reminders";
  } else if (/\b(tugas|task|todo|deadline)\b/i.test(lower)) {
    targetDomain = "tasks";
  } else if (/\b(proyek|project|milestone)\b/i.test(lower)) {
    targetDomain = "projects";
  } else if (/\b(preferensi|ingatan|memory|catatan)\b/i.test(lower)) {
    targetDomain = "memories";
  }

  // Analysis requests never trigger mutations
  if (ANALYZE_PATTERNS.some((re) => re.test(lower)) && !CREATE_SCHEDULE_PATTERNS.some((re) => re.test(lower))) {
    return {
      kind: "analyze",
      isMutationRequest: false,
      targetDomain,
      confidence: "high",
      reason: "Permintaan analisis atau rekomendasi (non-mutasi).",
    };
  }

  // Read-only questions never trigger mutations
  if (READ_PATTERNS.some((re) => re.test(lower)) && !CREATE_SCHEDULE_PATTERNS.some((re) => re.test(lower)) && !UPDATE_PATTERNS.some((re) => re.test(lower)) && !DELETE_PATTERNS.some((re) => re.test(lower))) {
    return {
      kind: "read",
      isMutationRequest: false,
      targetDomain,
      confidence: "high",
      reason: "Permintaan baca data (non-mutasi).",
    };
  }

  if (DELETE_PATTERNS.some((re) => re.test(lower))) {
    return {
      kind: "delete",
      isMutationRequest: true,
      targetDomain,
      confidence: "high",
      reason: "Instruksi penghapusan yang wajib dikonfirmasi pemilik.",
    };
  }

  if (UPDATE_PATTERNS.some((re) => re.test(lower))) {
    return {
      kind: "update",
      isMutationRequest: true,
      targetDomain,
      confidence: "high",
      reason: "Instruksi pembaruan yang wajib dikonfirmasi pemilik.",
    };
  }

  if (CREATE_SCHEDULE_PATTERNS.some((re) => re.test(lower))) {
    const isMulti = /\b(tiga|dua|beberapa|dan jadwalkan|lalu)\b/i.test(lower);
    return {
      kind: isMulti
        ? "execute_workflow"
        : targetDomain === "google_calendar"
          ? "schedule"
          : "create",
      isMutationRequest: true,
      targetDomain,
      confidence: "high",
      reason: "Instruksi pembuatan atau penjadwalan yang memerlukan preview & konfirmasi.",
    };
  }

  return {
    kind: "read",
    isMutationRequest: false,
    targetDomain,
    confidence: "medium",
    reason: "Default aman ke mode baca/jawab tanpa mutasi.",
  };
}
