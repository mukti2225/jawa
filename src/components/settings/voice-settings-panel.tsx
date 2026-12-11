"use client";

import * as React from "react";
import { Mic, Volume2, VolumeX } from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  detectVoiceCapabilities,
  speakWithBrowserSynthesis,
  stopBrowserSpeech,
  testMicrophoneAccess,
} from "@/core/voice/client";
import type {
  VoiceCapabilityReport,
  VoiceSettingsConfig,
} from "@/core/voice/types";
import { updateVoiceSettingsAction } from "@/lib/workspace/voice-actions";
import { cn } from "cn";

interface VoiceSettingsPanelProps {
  initialSettings: VoiceSettingsConfig;
}

export function VoiceSettingsPanel({ initialSettings }: VoiceSettingsPanelProps) {
  const [settings, setSettings] =
    React.useState<VoiceSettingsConfig>(initialSettings);
  const [caps, setCaps] = React.useState<VoiceCapabilityReport | null>(null);
  const [saving, setSaving] = React.useState(false);
  const [testingSpeech, setTestingSpeech] = React.useState(false);
  const [feedback, setFeedback] = React.useState<{
    type: "ok" | "error";
    message: string;
  } | null>(null);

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

  const [testingMic, setTestingMic] = React.useState(false);

  const handleSave = async () => {
    setSaving(true);
    setFeedback(null);
    const res = await updateVoiceSettingsAction(settings);
    setSaving(false);
    if (!res.ok) {
      setFeedback({ type: "error", message: res.error });
      return;
    }
    setSettings(res.settings);
    setFeedback({
      type: "ok",
      message: "Pengaturan suara berhasil disimpan.",
    });
  };

  const handleTestVoice = () => {
    if (testingSpeech) {
      stopBrowserSpeech();
      setTestingSpeech(false);
      return;
    }
    const started = speakWithBrowserSynthesis({
      text: "Halo, aku JAWIR. Mode suara siap membantu pekerjaan dan catatan pribadimu dalam Bahasa Indonesia.",
      settings,
      onStart: () => setTestingSpeech(true),
      onEnd: () => setTestingSpeech(false),
      onError: (msg) => {
        setTestingSpeech(false);
        setFeedback({ type: "error", message: msg });
      },
    });
    if (!started) {
      setFeedback({
        type: "error",
        message: "SpeechSynthesis tidak tersedia atau fitur suara sedang nonaktif.",
      });
    }
  };

  return (
    <section
      id="voice"
      className="space-y-4 rounded-xl border border-border bg-card p-5"
    >
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h2 className="flex items-center gap-2 text-base font-semibold">
            <Mic className="size-4 text-primary" />
            Suara & Mode Interaksi (Phase 10A)
          </h2>
          <p className="mt-1 text-xs text-muted-foreground">
            Menggunakan API suara bawaan browser (Rp0, tanpa panggilan AI tambahan untuk STT/TTS). Audio mentah tidak pernah disimpan.
          </p>
        </div>
        <button
          type="button"
          role="switch"
          aria-checked={settings.enabled}
          onClick={() =>
            setSettings((prev) => ({ ...prev, enabled: !prev.enabled }))
          }
          className={cn(
            "min-h-11 rounded-lg border px-3 font-mono text-xs transition-colors sm:min-h-9",
            settings.enabled
              ? "border-lavender/50 bg-lavender/15 text-foreground"
              : "border-border bg-surface-subtle text-muted-foreground"
          )}
        >
          {settings.enabled ? "Aktif" : "Nonaktif"}
        </button>
      </div>

      {caps && (
        <div className="rounded-lg border border-border/60 bg-background/60 p-3 text-xs text-muted-foreground">
          <p>
            <strong className="text-foreground">Deteksi Browser:</strong>{" "}
            SpeechRecognition{" "}
            {caps.hasSpeechRecognition ? "Tersedia" : "Tidak didukung (fallback teks aktif)"}{" "}
            · SpeechSynthesis{" "}
            {caps.hasSpeechSynthesis ? "Tersedia" : "Tidak tersedia"} · Suara
            id-ID:{" "}
            {caps.hasIndonesianVoice
              ? "Tersedia"
              : "Belum terdeteksi di perangkat ini (menggunakan suara default browser)"}
          </p>
          <div className="mt-2">
            <Button
              type="button"
              size="sm"
              variant="outline"
              disabled={testingMic}
              onClick={async () => {
                setTestingMic(true);
                const res = await testMicrophoneAccess();
                setTestingMic(false);
                setFeedback({
                  type: res.ok ? "ok" : "error",
                  message: res.message,
                });
              }}
              className="min-h-9 text-xs"
            >
              {testingMic ? "Menguji Mikrofon..." : "Uji Mikrofon"}
            </Button>
          </div>
        </div>
      )}

      <div className="grid gap-4 sm:grid-cols-2">
        <div className="space-y-1.5">
          <label
            htmlFor="voice-lang"
            className="text-xs font-medium text-foreground"
          >
            Bahasa Pengenalan & Suara
          </label>
          <select
            id="voice-lang"
            value={settings.language}
            onChange={(e) =>
              setSettings((prev) => ({ ...prev, language: e.target.value }))
            }
            className="min-h-11 w-full rounded-md border border-border bg-background px-3 text-xs"
          >
            <option value="id-ID">Bahasa Indonesia (id-ID)</option>
            <option value="en-US">English (en-US)</option>
          </select>
        </div>

        <div className="space-y-1.5">
          <label
            htmlFor="voice-uri"
            className="text-xs font-medium text-foreground"
          >
            Pilihan Suara Perangkat
          </label>
          <select
            id="voice-uri"
            value={settings.preferredVoiceUri ?? ""}
            onChange={(e) =>
              setSettings((prev) => ({
                ...prev,
                preferredVoiceUri: e.target.value || null,
              }))
            }
            className="min-h-11 w-full rounded-md border border-border bg-background px-3 text-xs"
          >
            <option value="">Otomatis (utamakan id-ID jika tersedia)</option>
            {caps?.availableVoices.map((v) => (
              <option key={v.voiceURI} value={v.voiceURI}>
                {v.name} ({v.lang})
              </option>
            ))}
          </select>
        </div>

        <div className="space-y-1.5">
          <label className="text-xs font-medium text-foreground">
            Kecepatan Bicara ({settings.rate}x)
          </label>
          <input
            type="range"
            min={0.6}
            max={1.5}
            step={0.05}
            value={settings.rate}
            onChange={(e) =>
              setSettings((prev) => ({
                ...prev,
                rate: Number(e.target.value),
              }))
            }
            className="w-full accent-lavender"
          />
        </div>

        <div className="space-y-1.5">
          <label className="text-xs font-medium text-foreground">
            Nada Suara ({settings.pitch}) · Volume (
            {Math.round(settings.volume * 100)}%)
          </label>
          <div className="grid grid-cols-2 gap-2">
            <input
              type="range"
              aria-label="Nada suara"
              min={0.7}
              max={1.4}
              step={0.05}
              value={settings.pitch}
              onChange={(e) =>
                setSettings((prev) => ({
                  ...prev,
                  pitch: Number(e.target.value),
                }))
              }
              className="w-full accent-lavender"
            />
            <input
              type="range"
              aria-label="Volume suara"
              min={0}
              max={1}
              step={0.05}
              value={settings.volume}
              onChange={(e) =>
                setSettings((prev) => ({
                  ...prev,
                  volume: Number(e.target.value),
                }))
              }
              className="w-full accent-lavender"
            />
          </div>
        </div>
      </div>

      <div className="flex flex-col gap-2 pt-1 text-xs text-muted-foreground">
        <label className="flex min-h-10 cursor-pointer items-center gap-2">
          <input
            type="checkbox"
            checked={settings.autoSpeak}
            onChange={(e) =>
              setSettings((prev) => ({ ...prev, autoSpeak: e.target.checked }))
            }
            className="size-4 accent-lavender"
          />
          Bacakan respons JAWIR secara otomatis di Mode Suara
        </label>
        <label className="flex min-h-10 cursor-pointer items-center gap-2">
          <input
            type="checkbox"
            checked={settings.showTranscript}
            onChange={(e) =>
              setSettings((prev) => ({
                ...prev,
                showTranscript: e.target.checked,
              }))
            }
            className="size-4 accent-lavender"
          />
          Tampilkan pratinjau transkripsi untuk ditinjau sebelum dikirim
        </label>
        <label className="flex min-h-10 cursor-pointer items-center gap-2">
          <input
            type="checkbox"
            checked={settings.saveTranscriptHistory}
            onChange={(e) =>
              setSettings((prev) => ({
                ...prev,
                saveTranscriptHistory: e.target.checked,
              }))
            }
            className="size-4 accent-lavender"
          />
          Izinkan penyimpanan teks transkrip ke riwayat percakapan (audio mentah tetap tidak disimpan)
        </label>
      </div>

      {feedback && (
        <p
          className={cn(
            "text-xs",
            feedback.type === "ok" ? "text-foreground" : "text-destructive"
          )}
        >
          {feedback.message}
        </p>
      )}

      <div className="flex flex-wrap gap-2 pt-2">
        <Button
          type="button"
          onClick={handleSave}
          disabled={saving}
          className="min-h-11"
        >
          {saving ? "Menyimpan..." : "Simpan Pengaturan Suara"}
        </Button>
        <Button
          type="button"
          variant="outline"
          onClick={handleTestVoice}
          className="min-h-11 gap-2"
        >
          {testingSpeech ? (
            <>
              <VolumeX className="size-4" />
              Hentikan Uji Suara
            </>
          ) : (
            <>
              <Volume2 className="size-4" />
              Uji Suara JAWIR
            </>
          )}
        </Button>
      </div>
    </section>
  );
}
