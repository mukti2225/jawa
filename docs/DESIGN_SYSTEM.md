# JAWIR AI — Design System (Google Stitch Reference)

Berdasarkan referensi desain Google Stitch pada `docs/redesain/stitch_jawir_ai_mobile_redesign/`.

## 1. Palet Warna

### Light Mode (Default Stitch Reference)
- `primary`: `#432A1E` (Espresso Brown) · `on-primary`: `#FFFFFF`
- `secondary`: `#F3EFEA` · `secondary-foreground`: `#432A1E`
- `background` / `surface`: `#FFFFFF` · `surface-subtle`: `#F9F9F8` · `muted`: `#F3F2F0`
- `foreground`: `#1E1B1A` · `muted-foreground`: `#504440`
- `border`: `#E4E2DF`
- `success`: `#2D6A4F` (`success-container`: `#E6F4EA`)
- `warning`: `#8A5A00` (`warning-container`: `#FFF4DC`) — kuota habis, perlu perhatian
- `info`: `#1F5D8A` (`info-container`: `#E4F0FA`) — status offline dan informasi netral
- `destructive`: `#BA1A1A`

### Dark Mode
- `primary`: `#E6BEAD` · `on-primary`: `#432A1F`
- `secondary`: `#55463F` · `secondary-foreground`: `#F4DED5`
- `background`: `#161312` · `surface`: `#1E1B1A` · `surface-subtle`: `#221F1E`
- `foreground`: `#E9E1DE` · `muted-foreground`: `#D4C3BD`
- `border`: `#504440`
- `warning`: `#F2C36B` (`warning-container`: `#3A2D10`) · `info`: `#9CCAF0` (`info-container`: `#17303F`)

## 2. Tipografi
- **Sans / Heading / Body:** `Inter` (`--font-inter`)
- **Monospace:** `JetBrains Mono` (`--font-jetbrains-mono`)

## 3. Navigasi & Layout
- **Prinsip kejelasan (ADR 003):** setiap halaman utama harus bisa dicapai dari navigasi, punya satu kalimat tujuan, dan memakai istilah yang dijelaskan di `/guide`. Teks penjelasan berasal dari satu sumber: `src/lib/i18n/guide.ts`.
- **Desktop Sidebar:** dikelompokkan menjadi **Hari ini** (Beranda, Tugas, Agenda, Planner, Produktivitas), **Pengetahuan** (Proyek, Ingatan), dan **Sistem** (Pengaturan, Panduan). Tiap tautan memuat tujuan halaman sebagai tooltip.
- **Panduan (`/guide`):** alur pemakaian pagi/siang/malam, peta fitur dengan contoh kalimat untuk JAWIR, dan daftar istilah. Tombol bantuan (`?`) ada di header Beranda dan header seluler.
- **Petunjuk halaman (`PageHint`):** Tugas, Agenda, Planner, Produktivitas, dan Ingatan menampilkan satu kalimat tujuan halaman (kotak `info`) dengan tautan ke `/guide#<fitur>`. Deskripsi header halaman lain memakai bahasa sehari-hari, bukan istilah teknis seperti "deterministik" atau "ternormalisasi".
- **Onboarding:** kartu **Mulai dari sini** di Beranda berisi 4 langkah, dapat ditutup, dan status tutupnya hanya disimpan di perangkat (`localStorage`).
- **Navigasi bawah seluler:** Panel mengambang dengan ikon dan label **Beranda**, **Proyek**, **Ingatan**, dan **Pengaturan**, serta tombol **JAWIR** terpisah. Bagian Beranda juga menandai halaman agenda, tugas, dan produktivitas. Navigasi disembunyikan saat keyboard aktif atau ketika membuka `/assistant`.
- **Desktop Sidebar:** Sidebar persisten `w-60` dengan logo `J` + `Jawir ai`, tombol pill `"Tanya JAWIR"` / `"Obrolan Baru"`, nav pill bulat, dan footer profil pemilik.
- **Beranda (`/`):** Header berisi nama, tanggal, dan notifikasi. Kartu **Ringkasan hari ini** memakai warna utama, diikuti pintasan berikon untuk menambah tugas, agenda, proyek, dan ingatan. Kartu agenda dan tugas tersusun vertikal di HP dan berdampingan pada layar yang lebih lebar.
- **Obrolan JAWIR (`/assistant`):** Header percakapan 3 bagian (`Kembali`/`Riwayat`, `Obrolan JAWIR`, `Obrolan Baru`), bubble pengguna kanan (`bg-primary`), kartu respons asisten kiri dengan avatar `J` + `MarkdownContent`, bagian expandable `Konteks & Sumber`, dan komposer tetap di bawah.
- **Ingatan (`/memory`):** Filter scope (`Semua Scope`, `Global Memory`, `Proyek`), filter kategori, banner `Rekomendasi Konsolidasi` untuk duplikat/kedaluwarsa, serta tombol `Arsipkan` untuk menjaga ingatan tetap relevan dan ringkas.
