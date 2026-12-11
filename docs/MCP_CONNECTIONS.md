# JAWIR — MCP Connections

Konfigurasi disimpan di tabel Neon `mcp_servers` dan `mcp_tools` (`src/db/schema.ts`, `src/core/mcp/registry.ts`).

## Prosedur Menambahkan Server Baru Secara Aman
1. Buka **Pengaturan → Sistem → Kemampuan JAWIR → Koneksi MCP** (`/settings/capabilities/mcp`).
2. Masukkan nama, endpoint `https://` publik (port 443), dan token opsional (disimpan terenkripsi AES-256-GCM).
3. Klik **Uji & Perbarui** untuk negosiasi protokol dan *tool discovery* (`tools/list`).
4. Periksa klasifikasi risiko tiap tool (`read_only`, `low/medium/high_risk_mutation`; `unknown_risk` diblokir otomatis) lalu aktifkan hanya tool yang diperlukan.
5. Gunakan tombol **Putus** untuk mencabut akses dan membatalkan pending approvals terkait.
