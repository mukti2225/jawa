"use client";

import {
  getMicrophonePermissionGuide,
  isPermissionRelatedVoiceError,
  mapMediaErrorToIndonesian,
  mapSpeechErrorToIndonesian,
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
  onstart: (() => void) | null;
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

export {
  getMicrophonePermissionGuide,
  isPermissionRelatedVoiceError,
  mapMediaErrorToIndonesian,
  mapSpeechErrorToIndonesian,
};

export interface ActiveVoiceCaptureSession {
  stop: () => void;
  cancel: () => void;
}

export async function testMicrophoneAccess(): Promise<{
  ok: boolean;
  message: string;
}> {
  if (typeof window === "undefined" || !window.isSecureContext) {
    return {
      ok: false,
      message: "Uji mikrofon memerlukan koneksi aman (HTTPS) atau localhost.",
    };
  }
  if (!navigator.mediaDevices?.getUserMedia) {
    return {
      ok: false,
      message: "Browser tidak mendukung navigator.mediaDevices.getUserMedia.",
    };
  }
  try {
    const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
    const tracks = stream.getAudioTracks();
    const label = tracks[0]?.label || "Mikrofon aktif";
    for (const t of stream.getTracks()) {
      t.stop();
    }
    return {
      ok: true,
      message: `Mikrofon terhubung (${label}) dan dilepaskan kembali.`,
    };
  } catch (err) {
    const name = err instanceof DOMException ? err.name : "";
    return { ok: false, message: mapMediaErrorToIndonesian(name) };
  }
}

export async function startBrowserVoiceCapture(params: {
  language: string;
  onStart?: () => void;
  onInterim: (text: string) => void;
  onFinal: (text: string) => void;
  onAmplitude: (level: number | null) => void;
  onError: (message: string) => void;
  onEnd: () => void;
}): Promise<ActiveVoiceCaptureSession> {
  if (typeof window === "undefined" || !window.isSecureContext) {
    throw new Error(
      "Akses mikrofon memerlukan koneksi aman (HTTPS) atau localhost."
    );
  }
  const Ctor = getSpeechRecognitionCtor();
  if (!Ctor) {
    throw new Error(
      "Browser ini belum mendukung SpeechRecognition. Gunakan input teks di bawah."
    );
  }

  let timeoutId: ReturnType<typeof setTimeout> | null = null;
  let cleanedUp = false;

  const cleanup = () => {
    if (cleanedUp) return;
    cleanedUp = true;
    if (timeoutId !== null) clearTimeout(timeoutId);
    params.onAmplitude(null);
  };

  // Start SpeechRecognition synchronously inside the user gesture without holding
  // a competing getUserMedia MediaStream open (prevents Safari/mobile audio-capture locks).
  const recognition = new Ctor();
  recognition.lang = params.language || "id-ID";
  recognition.continuous = false;
  recognition.interimResults = true;
  recognition.maxAlternatives = 1;

  let finalAccumulated = "";

  recognition.onstart = () => {
    params.onStart?.();
  };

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

  try {
    recognition.start();
  } catch (err) {
    cleanup();
    const name = err instanceof DOMException ? err.name : "";
    throw new Error(
      name === "NotAllowedError" || name === "SecurityError"
        ? mapMediaErrorToIndonesian(name)
        : "Gagal memulai pengenalan suara browser. Gunakan input teks di bawah."
    );
  }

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
