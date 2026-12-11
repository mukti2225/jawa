# JAWIR — Tool Observability

- **UI Pengaturan:** `Pengaturan → Sistem → Kemampuan JAWIR` (`/settings/capabilities`) menampilkan daftar alat terdaftar, integrasi terhubung, status penyedia riset, izin, jenis anggaran, dan kegagalan eksekusi terbaru dari `agentSteps`.
- **Budget Accounting:** Utilitas deterministik tidak dicatat sebagai panggilan Gemini AI; fetch eksternal dicatat secara atomik di tabel `aiUsage` Neon.
- **Privasi Log:** Kredensial, token OAuth, dan isi data sensitif tidak pernah disimpan pada log eksekusi.
