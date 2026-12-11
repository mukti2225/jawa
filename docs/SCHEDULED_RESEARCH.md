# JAWIR — Scheduled Research

- **Job ID:** `run_scheduled_research` terdaftar di `src/core/jobs/registry.ts` (menggunakan dispatcher `POST /api/cron/dispatch` dan `cron-job.org` yang sudah ada).
- **Default State:** `defaultEnabled: false` — tidak berjalan otomatis sebelum diaktifkan dan diotorisasi pemilik.
- **Timezone:** Jadwal pengguna dievaluasi dalam `Asia/Jakarta` (WIB), timestamp disimpan dalam UTC.
- **Privacy & Mutations:** Hanya membaca sumber publik/RSS yang diotorisasi dan menyiapkan draft riset tanpa mutasi eksternal.
