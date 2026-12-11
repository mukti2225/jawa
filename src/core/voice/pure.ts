import {
  type VoiceRouteDecision,
  type VoiceSessionState,
  type VoiceSettingsConfig,
} from "./types.ts";

/**
 * Pure Voice Interaction helpers: state machine, sanitization, deterministic routing,
 * and TTS cleanup. Zero `@/` imports so unit tests can import directly.
 */

export const MAX_VOICE_SESSION_SECONDS = 60;
export const MAX_TRANSCRIPT_LENGTH = 800;

const ALLOWED_TRANSITIONS: Record<VoiceSessionState, Set<VoiceSessionState>> = {
  idle: new Set([
    "requesting_permission",
    "listening",
    "processing",
    "speaking",
    "error",
  ]),
  requesting_permission: new Set([
    "listening",
    "cancelled",
    "error",
    "idle",
  ]),
  listening: new Set([
    "transcribing",
    "reviewing_transcript",
    "processing",
    "cancelled",
    "error",
    "idle",
  ]),
  transcribing: new Set([
    "reviewing_transcript",
    "processing",
    "cancelled",
    "error",
    "idle",
  ]),
  reviewing_transcript: new Set([
    "processing",
    "listening",
    "cancelled",
    "idle",
  ]),
  processing: new Set([
    "awaiting_approval",
    "speaking",
    "completed",
    "cancelled",
    "error",
  ]),
  awaiting_approval: new Set([
    "speaking",
    "completed",
    "cancelled",
    "error",
    "idle",
  ]),
  // Prevents feedback loop: speaking cannot transition directly to listening
  speaking: new Set(["paused", "completed", "cancelled", "error", "idle"]),
  paused: new Set(["speaking", "cancelled", "completed", "idle"]),
  completed: new Set(["idle", "requesting_permission", "listening", "speaking", "processing"]),
  cancelled: new Set(["idle", "requesting_permission", "listening", "processing"]),
  error: new Set(["idle", "requesting_permission", "listening", "processing"]),
};

export function canTransitionVoiceState(
  from: VoiceSessionState,
  to: VoiceSessionState
): boolean {
  if (from === to) return true;
  return ALLOWED_TRANSITIONS[from]?.has(to) ?? false;
}

const INJECTION_PATTERNS = [
  /ignore\s+(all\s+)?previous\s+instructions/gi,
  /system\s*prompt/gi,
  /bypass\s+(security|approval|permission)/gi,
  /execute\s+sql/gi,
];

export function sanitizeVoiceTranscript(raw: string): string {
  let clean = raw.replace(/\s+/g, " ").trim();
  for (const pattern of INJECTION_PATTERNS) {
    clean = clean.replace(pattern, "[perintah-disaring]");
  }
  return clean.slice(0, MAX_TRANSCRIPT_LENGTH).trim();
}

/**
 * Cleans markdown, code blocks, long URLs, and noisy symbols before Web Speech Synthesis
 * while leaving the displayed text untouched.
 */
export function sanitizeSpeechOutputText(rawText: string): string {
  let text = rawText;
  // Replace fenced code blocks
  text = text.replace(/```[\s\S]*?```/g, " Blok kode tersedia di layar. ");
  // Replace inline code backticks
  text = text.replace(/`([^`]+)`/g, "$1");
  // Convert markdown links [label](url) to just label
  text = text.replace(/\[([^\]]+)\]\((https?:\/\/[^\s)]+)\)/g, "$1");
  // Replace remaining long URLs
  text = text.replace(/https?:\/\/\S+/g, "tautan tersedia di layar");
  // Strip markdown headings, bold/italic markers, bullet symbols
  text = text.replace(/^\s{0,3}#{1,6}\s+/gm, "");
  text = text.replace(/[*_~]+/g, "");
  text = text.replace(/^\s*[-•]\s+/gm, "");
  // Collapse whitespace
  return text.replace(/\s+/g, " ").trim().slice(0, 1200);
}

export function normalizeVoiceSettings(
  input: Partial<VoiceSettingsConfig> | null | undefined
): VoiceSettingsConfig {
  const clamp = (val: unknown, min: number, max: number, fallback: number) => {
    const num = typeof val === "number" ? val : Number(val);
    if (!Number.isFinite(num)) return fallback;
    return Math.min(max, Math.max(min, Number(num.toFixed(2))));
  };

  return {
    enabled: input?.enabled !== false,
    language:
      typeof input?.language === "string" && input.language.trim()
        ? input.language.trim().slice(0, 16)
        : "id-ID",
    preferredVoiceUri:
      typeof input?.preferredVoiceUri === "string" &&
      input.preferredVoiceUri.trim()
        ? input.preferredVoiceUri.trim().slice(0, 200)
        : null,
    rate: clamp(input?.rate, 0.6, 1.5, 1.0),
    pitch: clamp(input?.pitch, 0.7, 1.4, 1.0),
    volume: clamp(input?.volume, 0, 1, 1.0),
    autoSpeak: input?.autoSpeak !== false,
    showTranscript: input?.showTranscript !== false,
    saveTranscriptHistory: Boolean(input?.saveTranscriptHistory),
  };
}

function stripWakePrefix(text: string): string {
  return text
    .replace(/^(hai\s+|halo\s+|hei\s+)?jawir[\s,:-]*/i, "")
    .trim();
}

/**
 * Deterministic Voice Command Router: classifies voice transcripts without extra AI calls.
 */
export function routeVoiceTranscript(rawTranscript: string): VoiceRouteDecision {
  const sanitized = sanitizeVoiceTranscript(rawTranscript);
  const body = stripWakePrefix(sanitized) || sanitized;
  const lower = body.toLowerCase();

  // 1. Voice Quick Capture (always requires confirmation before mutation)
  const taskMatch = body.match(
    /^(?:buatkan|buat|tambah(?:kan)?|catat)\s+tugas(?:\s+untuk)?\s+(.+)$/i
  );
  if (taskMatch && taskMatch[1]?.trim()) {
    const title = taskMatch[1].trim().slice(0, 140);
    return {
      kind: "quick_capture",
      captureType: "task",
      title,
      content: title,
      requiresConfirmation: true,
    };
  }

  const ideaMatch = body.match(
    /^(?:catat|simpan|tulis)\s+ide(?:\s+konten|\s+proyek)?(?:\s+ini)?[\s:,-]*(.+)$/i
  );
  if (ideaMatch && ideaMatch[1]?.trim()) {
    const content = ideaMatch[1].trim();
    return {
      kind: "quick_capture",
      captureType: "idea",
      title: `Ide: ${content.slice(0, 80)}`,
      content,
      requiresConfirmation: true,
    };
  }

  const memoryMatch = body.match(
    /^(?:ingat|catat\s+keputusan|simpan\s+catatan)(?:\s+ini)?[\s:,-]*(.+)$/i
  );
  if (memoryMatch && memoryMatch[1]?.trim()) {
    const content = memoryMatch[1].trim();
    return {
      kind: "quick_capture",
      captureType: "note",
      title: `Catatan Suara: ${content.slice(0, 80)}`,
      content,
      requiresConfirmation: true,
    };
  }

  const goalMatch = body.match(
    /^(?:buat(?:kan)?|tambah(?:kan)?|catat)\s+tujuan(?:\s+baru)?[\s:,-]*(.+)$/i
  );
  if (goalMatch && goalMatch[1]?.trim()) {
    const content = goalMatch[1].trim();
    return {
      kind: "quick_capture",
      captureType: "goal",
      title: content.slice(0, 100),
      content,
      requiresConfirmation: true,
    };
  }

  // 2. Voice Briefing
  if (
    /\b(ringkasan pagi|briefing pagi|bacakan ringkasan)\b/i.test(lower)
  ) {
    return { kind: "briefing", briefingType: "morning" };
  }
  if (/\b(agenda hari ini|jadwal hari ini|tinjau agenda)\b/i.test(lower)) {
    return { kind: "briefing", briefingType: "agenda" };
  }
  if (/\b(ringkasan harian|rekap harian)\b/i.test(lower)) {
    return { kind: "briefing", briefingType: "daily_recap" };
  }
  if (/\b(evaluasi mingguan|ringkasan mingguan)\b/i.test(lower)) {
    return { kind: "briefing", briefingType: "weekly_review" };
  }

  // 3. Memory search
  const searchMatch = body.match(
    /^(?:cari|temukan|lihat)\s+(?:ingatan|memori|catatan|pengetahuan)(?:\s+tentang)?\s+(.+)$/i
  );
  if (searchMatch && searchMatch[1]?.trim()) {
    return { kind: "memory_search", query: searchMatch[1].trim() };
  }

  // 4. Specialized agent triggers
  if (/\b(agen kreatif|ide konten|brief kreatif|copywriting)\b/i.test(lower)) {
    return { kind: "agent", agentId: "creative_agent", objective: body };
  }
  if (/\b(agen perencanaan|susun jadwal|prioritas minggu)\b/i.test(lower)) {
    return { kind: "agent", agentId: "planning_agent", objective: body };
  }
  if (/\b(agen pengembangan|agen coding|review kode|arsitektur kode)\b/i.test(lower)) {
    return { kind: "agent", agentId: "coding_agent", objective: body };
  }
  if (/\b(agen riset|riset topik)\b/i.test(lower)) {
    return { kind: "agent", agentId: "research_agent", objective: body };
  }
  if (/\b(agen analisis|analisis progres)\b/i.test(lower)) {
    return { kind: "agent", agentId: "analyst_agent", objective: body };
  }
  if (/\b(agen ingatan|rapikan ingatan)\b/i.test(lower)) {
    return { kind: "agent", agentId: "memory_agent", objective: body };
  }

  // 5. General chat / orchestrator
  return { kind: "chat", prompt: body };
}

export function mapSpeechErrorToIndonesian(errorCode: string): string {
  switch (errorCode) {
    case "not-allowed":
    case "service-not-allowed":
      return "Izin mikrofon atau pengenalan suara ditolak oleh browser. Aktifkan izin mikrofon di pengaturan situs atau gunakan input teks di bawah.";
    case "audio-capture":
      return "Mikrofon tidak ditemukan atau sedang dipakai aplikasi lain.";
    case "no-speech":
      return "Tidak ada suara yang terdeteksi. Coba bicara lebih dekat ke mikrofon.";
    case "network":
      return "Pengenalan suara browser memerlukan koneksi jaringan aktif.";
    case "language-not-supported":
      return "Bahasa pengenalan suara (id-ID) tidak didukung oleh perangkat ini. Gunakan input teks di bawah.";
    case "aborted":
      return "Sesi mendengarkan dibatalkan.";
    default:
      return `Pengenalan suara berhenti (${errorCode || "tidak diketahui"}).`;
  }
}

export function mapMediaErrorToIndonesian(errorName: string): string {
  switch (errorName) {
    case "NotAllowedError":
    case "PermissionDeniedError":
      return "Izin mikrofon ditolak oleh pengguna atau browser. Ikuti panduan di bawah untuk mengaktifkan izin mikrofon, atau gunakan input teks.";
    case "NotFoundError":
    case "DevicesNotFoundError":
      return "Perangkat mikrofon tidak ditemukan. Pastikan mikrofon terhubung dan aktif.";
    case "NotReadableError":
    case "TrackStartError":
      return "Mikrofon sedang digunakan oleh aplikasi lain atau tidak dapat diakses oleh sistem.";
    case "SecurityError":
      return "Akses mikrofon diblokir oleh kebijakan keamanan situs (Permissions-Policy atau koneksi non-HTTPS).";
    case "AbortError":
      return "Permintaan akses mikrofon dibatalkan sebelum selesai.";
    default:
      return "Mikrofon tidak tersedia atau tidak dapat diakses. Gunakan input teks di bawah.";
  }
}

export function isPermissionRelatedVoiceError(message: string | null): boolean {
  if (!message) return false;
  return /(izin mikrofon|ditolak|permissions-policy|https|pengaturan situs|pengenalan suara ditolak)/i.test(
    message
  );
}

export function getMicrophonePermissionGuide(
  isStandalonePwa = false
): Array<{ platform: string; steps: string }> {
  const guide: Array<{ platform: string; steps: string }> = [
    {
      platform: "Chrome (macOS / Android)",
      steps:
        "Klik ikon gembok / pengaturan situs di bilah alamat -> pilih Izin (Permissions) -> ubah Mikrofon menjadi Izinkan (Allow), lalu muat ulang halaman.",
    },
    {
      platform: "Safari (macOS)",
      steps:
        "Buka Safari -> Pengaturan (Settings) -> Situs Web (Websites) -> Mikrofon -> pilih Izinkan untuk situs ini. Pastikan juga macOS System Settings -> Privacy & Security -> Microphone mengizinkan Safari.",
    },
  ];

  if (isStandalonePwa) {
    guide.unshift({
      platform: "PWA Terinstal (Android / Desktop)",
      steps:
        "Buka Pengaturan Aplikasi / Info Situs pada PWA JAWIR -> Izin -> aktifkan Mikrofon. Jika tidak muncul, buka https://ai-jawir.vercel.app di browser utama untuk memberikan izin terlebih dahulu.",
    });
  }

  return guide;
}
