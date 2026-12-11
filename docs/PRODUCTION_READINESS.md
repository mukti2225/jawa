# JAWIR — Production Readiness & Verification Matrix (Phase 11C.1)

## 1. Status Fitur Aktual
- **Chat Teks, Konteks Personal, & Markdown:** **Verified Working** (terhubung ke Neon + `gemini-3.5-flash-lite` + `MarkdownContent`).
- **Google Calendar Read & Action Proposal:** **Verified Working** (`GET /primary/events` HTTP 200 live + Gemini `proposeCalendarEvent` proposal).
- **Google Calendar Live Write Mutation:** **Not Tested Live** (menunggu persetujuan eksplisit pemilik di UI chat untuk menghindari mutasi kalender pribadi).
- **Voice Input (`SpeechRecognition`):** **Fixed in Code — Needs Physical Device Verification** (`startBrowserVoiceCapture` kini sinkron di user gesture; tombol **Uji Mikrofon** tersedia di `/settings` & `/settings/diagnostics`).
- **Web Push & Scheduler:** **Blocked by Environment Flags** (`WEB_PUSH_ENABLED="false"`, `SCHEDULER_ENABLED` belum diset; VAPID keys & `CRON_SECRET` sudah ada). Gunakan `/settings/diagnostics` → **Kirim Notifikasi Pengujian** setelah mengaktifkan flag.
- **Google Search Grounding:** **Blocked (Free Tier)** (`GEMINI_SEARCH_GROUNDING_ENABLED="false"`).
- **Public Web Reader & RSS:** **Verified Working** (`safePublicFetch` live test pada `example.com` & `nextjs.org/feed.xml`).
- **MCP Integration:** **Verified (Unit/Build) — Live Remote Server Not Tested** (belum ada server eksternal yang diotorisasi).

## 2. Checklist Pengujian Perangkat Fisik (Untuk Pemilik)
- [ ] **Android Chrome & Android PWA:** Uji tombol mikrofon (`id-ID`), izinkan notifikasi, lalu tekan **Kirim Notifikasi Pengujian** di `/settings/diagnostics`.
- [ ] **macOS Chrome & macOS Safari:** Uji **Uji Mikrofon**, buat agenda uji di `/assistant`, lalu tekan **Setujui** untuk verifikasi `POST /primary/events`.
- [ ] **iOS Safari (PWA Terinstal):** Uji keyboard mobile pada chat composer dan izin notifikasi PWA.
