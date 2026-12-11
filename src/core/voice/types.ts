/**
 * Phase 10A — Voice Interaction System types and Indonesian state labels.
 */

export const VOICE_SESSION_STATES = [
  "idle",
  "requesting_permission",
  "listening",
  "transcribing",
  "reviewing_transcript",
  "processing",
  "awaiting_approval",
  "speaking",
  "paused",
  "completed",
  "cancelled",
  "error",
] as const;

export type VoiceSessionState = (typeof VOICE_SESSION_STATES)[number];

export const VOICE_STATE_LABELS: Record<VoiceSessionState, string> = {
  idle: "Ketuk untuk berbicara",
  requesting_permission: "Meminta izin mikrofon",
  listening: "Sedang mendengarkan",
  transcribing: "Memproses suaramu",
  reviewing_transcript: "Periksa hasil transkripsi",
  processing: "Memproses suaramu",
  awaiting_approval: "Menunggu persetujuanmu",
  speaking: "JAWIR sedang berbicara",
  paused: "Suara dijeda",
  completed: "Selesai",
  cancelled: "Dibatalkan",
  error: "Perlu perhatian",
};

export interface VoiceSettingsConfig {
  enabled: boolean;
  language: string;
  preferredVoiceUri: string | null;
  rate: number;
  pitch: number;
  volume: number;
  autoSpeak: boolean;
  showTranscript: boolean;
  saveTranscriptHistory: boolean;
}

export interface BrowserVoiceInfo {
  name: string;
  lang: string;
  voiceURI: string;
  localService: boolean;
}

export interface VoiceCapabilityReport {
  isSecureContext: boolean;
  hasMediaDevices: boolean;
  hasSpeechRecognition: boolean;
  hasSpeechSynthesis: boolean;
  hasAudioContext: boolean;
  isStandalonePwa: boolean;
  availableVoices: BrowserVoiceInfo[];
  hasIndonesianVoice: boolean;
}

export type VoiceRouteDecision =
  | {
      kind: "quick_capture";
      captureType: "idea" | "note" | "task" | "goal";
      title: string;
      content: string;
      requiresConfirmation: true;
    }
  | {
      kind: "briefing";
      briefingType: "morning" | "agenda" | "daily_recap" | "weekly_review";
    }
  | {
      kind: "memory_search";
      query: string;
    }
  | {
      kind: "agent";
      agentId: string;
      objective: string;
    }
  | {
      kind: "chat";
      prompt: string;
    };
