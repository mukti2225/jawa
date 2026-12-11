# Voice Device & Browser Compatibility — JAWIR (Phase 10A)

## Matriks Dukungan Browser
Kemampuan suara dideteksi secara dinamis di sisi klien melalui `detectVoiceCapabilities()`:

| Fitur | Chrome Desktop / Android | Safari macOS / iOS | Browser Tanpa SpeechRecognition |
| :--- | :--- | :--- | :--- |
| `MediaDevices.getUserMedia` (HTTPS) | Didukung | Didukung (memerlukan izin mikrofon per sesi) | Didukung / Bervariasi |
| `SpeechRecognition` / `webkitSpeechRecognition` | Didukung (memerlukan koneksi jaringan) | Dukungan parsial / bervariasi per versi OS | **Fallback Input Teks aktif otomatis** |
| `SpeechSynthesis` (`id-ID`) | Didukung jika suara `id-ID` terpasang | Menggunakan suara sistem yang tersedia | Didukung jika `speechSynthesis` tersedia |
| PWA Standalone | Didukung | Didukung | Didukung dengan text fallback |

## Catatan Pengujian Perangkat Aktual
- Pengujian unit/regresi lokal (`tests/phase10a-voice.test.ts`), ESLint, TypeScript, dan production build telah diverifikasi.
- Pengujian perangkat fisik (Android Chrome PWA, iOS Safari/PWA, macOS Safari/Chrome) memerlukan verifikasi langsung oleh pemilik pada perangkat masing-masing melalui `https://ai-jawir.vercel.app`.
