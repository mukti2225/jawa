# Document Intelligence — JAWIR (Phase 10C)

## Format & Kemampuan
- **Format Didukung:** `.txt`, `.md`, `.csv`, `.tsv`, `.json` (maks. 3 dokumen per permintaan, maks. 2 MB per dokumen teks).
- **Spreadsheet Deterministik (`parseSpreadsheetSummary`):** Menghitung jumlah baris, jumlah kolom, header, serta agregasi numerik (`count`, `sum`, `avg`, `min`, `max`) secara deterministik tanpa memanggil Gemini.
- **Keterbatasan:** Format biner seperti PDF dan DOCX tidak diparsing secara otomatis pada fase ini untuk menghindari dependensi/layanan eksternal berbayar; pengguna dapat menyalin teks atau mengekspor ke Markdown/TXT/CSV.
