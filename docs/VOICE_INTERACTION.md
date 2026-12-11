# Voice Interaction & Routing — JAWIR (Phase 10A)

## Alur Percakapan & Perintah
1. **Mulai Bicara:** Pemilik menekan tombol mikrofon (`Mulai Bicara`), memicu permintaan izin eksplisit browser.
2. **Transkripsi & Tinjauan:** Hasil *interim* dan *final* ditampilkan agar dapat diedit sebelum dikirim (`showTranscript`).
3. **Deterministic Voice Command Router:**
   - **Quick Capture:** `"JAWIR, catat ide..."`, `"JAWIR, buatkan tugas..."`, `"JAWIR, ingat..."`, `"JAWIR, catat tujuan..."` → menampilkan kartu konfirmasi (`Setujui & Simpan` / `Tolak`) sebelum menulis ke database.
   - **Voice Briefing:** `"Bacakan ringkasan pagi"`, `"Agenda hari ini"`, `"Ringkasan harian"`, `"Evaluasi mingguan"` → mengambil ringkasan tersimpan atau tugas aktif (`0` panggilan Gemini).
   - **Pencarian Ingatan:** `"Cari ingatan tentang..."` → menjalankan Hybrid Knowledge Retrieval (`0` panggilan Gemini).
   - **Agen Khusus & Chat:** Diteruskan ke `startAgentRunAction` atau `sendVoiceCommandAction` sesuai AI Budget Manager Phase 08E.
4. **Text-to-Speech (TTS):** Membacakan respons dalam Bahasa Indonesia (`id-ID`) dengan kontrol Putar Ulang, Jeda, Lanjutkan, Hentikan Suara, dan Bisukan. Mikrofon tidak pernah diaktifkan bersamaan saat JAWIR sedang berbicara (`speaking -> listening` diblokir oleh state machine).
