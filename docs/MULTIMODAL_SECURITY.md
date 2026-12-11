# Multimodal Security & Privacy — JAWIR (Phase 10D)

## Lapisan Pertahanan
1. **Validasi Independen & Gabungan:** *Magic bytes* gambar, karakter biner dokumen, dan batas total payload.
2. **Untrusted Data Isolation:** Seluruh isi gambar, dokumen, dan transkrip suara ditandai sebagai *untrusted data* pada system prompt dan disanitasi dari pola *prompt injection*.
3. **Deteksi Data Sensitif:** Gambar dengan indikasi password/API key/token/KTP diblokir hingga pemilik mengonfirmasi sensor.
4. **Tanpa Penyimpanan Biner Permanen:** Audio mentah, gambar Base64, dan berkas dokumen asli tidak disimpan permanen di database atau filesystem serverless.
5. **AI Budget & Approval:** Semua panggilan melewati `checkAtomicAiBudget` (`gemini-3.5-flash-lite`) dan mutasi tetap memerlukan persetujuan pemilik.
