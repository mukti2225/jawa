"use client";

import {
  MAX_VOICE_SESSION_SECONDS,
  sanitizeSpeechOutputText,
} from "./pure";
import type {
  BrowserVoiceInfo,
  VoiceCapabilityReport,
  VoiceSettingsConfig,
} from "./types";

interface SpeechRecognitionAlternativeLike {
  transcript: string;
}

interface SpeechRecognitionResultLike {
  isFinal: boolean;
  0: SpeechRecognitionAlternativeLike;
}

interface SpeechRecognitionEventLike extends Event {
  resultIndex: number;
  results: ArrayLike<SpeechRecognitionResultLike>;
}

interface SpeechRecognitionErrorEventLike extends Event {
  error: string;
}

interface SpeechRecognitionLike extends EventTarget {
  lang: string;
  continuous: boolean;
  interimResults: boolean;
  maxAlternatives: number;
  onresult: ((event: SpeechRecognitionEventLike) => void) | null;
  onerror: ((event: SpeechRecognitionErrorEventLike) => void) | null;
  onend: (() => void) | null;
  start(): void;
  stop(): void;
  abort(): void;
}

type SpeechRecognitionConstructor = new () => SpeechRecognitionLike;

function getSpeechRecognitionCtor(): SpeechRecognitionConstructor | null {
  if (typeof window === "undefined") return null;
  const win = window as unknown as {
    SpeechRecognition?: SpeechRecognitionConstructor;
    webkitSpeechRecognition?: SpeechRecognitionConstructor;
  };
  return win.SpeechRecognition ?? win.webkitSpeechRecognition ?? null;
}

export function detectVoiceCapabilities(): VoiceCapabilityReport {
  if (typeof window === "undefined") {
    return {
      isSecureContext: false,
      hasMediaDevices: false,
      hasSpeechRecognition: false,
      hasSpeechSynthesis: false,
      hasAudioContext: false,
      isStandalonePwa: false,
      availableVoices: [],
      hasIndonesianVoice: false,
    };
  }

  const hasSpeechSynthesis =
    "speechSynthesis" in window && typeof window.speechSynthesis !== "undefined";
  const rawVoices = hasSpeechSynthesis ? window.speechSynthesis.getVoices() : [];
  const availableVoices: BrowserVoiceInfo[] = rawVoices.map((v) => ({
    name: v.name,
    lang: v.lang,
    voiceURI: v.voiceURI,
    localService: v.localService,
  }));

  const hasIndonesianVoice = availableVoices.some((v) =>
    v.lang.toLowerCase().startsWith("id")
  );

  const isStandalonePwa =
    window.matchMedia?.("(display-mode: standalone)")?.matches === true ||
    Boolean((navigator as unknown as { standalone?: boolean }).standalone);

  const hasAudioContext =
    typeof window.AudioContext !== "undefined" ||
    typeof (window as unknown as { webkitAudioContext?: unknown })
      .webkitAudioContext !== "undefined";

  return {
    isSecureContext: Boolean(window.isSecureContext),
    hasMediaDevices: Boolean(navigator.mediaDevices?.getUserMedia),
    hasSpeechRecognition: getSpeechRecognitionCtor() !== null,
    hasSpeechSynthesis,
    hasAudioContext,
    isStandalonePwa,
    availableVoices,
    hasIndonesianVoice,
  };
}

export function mapSpeechErrorToIndonesian(errorCode: string): string {
  switch (errorCode) {
    case "not-allowed":
    case "service-not-allowed":
      return "Izin mikrofon ditolak oleh browser. Aktifkan izin mikrofon di pengaturan situs atau gunakan input teks.";
    case "audio-capture":
      return "Mikrofon tidak ditemukan atau sedang dipakai aplikasi lain.";
    case "no-speech":
      return "Tidak ada suara yang terdeteksi. Coba bicara lebih dekat ke mikrofon.";
    case "network":
      return "Pengenalan suara browser memerlukan koneksi jaringan aktif.";
    case "aborted":
      return "Sesi mendengarkan dibatalkan.";
    default:
      return `Pengenalan suara berhenti (${errorCode || "tidak diketahui"}).`;
  }
}

export interface ActiveVoiceCaptureSession {
  stop: () => void;
  cancel: () => void;
}

export async function startBrowserVoiceCapture(params: {
  language: string;
  onInterim: (text: string) => void;
  onFinal: (text: string) => void;
  onAmplitude: (level: number | null) => void;
  onError: (message: string) => void;
  onEnd: () => void;
}): Promise<ActiveVoiceCaptureSession> {
  const Ctor = getSpeechRecognitionCtor();
  if (!Ctor) {
    throw new Error(
      "Browser ini belum mendukung SpeechRecognition. Gunakan input teks di bawah."
    );
  }
  if (!navigator.mediaDevices?.getUserMedia) {
    throw new Error("Akses mikrofon tidak tersedia di browser ini.");
  }

  let stream: MediaStream | null = null;
  let audioCtx: AudioContext | null = null;
  let rafId: number | null = null;
  let timeoutId: ReturnType<typeof setTimeout> | null = null;
  let cleanedUp = false;

  const cleanup = () => {
    if (cleanedUp) return;
    cleanedUp = true;
    if (rafId !== null) cancelAnimationFrame(rafId);
    if (timeoutId !== null) clearTimeout(timeoutId);
    if (stream) {
      for (const track of stream.getTracks()) {
        track.stop();
      }
      stream = null;
    }
    if (audioCtx && audioCtx.state !== "closed") {
      void audioCtx.close().catch(() => {});
      audioCtx = null;
    }
    params.onAmplitude(null);
  };

  try {
    stream = await navigator.mediaDevices.getUserMedia({ audio: true });
  } catch (err) {
    cleanup();
    const name = err instanceof DOMException ? err.name : "";
    if (name === "NotAllowedError" || name === "PermissionDeniedError") {
      throw new Error(
        "Izin mikrofon ditolak. Izinkan akses mikrofon pada browser untuk menggunakan Mode Suara."
      );
    }
    throw new Error("Mikrofon tidak tersedia atau tidak dapat diakses.");
  }

  // Real amplitude metering via Web Audio API AnalyserNode (no fake wave)
  const AudioCtx =
    window.AudioContext ??
    (window as unknown as { webkitAudioContext?: typeof AudioContext })
      .webkitAudioContext;

  if (AudioCtx && stream) {
    try {
      audioCtx = new AudioCtx();
      const source = audioCtx.createMediaStreamSource(stream);
      const analyser = audioCtx.createAnalyser();
      analyser.fftSize = 256;
      source.connect(analyser);
      const data = new Uint8Array(analyser.frequencyBinCount);

      const tick = () => {
        if (cleanedUp) return;
        analyser.getByteTimeDomainData(data);
        let sum = 0;
        for (let i = 0; i < data.length; i++) {
          const centered = (data[i] - 128) / 128;
          sum += centered * centered;
        }
        const rms = Math.sqrt(sum / data.length);
        params.onAmplitude(Math.min(1, Number((rms * 4).toFixed(3))));
        rafId = requestAnimationFrame(tick);
      };
      rafId = requestAnimationFrame(tick);
    } catch {
      params.onAmplitude(null);
    }
  }

  const recognition = new Ctor();
  recognition.lang = params.language || "id-ID";
  recognition.continuous = true;
  recognition.interimResults = true;
  recognition.maxAlternatives = 1;

  let finalAccumulated = "";

  recognition.onresult = (event) => {
    let interim = "";
    for (let i = event.resultIndex; i < event.results.length; i++) {
      const result = event.results[i];
      const text = result[0]?.transcript ?? "";
      if (result.isFinal) {
        finalAccumulated = `${finalAccumulated} ${text}`.trim();
        params.onFinal(finalAccumulated);
      } else {
        interim = `${interim} ${text}`.trim();
      }
    }
    if (interim) {
      params.onInterim(
        `${finalAccumulated} ${interim}`.trim()
      );
    }
  };

  recognition.onerror = (event) => {
    if (event.error !== "aborted") {
      params.onError(mapSpeechErrorToIndonesian(event.error));
    }
    cleanup();
  };

  recognition.onend = () => {
    cleanup();
    params.onEnd();
  };

  timeoutId = setTimeout(() => {
    try {
      recognition.stop();
    } catch {
      cleanup();
      params.onEnd();
    }
  }, MAX_VOICE_SESSION_SECONDS * 1000);

  recognition.start();

  return {
    stop: () => {
      try {
        recognition.stop();
      } catch {
        cleanup();
        params.onEnd();
      }
    },
    cancel: () => {
      try {
        recognition.abort();
      } finally {
        cleanup();
      }
    },
  };
}

export function speakWithBrowserSynthesis(params: {
  text: string;
  settings: VoiceSettingsConfig;
  onStart?: () => void;
  onEnd?: () => void;
  onError?: (message: string) => void;
}): boolean {
  if (
    typeof window === "undefined" ||
    !("speechSynthesis" in window) ||
    !params.settings.enabled
  ) {
    return false;
  }

  const cleaned = sanitizeSpeechOutputText(params.text);
  if (!cleaned) return false;

  window.speechSynthesis.cancel();
  const utterance = new SpeechSynthesisUtterance(cleaned);
  utterance.lang = params.settings.language || "id-ID";
  utterance.rate = params.settings.rate;
  utterance.pitch = params.settings.pitch;
  utterance.volume = params.settings.volume;

  const voices = window.speechSynthesis.getVoices();
  if (params.settings.preferredVoiceUri) {
    const chosen = voices.find(
      (v) => v.voiceURI === params.settings.preferredVoiceUri
    );
    if (chosen) utterance.voice = chosen;
  } else {
    const idVoice = voices.find((v) =>
      v.lang.toLowerCase().startsWith("id")
    );
    if (idVoice) utterance.voice = idVoice;
  }

  utterance.onstart = () => params.onStart?.();
  utterance.onend = () => params.onEnd?.();
  utterance.onerror = () =>
    params.onError?.("Gagal membacakan respons melalui SpeechSynthesis.");

  window.speechSynthesis.speak(utterance);
  return true;
}

export function stopBrowserSpeech(): void {
  if (typeof window !== "undefined" && "speechSynthesis" in window) {
    window.speechSynthesis.cancel();
  }
}

export function pauseBrowserSpeech(): void {
  if (typeof window !== "undefined" && "speechSynthesis" in window) {
    window.speechSynthesis.pause();
  }
}

export function resumeBrowserSpeech(): void {
  if (typeof window !== "undefined" && "speechSynthesis" in window) {
    window.speechSynthesis.resume();
  }
}
