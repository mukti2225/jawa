# Attachment Lifecycle — JAWIR (Phase 10D)

## Status Siklus Hidup Lampiran
`selected` (Dipilih) → `validating` (Memvalidasi) → `ready` (Siap Dikirim) → `processing` (Sedang Diproses) → `processed` (Selesai Diproses) / `failed` (Gagal) / `removed` (Dihapus) / `expired` (Kedaluwarsa).

## Batas Gabungan (`validateMixedAttachmentBatch`)
- Maksimal **3 gambar** + **3 dokumen** per instruksi.
- Total ukuran gabungan maksimal **3.8 MB** agar kompatibel dengan batas payload Vercel Serverless.
- Total piksel gabungan maksimal **25 MP**; total teks dokumen gabungan maksimal **150.000 karakter**.
- Jika lampiran lama sudah dihapus atau kedaluwarsa, sistem meminta unggah ulang tanpa mengarang isi.
