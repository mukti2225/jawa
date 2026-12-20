# 003 — Redesain UX: Kejelasan, Onboarding, dan Navigasi

**Tanggal:** 2026-12-20
**Status:** Disetujui owner (pilihan "Onboarding & Beranda" + "Redesain visual lebih besar")

## Masalah
Owner sulit memahami cara memakai JAWIR. Penyebab yang ditemukan di kode:
- Halaman Tugas, Agenda, Planner, dan Produktivitas hanya bisa dicapai dari kartu di Beranda. Sidebar desktop dan navigasi bawah seluler tidak menampilkannya.
- Tidak ada panduan awal atau penjelasan fungsi tiap bagian. Istilah seperti "Ingatan", "Planner", dan "Ringkasan" tidak dijelaskan.
- Warna status hanya ada `success` dan `destructive`, jadi peringatan dan informasi tampil sama.

## Alternatif
1. Redesain total (warna, font, layout baru). Ditolak: risiko regresi besar pada `home-view.tsx` (±1.500 baris) dan `settings-view.tsx` (±2.900 baris).
2. Hanya menambah tooltip. Ditolak: tidak membantu pengguna baru memahami alur.
3. **Dipilih:** perbaikan bertahap pada navigasi, onboarding, halaman Panduan, dan token warna semantik, dengan tema Stitch (cokelat espresso) tetap dipertahankan.

## Keputusan
- Katalog fitur tunggal (`src/lib/i18n/guide.ts`) dipakai oleh sidebar, kartu onboarding, dan halaman `/guide`, sehingga penjelasan tidak berbeda antar tempat.
- Sidebar desktop dikelompokkan: **Hari ini** (Beranda, Tugas, Agenda, Planner, Produktivitas) dan **Pengetahuan** (Proyek, Ingatan), plus Panduan dan Pengaturan.
- Kartu onboarding di Beranda: 4 langkah, dapat ditutup, status disimpan di `localStorage` perangkat.
- Halaman `/guide` (Panduan): peta fitur, contoh kalimat untuk JAWIR, dan istilah.
- Token `info` dan `warning` ditambahkan di `globals.css` untuk terang dan gelap.

## Dampak
- **Biaya:** Rp0. Tidak ada AI, dependensi, atau tabel baru.
- **Privasi:** tidak ada data baru yang dikirim. `localStorage` hanya menyimpan satu penanda boolean.
- **Cakupan:** tidak mengubah logika bisnis, skema database, atau integrasi.
- **Ditunda ke backlog:** redesain `settings-view.tsx` dan pemecahan `home-view.tsx` menjadi komponen yang lebih kecil.
