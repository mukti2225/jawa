# Visual Privacy & Security — JAWIR (Phase 10B)

## Kontrol Privasi & Keamanan
- **Tanpa Penyimpanan Gambar Permanen:** Gambar asli tidak pernah disimpan di database atau object storage; `visual_analyses` hanya mencatat metadata (`mimeType`, dimensi, ukuran, `contentHash`, `redacted`) dan hasil analisis terstruktur.
- **Deteksi Data Sensitif:** `detectSensitiveVisualHints` mendeteksi kata kunci berisiko (`password`, `api_key`, `token`, `.env`, `ktp`, `rekening`) dan memblokir pengiriman sampai pemilik mengonfirmasi bahwa bagian rahasia sudah disensor.
- **Pertahanan Prompt Injection:** Teks yang terlihat di dalam gambar diperlakukan sebagai *untrusted data* pada system prompt dan tidak dapat mengubah izin agen atau aturan sistem.
- **Batasan Etika:** Tidak melakukan identifikasi wajah/biometrik dan tidak menyimpulkan atribut pribadi sensitif.
