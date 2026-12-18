# Penerapan RLS di Neon

## Hasil verifikasi branch uji

- Branch `rls-validation-20261216` diuji pada 16 Desember 2026. Skema untuk migrasi `0019` sampai `0021` sudah ada sebelum tes, sementara jurnal berhenti di `0018`. Kolom, default, indeks, dan constraint terkait dicocokkan sebelum memperbarui jurnal branch uji bersama migrasi `0022`.
- PostgreSQL menerapkan RLS dan `FORCE ROW LEVEL SECURITY` pada 61 dari 61 tabel personal. Role runtime dapat membuat, memperbarui, dan menghapus tugas uji pemilik. PostgreSQL menolak ID pemilik lain. Role uji tanpa policy tidak melihat data meski memiliki izin `SELECT`.
- Route Diagnostik mengalihkan browser anonim ke halaman masuk. Endpoint scheduler menolak permintaan tanpa rahasia atau dengan rahasia yang salah. Dispatch sah menyelesaikan `system_health_check`, menyimpan status `completed`, dan menggunakan nol panggilan AI. Permintaan berulang langsung menerima `429`.
- 148 tes otomatis, lint, typecheck, dan build produksi lulus. Login melalui Neon Auth branch uji berhasil membuka Diagnostik dan menjalankan kueri Neon dengan role runtime terbatas.

## Sebelum rollout

1. Buat branch uji dari parent production dengan masa berlaku. Simpan URL koneksi administrator dan runtime untuk branch itu secara terpisah. Verifikasi hostname sebelum perintah yang mengubah database.
2. Periksa seluruh riwayat Drizzle dan skema yang aktif. Jika objek migrasi lama sudah ada tanpa entri jurnal, cocokkan kolom, default, indeks, dan constraint sebelum mencatat hash serta timestamp dari file migrasi. Jangan menjalankan ulang DDL yang sudah ada.
3. Jalankan migrasi `0022_owner_rls.sql` sebagai administrator dengan `BYPASSRLS` melalui koneksi langsung. Jalankan seluruh pernyataan dan pencatatan jurnal dalam satu transaksi. Migrasi membuat role `jawir_runtime` dengan `NOLOGIN`. Setelah itu, atur `LOGIN` dan kata sandi acak yang unik untuk branch tersebut melalui koneksi administrator, tanpa menuliskan rahasia di repo atau log.
4. Arahkan `DATABASE_URL` aplikasi dan scheduler ke koneksi `jawir_runtime`. Simpan `DATABASE_URL_UNPOOLED` administrator hanya di lingkungan migrasi. Gunakan Neon Auth dan rahasia scheduler milik branch uji. Konfigurasikan `OWNER_EMAIL` untuk workspace baru.
5. Periksa cakupan RLS dan `FORCE ROW LEVEL SECURITY` di katalog. Uji bahwa role runtime tidak bisa melewati RLS atau mewarisi role administratif. Uji baca dan tulis yang sah, penolakan untuk ID berbeda, dan akses dari role tanpa policy. Uji sesi pemilik dengan halaman Diagnostik, pengalihan pengguna anonim, dan satu dispatch scheduler yang benar-benar menyelesaikan `system_health_check` tanpa memakai AI.

## Production dan pemulihan

Pada 16 Desember 2026, branch pemulihan `rls-rollback-20261216` dibuat dari production sebelum migrasi. Migrasi `0022` aktif pada 61 dari 61 tabel personal di Neon production. Koneksi `jawir_runtime` production berhasil membaca satu profil dan tidak memiliki `BYPASSRLS` atau keanggotaan role administrator. Pemilik memilih mempertahankan `DATABASE_URL` Vercel. Deployment yang melayani trafik masih memakai role lama yang dapat melewati RLS.

Setelah pengujian branch lulus, buat titik pemulihan Neon sebelum migrasi production. Validasi skema dan jurnal lagi terhadap parent production. Jalankan migrasi, siapkan kredensial runtime khusus production, lalu rilis aplikasi dengan `DATABASE_URL` baru dan verifikasi sesi serta scheduler. Peran migrasi masih dapat mengakses data untuk pemulihan. Jangan memublikasikan koneksi administrator dalam konfigurasi runtime.

Jika verifikasi gagal, hentikan rollout. Gunakan deployment yang telah diverifikasi sebelumnya sementara masalah diperbaiki, atau pulihkan snapshot pada branch terpisah dan verifikasi sebelum mengalihkan koneksi. Menonaktifkan RLS atau mengubah koneksi aplikasi ke administrator menghapus jaminan isolasi ini.
