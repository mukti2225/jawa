# JAWIR — Localization Architecture (`id-ID`)

**Last Updated:** 2026-12-11 (Phase 08A.1)

## Defaults

- **Locale:** `id-ID`
- **HTML Document Language:** `<html lang="id">`
- **Timezone:** `Asia/Jakarta` (WIB)
- **Currency:** `IDR` (`Rp150.000`)
- **Database Storage:** UTC timestamps and internal English identifiers/enums are preserved untouched in PostgreSQL. Translation happens strictly at the presentation layer.

## Core Modules

- `src/lib/i18n/format.ts` — Pure `id-ID` formatters (`formatJakartaDate`, `formatJakartaShortDate`, `formatJakartaTime`, `formatJakartaTimestamp`, `formatRelativeTimeId`, `formatNumberId`, `formatCurrencyIdr`, `formatPercentId`, `getGreetingId`, `getDueThresholdId`).
- `src/lib/i18n/id.ts` — Centralized Indonesian terminology dictionary (`ID_TERMS`), `{param}` interpolation (`formatTemplate`), and presentation-layer translators (`translateStatusId`, `translatePriorityId`).

## Standard Terminology

| English | Bahasa Indonesia |
| --- | --- |
| Home | Beranda |
| Activity | Aktivitas |
| Assistant | JAWIR |
| Memory | Ingatan |
| Projects | Proyek |
| Tasks | Tugas |
| Goals | Tujuan |
| Settings | Pengaturan |
| Morning Briefing | Ringkasan Pagi |
| Midday Check | Evaluasi Siang |
| Daily Recap | Ringkasan Harian |
| Weekly Review | Evaluasi Mingguan |
| Needs Attention | Perlu Perhatian |
| Recommendations | Rekomendasi |
| Quick Capture | Catat Cepat |
| Agent Mode | Mode Agen |
| Awaiting Approval | Menunggu Persetujuan |
| Approve / Reject | Setujui / Tolak |
| Cancel / Retry / Save | Batalkan / Coba Lagi / Simpan |
