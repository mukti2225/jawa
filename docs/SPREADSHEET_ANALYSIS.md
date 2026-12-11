# Spreadsheet Analysis — JAWIR (Phase 10C)

## Kalkulasi Deterministik (`parseSpreadsheetRowsSummary`)
Untuk format **XLSX**, **CSV**, dan **TSV**, JAWIR menghitung metrik numerik secara deterministik (0 panggilan Gemini):
- Jumlah baris data (`rowCount`, maks. `2.000` baris) & jumlah kolom (`columnCount`).
- Daftar header (`headers`).
- Untuk setiap kolom numerik: `count`, `sum`, `avg`, `min`, dan `max`.

Model AI hanya digunakan untuk narasi atau interpretasi apabila diminta oleh pengguna melalui `UnifiedComposer`.
