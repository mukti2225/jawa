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
- `destructive`: `#BA1A1A`

### Dark Mode
- `primary`: `#E6BEAD` · `on-primary`: `#432A1F`
- `secondary`: `#55463F` · `secondary-foreground`: `#F4DED5`
- `background`: `#161312` · `surface`: `#1E1B1A` · `surface-subtle`: `#221F1E`
- `foreground`: `#E9E1DE` · `muted-foreground`: `#D4C3BD`
- `border`: `#504440`

## 2. Tipografi
- **Sans / Heading / Body:** `Inter` (`--font-inter`)
- **Monospace:** `JetBrains Mono` (`--font-jetbrains-mono`)

## 3. Navigasi & Layout
- **Mobile Bottom Navigation:** Floating pill (`rounded-full border border-border bg-surface p-1.5 grid grid-cols-4`) untuk **Beranda**, **Proyek**, **Ingatan**, **Pengaturan** + tombol bulat terpisah **JAWIR AI** (`bg-primary text-primary-foreground rounded-full`). Disembunyikan pada `/assistant` agar komposer obrolan tetap di bawah.
- **Desktop Sidebar:** Sidebar persisten `w-60` dengan logo `J` + `Jawir ai`, tombol pill `"Tanya JAWIR"` / `"Obrolan Baru"`, nav pill bulat, dan footer profil pemilik.
- **Beranda (`/`):** Greeting header dengan inisial avatar + bel notifikasi, kartu hero `Ringkasan Hari Ini` (progress bar + emblem `J` + badge `Aktif`), serta grid 2×2 (mobile) / 4-kolom (desktop) `Fokus Hari Ini` dengan ring progres SVG.
- **Obrolan JAWIR (`/assistant`):** Header percakapan 3 bagian (`Kembali`/`Riwayat`, `Obrolan JAWIR`, `Obrolan Baru`), bubble pengguna kanan (`bg-primary`), kartu respons asisten kiri dengan avatar `J` + `MarkdownContent`, bagian expandable `Konteks & Sumber`, dan komposer tetap di bawah.
- **Ingatan (`/memory`):** Filter scope (`Semua Scope`, `Global Memory`, `Proyek`), filter kategori, banner `Rekomendasi Konsolidasi` untuk duplikat/kedaluwarsa, serta tombol `Arsipkan` untuk menjaga ingatan tetap relevan dan ringkas.
