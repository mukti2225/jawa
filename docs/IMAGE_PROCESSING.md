# Image Validation & Processing Pipeline — JAWIR (Phase 10B)

## Batas & Validasi (`src/core/visual/pure.ts` & `client-processing.ts`)
- **Format diizinkan:** `image/jpeg`, `image/png`, `image/webp`. SVG dan executable ditolak.
- **Validasi Signature:** Pemeriksaan *magic bytes* (`FF D8 FF`, `89 50 4E 47`, `RIFF....WEBP`) di sisi klien dan server.
- **Batas Upload:** Maksimal **3 gambar** per instruksi, **5 MB** per gambar sebelum kompresi, **2 MB** setelah kompresi, dimensi maksimal **8192×8192** px, dan total piksel maksimal **25 MP**.
- **Pemrosesan Klien:** Resize proporsional (target sisi terpanjang `2048px`, atau `2400px` untuk ekstraksi teks/screenshot troubleshooting), re-encode Canvas (menghapus metadata EXIF/GPS otomatis), serta opsi redaksi bilah atas sebelum dikirim.
