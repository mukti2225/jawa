# Document Processing & Parsers — JAWIR (Phase 10C)

## Format & Library Parsing
- **PDF (`unpdf@3.0.0`, MIT):** Ekstraksi teks per halaman (`Halaman 1..N`), maksimal `30` halaman per PDF, deteksi PDF terproteksi password, serta deteksi *scanned PDF* (mengarahkan ke Analisis Visual bila teks minim).
- **DOCX (`mammoth@1.13.1`, BSD-2-Clause):** Ekstraksi teks bersih tanpa mengeksekusi macro.
- **XLSX (`read-excel-file@9.3.25`, MIT):** Pembacaan sheet utama workbook tanpa eksekusi formula/macro.
- **TXT, Markdown, CSV, TSV, JSON:** Parsing teks terstruktur langsung di runtime JS.

## Validasi Keamanan
- Pemeriksaan *magic bytes* (`%PDF-` untuk PDF, `PK` ZIP untuk DOCX/XLSX), penolakan executable (`MZ`/`ELF`), dan batas ukuran (`4 MB` biner, `2 MB` teks).
