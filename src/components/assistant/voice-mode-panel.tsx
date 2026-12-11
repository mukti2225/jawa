"use client";

import * as React from "react";
import {
  Check,
  Mic,
  MicOff,
  Pause,
  Play,
  RotateCcw,
  Send,
  Square,
  Volume2,
  VolumeX,
  X,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  detectVoiceCapabilities,
  pauseBrowserSpeech,
  resumeBrowserSpeech,
  speakWithBrowserSynthesis,
  startBrowserVoiceCapture,
  stopBrowserSpeech,
  type ActiveVoiceCaptureSession,
} from "@/core/voice/client";
import {
  getMicrophonePermissionGuide,
  isPermissionRelatedVoiceError,
  MAX_VOICE_SESSION_SECONDS,
  canTransitionVoiceState,
  routeVoiceTranscript,
  sanitizeVoiceTranscript,
} from "@/core/voice/pure";
import {
  VOICE_STATE_LABELS,
  type VoiceCapabilityReport,
  type VoiceRouteDecision,
  type VoiceSessionState,
  type VoiceSettingsConfig,
} from "@/core/voice/types";
import { startAgentRunAction } from "@/lib/workspace/agent-actions";
import { createMemoryAction, createTaskAction } from "@/lib/workspace/actions";
import {
  fetchVoiceBriefingSummaryAction,
  searchVoiceKnowledgeAction,
  sendVoiceCommandAction,
} from "@/lib/workspace/voice-actions";

interface VoiceModePanelProps {
  voiceSettings: VoiceSettingsConfig;
}

export function VoiceModePanel({ voiceSettings }: VoiceModePanelProps) {
  const [state, setState] = React.useState<VoiceSessionState>("idle");
  const [caps, setCaps] = React.useState<VoiceCapabilityReport | null>(null);
  const [transcript, setTranscript] = React.useState("");
  const [amplitude, setAmplitude] = React.useState<number | null>(null);
  const [responseText, setResponseText] = React.useState("");
  const [responseSource, setResponseSource] = React.useState<string | null>(null);
  const [muted, setMuted] = React.useState(false);
  const [errorMessage, setErrorMessage] = React.useState<string | null>(null);
  const [pendingCapture, setPendingCapture] = React.useState<
    Extract<VoiceRouteDecision, { kind: "quick_capture" }> | null
  >(null);

  const captureRef = React.useRef<ActiveVoiceCaptureSession | null>(null);
  const submittingRef = React.useRef(false);

  const transition = React.useCallback((next: VoiceSessionState) => {
    setState((prev) => (canTransitionVoiceState(prev, next) ? next : prev));
  }, []);

  React.useEffect(() => {
    const refresh = () => setCaps(detectVoiceCapabilities());
    refresh();
    if (typeof window !== "undefined" && "speechSynthesis" in window) {
      window.speechSynthesis.onvoiceschanged = refresh;
      return () => {
        window.speechSynthesis.onvoiceschanged = null;
      };
    }
  }, []);

  // Stop active microphone tracks & speech on page hide or unmount
  React.useEffect(() => {
    const handleVisibility = () => {
      if (document.hidden && captureRef.current) {
        captureRef.current.cancel();
        captureRef.current = null;
        stopBrowserSpeech();
        transition("cancelled");
      }
    };
    document.addEventListener("visibilitychange", handleVisibility);
    return () => {
      document.removeEventListener("visibilitychange", handleVisibility);
      if (captureRef.current) {
        captureRef.current.cancel();
        captureRef.current = null;
      }
      stopBrowserSpeech();
    };
  }, [transition]);

  const speakResponse = React.useCallback(
    (speechText: string) => {
      if (muted || !voiceSettings.autoSpeak || !voiceSettings.enabled) {
        transition("completed");
        return;
      }
      const started = speakWithBrowserSynthesis({
        text: speechText,
        settings: voiceSettings,
        onStart: () => transition("speaking"),
        onEnd: () => transition("completed"),
        onError: (msg) => {
          setErrorMessage(msg);
          transition("error");
        },
      });
      if (!started) {
        transition("completed");
      }
    },
    [muted, voiceSettings, transition]
  );

  const handleStartListening = async () => {
    if (!voiceSettings.enabled) {
      setErrorMessage("Fitur suara dinonaktifkan di Pengaturan.");
      return;
    }
    if (state === "speaking" || state === "paused") {
      // Prevent feedback loop: stop speech before listening
      stopBrowserSpeech();
    }
    if (captureRef.current) return;

    setErrorMessage(null);
    setPendingCapture(null);
    transition("requesting_permission");

    try {
      const session = await startBrowserVoiceCapture({
        language: voiceSettings.language || "id-ID",
        onInterim: (text) => {
          setTranscript(text);
          transition("listening");
        },
        onFinal: (text) => {
          setTranscript(text);
        },
        onAmplitude: (lvl) => setAmplitude(lvl),
        onError: (msg) => {
          setErrorMessage(msg);
          captureRef.current = null;
          transition("error");
        },
        onEnd: () => {
          captureRef.current = null;
          setAmplitude(null);
          setState((prev) =>
            prev === "listening" || prev === "transcribing"
              ? "reviewing_transcript"
              : prev
          );
        },
      });
      captureRef.current = session;
      transition("listening");
    } catch (err) {
      setErrorMessage(
        err instanceof Error ? err.message : "Gagal mengaktifkan mikrofon."
      );
      transition("error");
    }
  };

  const handleStopListening = () => {
    if (captureRef.current) {
      transition("transcribing");
      captureRef.current.stop();
      captureRef.current = null;
    }
  };

  const handleCancelAll = () => {
    if (captureRef.current) {
      captureRef.current.cancel();
      captureRef.current = null;
    }
    stopBrowserSpeech();
    setAmplitude(null);
    setPendingCapture(null);
    transition("cancelled");
  };

  const executeTranscript = async (rawInput: string) => {
    const clean = sanitizeVoiceTranscript(rawInput);
    if (!clean) {
      setErrorMessage("Transkrip kosong. Ucapkan atau ketik perintah terlebih dahulu.");
      return;
    }
    if (submittingRef.current) return;
    submittingRef.current = true;
    setErrorMessage(null);
    setPendingCapture(null);
    transition("processing");

    try {
      const route = routeVoiceTranscript(clean);

      if (route.kind === "quick_capture") {
        setPendingCapture(route);
        const previewMsg = `Aku menyiapkan usulan ${route.captureType === "task" ? "tugas" : route.captureType === "idea" ? "ide" : route.captureType === "goal" ? "tujuan" : "catatan"}: "${route.title}". Silakan konfirmasi untuk menyimpannya.`;
        setResponseText(previewMsg);
        setResponseSource("Quick Capture Suara · Menunggu Persetujuan");
        transition("awaiting_approval");
        speakResponse(previewMsg);
        return;
      }

      if (route.kind === "briefing") {
        const res = await fetchVoiceBriefingSummaryAction(route.briefingType);
        if (!res.ok) {
          setErrorMessage(res.error);
          transition("error");
          return;
        }
        setResponseText(res.displayText);
        setResponseSource(res.source);
        speakResponse(res.speechText);
        return;
      }

      if (route.kind === "memory_search") {
        const res = await searchVoiceKnowledgeAction(route.query);
        if (!res.ok) {
          setErrorMessage(res.error);
          transition("error");
          return;
        }
        setResponseText(res.displayText);
        setResponseSource(
          `Pencarian Pengetahuan (${res.sourcesCount} sumber, 0 panggilan AI)`
        );
        speakResponse(res.speechText);
        return;
      }

      if (route.kind === "agent") {
        const res = await startAgentRunAction({
          objective: route.objective,
          manualAgentId: route.agentId,
        });
        if (!res.ok) {
          setErrorMessage(res.error);
          transition("error");
          return;
        }
        const summary =
          res.data.outcomeSummary ||
          `Permintaan diteruskan ke agen ${res.data.agentId} (status: ${res.data.status}).`;
        setResponseText(summary);
        setResponseSource(`Agen: ${res.data.agentId}`);
        speakResponse(summary);
        return;
      }

      // General chat command via existing assistant router
      const chatRes = await sendVoiceCommandAction(route.prompt);
      if (!chatRes.ok) {
        setErrorMessage(chatRes.error);
        transition("error");
        return;
      }
      setResponseText(chatRes.content);
      setResponseSource(chatRes.provenance);
      speakResponse(chatRes.content);
    } finally {
      submittingRef.current = false;
    }
  };

  const handleConfirmPendingCapture = async () => {
    if (!pendingCapture) return;
    transition("processing");

    if (pendingCapture.captureType === "task") {
      const res = await createTaskAction({
        title: pendingCapture.title,
        isPriority: false,
      });
      if (!res.ok) {
        setErrorMessage(res.error);
        transition("error");
        return;
      }
    } else {
      const res = await createMemoryAction({
        title: pendingCapture.title,
        content: pendingCapture.content,
        memoryType:
          pendingCapture.captureType === "goal" ? "goal" : "semantic",
        source: "Assistant",
        tags: pendingCapture.captureType === "idea" ? ["ide", "suara"] : ["suara"],
      });
      if (!res.ok) {
        setErrorMessage(res.error);
        transition("error");
        return;
      }
    }

    const doneText = `Berhasil disimpan: ${pendingCapture.title}.`;
    setPendingCapture(null);
    setResponseText(doneText);
    setResponseSource("Tersimpan atas persetujuan pemilik");
    speakResponse(doneText);
  };

  const isListening = state === "listening" || state === "requesting_permission";
  const isSpeaking = state === "speaking";
  const isPaused = state === "paused";

  return (
    <div className="space-y-5 rounded-xl border border-border bg-card p-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-base font-semibold">Mode Suara JAWIR</h2>
          <p className="text-xs text-muted-foreground">
            Status: <strong className="text-foreground">{VOICE_STATE_LABELS[state]}</strong>{" "}
            · Maks. {MAX_VOICE_SESSION_SECONDS} detik per sesi · Audio mentah tidak disimpan
          </p>
        </div>
        <div className="flex items-center gap-2">
          <Button
            type="button"
            variant="outline"
            size="sm"
            className="min-h-11 gap-1.5 sm:min-h-9"
            onClick={() => {
              if (!muted) stopBrowserSpeech();
              setMuted((m) => !m);
            }}
          >
            {muted ? <VolumeX className="size-4" /> : <Volume2 className="size-4" />}
            {muted ? "Suara Dibisukan" : "Suara Aktif"}
          </Button>
        </div>
      </div>

      {/* Secure context & capability warning / fallback notice */}
      {caps && !caps.isSecureContext && (
        <div className="rounded-lg border border-destructive/40 bg-destructive/10 p-3 text-xs text-destructive">
          Akses mikrofon memerlukan koneksi aman (HTTPS) atau localhost. Gunakan input teks di bawah sebagai alternatif.
        </div>
      )}
      {caps && !caps.hasSpeechRecognition && (
        <div className="rounded-lg border border-border bg-surface-subtle p-3 text-xs text-muted-foreground">
          Browser ini tidak mendukung <code>SpeechRecognition</code>. Kamu tetap dapat mengetik perintah di bawah dan mendengarkan respons suara jika didukung.
        </div>
      )}

      {/* Microphone Control & Real Amplitude Meter */}
      <div className="flex flex-col items-center justify-center gap-4 rounded-xl border border-border/70 bg-background/60 p-6 text-center">
        <div className="flex flex-wrap items-center justify-center gap-3">
          {!isListening ? (
            <Button
              type="button"
              onClick={handleStartListening}
              disabled={!voiceSettings.enabled || state === "processing"}
              className="min-h-12 gap-2 px-6 text-sm"
            >
              <Mic className="size-4" />
              Mulai Bicara
            </Button>
          ) : (
            <Button
              type="button"
              variant="destructive"
              onClick={handleStopListening}
              className="min-h-12 gap-2 px-6 text-sm"
            >
              <MicOff className="size-4" />
              Selesai Bicara
            </Button>
          )}

          {(isListening || isSpeaking || isPaused || state === "processing") && (
            <Button
              type="button"
              variant="outline"
              onClick={handleCancelAll}
              className="min-h-12 gap-2"
            >
              <Square className="size-4" />
              Batalkan
            </Button>
          )}
        </div>

        {/* Actual audio amplitude bar (only shown when AnalyserNode reports live values) */}
        {isListening && (
          <div className="w-full max-w-xs space-y-1">
            {amplitude !== null ? (
              <div className="h-2 w-full overflow-hidden rounded-full bg-surface-subtle">
                <div
                  className="h-full bg-primary transition-all duration-75"
                  style={{ width: `${Math.round(amplitude * 100)}%` }}
                />
              </div>
            ) : (
              <p className="text-[11px] text-muted-foreground">
                Mikrofon aktif mendengarkan (pengukur amplitudo tidak tersedia di perangkat ini).
              </p>
            )}
          </div>
        )}

        {/* Quick voice shortcuts */}
        <div className="flex flex-wrap justify-center gap-2 pt-1">
          <Button
            type="button"
            variant="outline"
            size="sm"
            className="min-h-10 text-xs"
            onClick={() => executeTranscript("Bacakan ringkasan pagi")}
          >
            Bacakan Ringkasan Pagi
          </Button>
          <Button
            type="button"
            variant="outline"
            size="sm"
            className="min-h-10 text-xs"
            onClick={() => executeTranscript("Agenda hari ini")}
          >
            Tinjau Agenda
          </Button>
        </div>
      </div>

      {/* Transcript Preview / Manual Fallback Editor */}
      {(voiceSettings.showTranscript ||
        !caps?.hasSpeechRecognition ||
        Boolean(errorMessage)) && (
        <div className="space-y-2">
          <label
            htmlFor="voice-transcript-input"
            className="text-xs font-medium text-foreground"
          >
            Transkrip / Input Teks Perintah (dapat diedit sebelum dikirim)
          </label>
          <div className="flex flex-col gap-2 sm:flex-row">
            <Input
              id="voice-transcript-input"
              value={transcript}
              onChange={(e) => setTranscript(e.target.value)}
              placeholder='Contoh: "JAWIR, catat ide konten carousel minimalis"'
              className="min-h-11 flex-1"
            />
            <Button
              type="button"
              onClick={() => executeTranscript(transcript)}
              disabled={!transcript.trim() || state === "processing"}
              className="min-h-11 gap-2"
            >
              <Send className="size-4" />
              Kirim Perintah
            </Button>
          </div>
        </div>
      )}

      {/* Pending Quick Capture Confirmation */}
      {pendingCapture && (
        <div className="space-y-3 rounded-lg border border-primary/40 bg-primary/5 p-4">
          <p className="text-xs font-semibold uppercase tracking-wider text-primary">
            Konfirmasi Quick Capture Suara
          </p>
          <p className="text-sm font-medium">{pendingCapture.title}</p>
          <div className="flex flex-wrap gap-2">
            <Button
              type="button"
              size="sm"
              className="min-h-11 gap-1.5 sm:min-h-9"
              onClick={handleConfirmPendingCapture}
            >
              <Check className="size-4" />
              Setujui & Simpan
            </Button>
            <Button
              type="button"
              size="sm"
              variant="outline"
              className="min-h-11 gap-1.5 sm:min-h-9"
              onClick={() => {
                setPendingCapture(null);
                transition("cancelled");
              }}
            >
              <X className="size-4" />
              Tolak
            </Button>
          </div>
        </div>
      )}

      {errorMessage && (
        <div className="space-y-3 rounded-lg border border-destructive/40 bg-destructive/10 px-4 py-3 text-xs text-destructive">
          <p>{errorMessage}</p>
          {isPermissionRelatedVoiceError(errorMessage) && (
            <div className="space-y-2 rounded-md border border-border/60 bg-background/80 p-3 text-foreground">
              <p className="font-semibold">Panduan Mengaktifkan Izin Mikrofon:</p>
              <ul className="space-y-1.5 text-muted-foreground">
                {getMicrophonePermissionGuide(caps?.isStandalonePwa).map(
                  (item) => (
                    <li key={item.platform}>
                      <strong className="text-foreground">
                        {item.platform}:
                      </strong>{" "}
                      {item.steps}
                    </li>
                  )
                )}
              </ul>
            </div>
          )}
        </div>
      )}

      {/* Response & TTS Controls */}
      {responseText && (
        <div className="space-y-3 rounded-lg border border-border/70 bg-background/70 p-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="font-mono text-[11px] text-muted-foreground">
              {responseSource ?? "Respons JAWIR"}
            </span>
            <div className="flex flex-wrap items-center gap-1.5">
              {isSpeaking ? (
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  onClick={() => {
                    pauseBrowserSpeech();
                    transition("paused");
                  }}
                >
                  <Pause className="size-3.5" />
                  Jeda
                </Button>
              ) : isPaused ? (
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  onClick={() => {
                    resumeBrowserSpeech();
                    transition("speaking");
                  }}
                >
                  <Play className="size-3.5" />
                  Lanjutkan
                </Button>
              ) : (
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  onClick={() => speakResponse(responseText)}
                >
                  <RotateCcw className="size-3.5" />
                  Putar Ulang
                </Button>
              )}
              {(isSpeaking || isPaused) && (
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  onClick={() => {
                    stopBrowserSpeech();
                    transition("completed");
                  }}
                >
                  <Square className="size-3.5" />
                  Hentikan Suara
                </Button>
              )}
            </div>
          </div>
          <p className="whitespace-pre-wrap text-sm leading-relaxed text-foreground">
            {responseText}
          </p>
        </div>
      )}
    </div>
  );
}
