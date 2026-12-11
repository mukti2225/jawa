# Voice Architecture — JAWIR (Phase 10A)

## Prinsip Utama
Mode Suara JAWIR dibangun menggunakan **Web APIs standar browser** (tanpa layanan suara berbayar dan tanpa mengonsumsi kuota Gemini untuk Speech-to-Text maupun Text-to-Speech):

- **Core Pure (`src/core/voice/pure.ts`):** State machine 12 status (`canTransitionVoiceState`), sanitasi transkrip anti-*prompt injection*, pembersih markdown/kode/URL untuk TTS (`sanitizeSpeechOutputText`), validasi pengaturan (`normalizeVoiceSettings`), dan **Voice Command Router** deterministik (`routeVoiceTranscript`).
- **Browser Adapters (`src/core/voice/client.ts`):** Deteksi kapabilitas aktual (`detectVoiceCapabilities`), pengukur amplitudo audio aktual via Web Audio API `AnalyserNode`, `SpeechRecognition` / `webkitSpeechRecognition` (`id-ID`, batas sesi 60 detik), dan `SpeechSynthesis`.
- **UI & Pengaturan:** Panel **Mode Suara** di `/assistant` (`src/components/assistant/voice-mode-panel.tsx`) dan bagian **Suara & Mode Interaksi** di `/settings` (`src/components/settings/voice-settings-panel.tsx`), tersimpan pada `profiles.voice_settings` (`drizzle/0015_oval_forgotten_one.sql`).
