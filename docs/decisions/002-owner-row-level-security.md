# ADR 002 — Isolasi data pemilik dengan PostgreSQL RLS

- **Tanggal** 16 Desember 2026
- **Status** Login, policy, dan scheduler teruji pada branch terpisah. Policy aktif di Neon production. Pemilik memilih mempertahankan koneksi Vercel yang ada.

## Masalah

JAWIR memverifikasi akun pemilik di Next.js. Koneksi PostgreSQL lama memakai role administrator yang dapat melewati RLS. Pemeriksaan katalog Neon sebelum migrasi menemukan RLS belum aktif pada seluruh tabel berkolom `owner_id` dan tabel `profiles`.

## Keputusan

Gunakan role PostgreSQL `jawir_runtime` untuk aplikasi dan scheduler. Role ini tidak menjadi pemilik tabel, tidak memiliki hak DDL atau `BYPASSRLS`, dan tidak menjadi anggota role administratif. Policy membatasi baca dan tulis ke satu ID pemilik yang ditetapkan di `profiles`. Identitas itu tidak berasal dari input kueri atau setting sesi PostgreSQL. Pemeriksaan Neon Auth dan `OWNER_EMAIL` tetap bertanggung jawab membedakan sesi browser pemilik dari akun lain. Endpoint scheduler tetap memverifikasi `CRON_SECRET` sebelum memakai role runtime.

`jawir_private.workspace_owner_id()` hanya mengembalikan ID profil dari schema aplikasi. `initialize_owner()` mengunci dan membuat profil pertama beserta jejak audit secara atomik. Aplikasi hanya memanggilnya setelah memvalidasi sesi Neon Auth dan `OWNER_EMAIL` yang dikonfigurasi. Kedua fungsi membatasi `search_path`, menyebut schema tabel secara eksplisit, dan hanya dapat dieksekusi oleh role runtime serta administrator fungsi. Kunci migrasi disimpan di lingkungan operator, terpisah dari aplikasi yang dijalankan Vercel.

## Alternatif dan dampak

- Menambahkan `owner_id` pada setiap kueri tetap dipakai untuk kejelasan dan batasan aplikasi. Pengujian katalog menunjukkan filter ini saja belum memenuhi persyaratan Blueprint untuk RLS.
- Memindahkan setiap kueri ke transaksi dengan identitas pengguna atau mengadopsi Neon Data API akan mengubah cara akses database dan menambah alur identitas scheduler. Policy berbasis role dan satu profil cocok dengan batas satu pemilik saat ini. Jika model kepemilikan berubah, keputusan ini harus ditinjau ulang.
- Solusi memakai PostgreSQL dan driver yang sudah tersedia. Tidak ada kuota AI, layanan baru, atau biaya per kueri tambahan dari integrasi baru. Role runtime tetap dipercaya sebagai batas server. Lindungi kredensial seperti kredensial akun pemilik.
