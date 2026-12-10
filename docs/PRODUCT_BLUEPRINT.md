Your life, connected.

Dokumen acuan pengembangan • Versi 1.1 • 10 Desember 2026 (ADR-001: Neon PostgreSQL)

Pengguna: satu pemilik akun \| Platform: PWA mobile-first \| Target: biaya operasional Rp0 selama kuota gratis tersedia.

## North Star

JARVIS membantu pemiliknya memahami apa yang terjadi, mengetahui apa yang perlu diperhatikan, dan mengambil tindakan tanpa harus selalu memulai percakapan dengan AI.

## Keputusan inti yang tidak boleh berubah tanpa persetujuan

- Personal, bukan SaaS publik. Tidak ada multi-tenant, pembayaran, atau fitur sosial.

- Proaktif, bukan chatbot sebagai halaman utama.

- Mobile-first, desktop-enhanced; satu codebase dan satu sumber data.

- Free-first, bukan AI yang berjalan terus-menerus.

- Privasi, kontrol pemilik, dan tindakan yang dapat diaudit.

## Cara menggunakan dokumen

Jadikan dokumen ini sumber acuan sebelum menambah fitur, mengubah desain, atau meminta bantuan coding AI. Perubahan arah dicatat sebagai keputusan baru, bukan dilakukan diam-diam.

01 / PRODUCT

# Visi, ruang lingkup & pengalaman

## Masalah yang diselesaikan

Informasi pekerjaan, ide, agenda, dan perkembangan project tersebar di banyak aplikasi. Pemilik harus membuka banyak sumber untuk mengetahui prioritas. JARVIS mengumpulkan sinyal yang relevan, menyimpannya, dan menyajikan tindakan yang jelas.

## Alur penggunaan utama

- Pagi: membaca briefing dan prioritas dari agenda serta tugas.

- Siang: menerima pengingat deadline atau perubahan project yang penting.

- Saat bekerja: mencatat ide, menambah tugas, melihat konteks project, atau memberi perintah singkat.

- Malam: melihat ringkasan aktivitas dan menyiapkan hari berikutnya.

## Batas MVP

| Wajib (P0)                                          | Setelah MVP (P1/P2)                        |
|-----------------------------------------------------|--------------------------------------------|
| Login pribadi, Home, task/project, quick capture    | Knowledge graph visual, pencarian semantik |
| Memory dasar, chat kontekstual, activity log        | Voice assistant, agent room                |
| Scheduler, briefing, deadline reminder              | Workflow builder, integrasi Gmail/Drive    |
| Calendar atau GitHub (mulai satu), pengaturan kuota | Integrasi lanjutan, analitik kehidupan     |

## Non-goals

Tidak membuat ulang ChatGPT, aplikasi produktivitas serba lengkap, sistem pelacak perangkat tanpa izin, agen yang mengirim email atau mengubah data eksternal secara bebas, maupun UI hologram yang mengorbankan kegunaan.

02 / EXPERIENCE

# Desain mobile-first

## Navigasi mobile

| Halaman  | Fungsi                                          |
|----------|-------------------------------------------------|
| Home     | Briefing, perlu perhatian, tindakan cepat.      |
| Activity | Riwayat event, hasil otomatisasi dan kesalahan. |
| Jarvis   | Chat/perintah, saran aksi, konfirmasi.          |
| Memory   | Catatan, ide, project dan pencarian.            |
| Settings | Integrasi, jadwal, kuota, izin dan privasi.     |

## Desktop

Sidebar dan area kerja lebih luas untuk project, konfigurasi otomatisasi, audit log, dan pengelolaan memory. Semua data dan tindakan inti tetap dapat diakses dari mobile.

## Design system

Dark mode awal: base \#101010, surface \#202020, border \#333333, text \#F5F5F5, accent \#B5B8EF. Font Geist atau Inter; grid 8 px, ruang lega, ikon sederhana, kontras memadai.

- Utamakan informasi penting, bukan kumpulan statistik dekoratif.

- Target sentuh minimal 44 × 44 px; navigasi bawah memperhitungkan safe area.

- Uji lebar 360, 390, 768, dan 1440 px; tanpa scroll horizontal yang tidak perlu.

- Sediakan loading, empty, error, offline, dan quota-exhausted state.

## PWA

Manifest, ikon, HTTPS, service worker untuk shell aplikasi; cache data pribadi secara selektif. Push notification dan akses mikrofon membutuhkan dukungan perangkat serta izin. Backend tetap diperlukan ketika aplikasi ditutup.

03 / SYSTEM

# Arsitektur & alur kerja

## Stack awal (usulan)

Next.js App Router + TypeScript + Tailwind CSS + shadcn/ui (Base UI, Nova preset); Neon PostgreSQL + Drizzle ORM / Drizzle Kit + pgvector (untuk memori semantik di masa depan); Neon Auth / Managed Better Auth; Next.js Route Handlers di Vercel; scheduler eksternal untuk otomatisasi terjadwal; arsitektur adapter AI yang provider-agnostic dengan **Google Gemini** (via Vercel AI SDK) sebagai satu-satunya provider awal. Validasi paket, kuota dan ketentuan aktual sebelum deployment. Lihat `docs/decisions/001-neon-database.md`.

## Komponen inti

| Komponen     | Tanggung jawab                                                                             |
|--------------|--------------------------------------------------------------------------------------------|
| Observer     | Sinkronisasi sumber dengan webhook atau polling terjadwal. Normalisasi event, deduplikasi. |
| Memory       | Simpan fakta, catatan, event dan relasi dengan sumber serta waktu.                         |
| Intelligence | Rule engine dahulu; AI bila memerlukan interpretasi atau rangkuman.                        |
| Executor     | Validasi izin, jalankan aksi, simpan status dan hasil.                                     |
| Delivery     | Feed, briefing, notifikasi, dan antarmuka perintah.                                        |

## Alur eksekusi

Event / jadwal / perintah → validasi → simpan event → evaluasi aturan → panggil AI bila perlu → validasi output → persetujuan jika sensitif → eksekusi → audit log → feed/notifikasi.

## Contoh workflow

07.00 WIB: scheduler mengambil tugas dan agenda, menyaring yang relevan, membuat ringkasan via satu panggilan AI bila kuota cukup, lalu menyimpan briefing. Jika AI gagal, gunakan ringkasan berbasis template.

Deadline H-1: rule engine memeriksa tugas belum selesai, membuat satu notifikasi per tugas per ambang waktu. Tidak membutuhkan AI.

GitHub: event commit yang valid memperbarui timeline tanpa AI. Commit ganda diabaikan. Jangan anggap jumlah commit sebagai persentase penyelesaian.

04 / DATA

# Data, keamanan & kontrol

## Skema minimum

| Entitas                   | Field inti (ringkas)                              |
|---------------------------|---------------------------------------------------|
| profiles                  | id, timezone, preferences                         |
| projects / tasks          | owner_id, title, status, due_at, project_id       |
| memories                  | owner_id, content, source, created_at, tags       |
| events                    | source, external_id, payload, occurred_at         |
| briefings / notifications | owner_id, period, content, status                 |
| integrations              | provider, scopes, status, last_sync_at            |
| jobs / action_logs        | type, idempotency_key, status, attempts, error    |
| ai_usage                  | provider, model, tokens, request_count, timestamp |

## Keamanan wajib

- Registrasi publik dinonaktifkan atau dibatasi pada akun pemilik. RLS pada semua tabel personal; uji akses anonim dan akun lain.

- API key AI dan service role hanya di server; token OAuth disimpan aman, scope minimum, bisa dicabut. Jangan masukkan rahasia ke Git.

- Konten eksternal dianggap data tidak tepercaya, bukan instruksi. Validasi output AI dengan schema dan allowlist tool.

- Aksi eksternal yang mengubah data, mengirim pesan, menghapus atau membagikan informasi memerlukan konfirmasi eksplisit.

- Sediakan hapus/export memory, disconnect integrasi, backup, dan log tanpa token rahasia.

Data sensitif tidak otomatis dikirim ke provider AI; memori yang ditandai sensitif dikecualikan dari pemrosesan AI eksternal. (Catatan kebijakan Gemini API Free Tier: prompt, konteks, dan respons dapat ditinjau serta digunakan oleh Google untuk melatih dan meningkatkan modelnya, sehingga hindari mengirim data sensitif atau rahasia pada tier gratis.) Tampilkan sumber dan waktu sinkronisasi; bedakan fakta, inferensi, dan saran.

05 / ECONOMICS

# Free-first & ketahanan sistem

## Kebijakan penggunaan AI

- Gunakan kode untuk CRUD, hitung deadline, sinkronisasi, dan aturan.

- Kirim konteks ringkas dan relevan; cache briefing berdasarkan periode dan perubahan data.

- Mulai dengan satu provider (**Google Gemini** via Vercel AI SDK); interface adapter disiapkan untuk ekspansi di masa depan tanpa mengaktifkan provider lain atau fallback multi-provider terlebih dahulu. Jangan pindah provider untuk mengakali batas layanan.

- Batas awal usulan: 20 request AI/hari, maksimum 3 langkah per tugas agent; dapat dikonfigurasi. Batasi juga token, timeout dan concurrency.

## Simulasi harian

| Pekerjaan                    | Request AI (asumsi) |
|------------------------------|---------------------|
| Briefing pagi + recap malam  | 2                   |
| 10 perintah chat sederhana   | 10                  |
| Deadline, sinkronisasi, CRUD | 0                   |
| Total ilustratif             | 12                  |

Angka ini bukan jaminan kuota. Satu perintah bisa membutuhkan lebih dari satu request. Catat request dan token aktual per provider.

## Ketika layanan gagal

Jika kuota habis, tampilkan status yang jelas, hentikan panggilan baru, gunakan template dan pertahankan CRUD. Jika integrasi gagal, tampilkan data terakhir dan waktu sinkronisasi. Retry terbatas dengan backoff; job harus idempoten agar tidak menghasilkan notifikasi duplikat.

## Batas operasional

Rp0 adalah target, bukan jaminan. Hosting, database, dan scheduler gratis memiliki batas, kemungkinan jeda layanan, serta kebijakan yang dapat berubah. Tidak ada upgrade berbayar otomatis. Dokumentasi resmi untuk pengecekan: neon.com/pricing, vercel.com/pricing, ai.google.dev/gemini-api/docs/rate-limits, serta dokumentasi scheduler eksternal yang dipilih.

06 / DELIVERY

# Roadmap & kriteria selesai

| Tahap              | Deliverable dan acceptance criteria                                                                   |
|--------------------|-------------------------------------------------------------------------------------------------------|
| 1\. Foundation     | Repo, auth pemilik, database/RLS, shell responsif, PWA. Login dan proteksi route berhasil.            |
| 2\. Core workspace | Task/project, quick capture, memory dasar. Data tersimpan dan konsisten lintas perangkat.             |
| 3\. Proactive core | Scheduler, deadline rule, feed, log. Job berjalan saat browser tertutup dan tidak menduplikasi event. |
| 4\. Intelligence   | AI adapter, chat kontekstual, briefing, batas kuota. Fallback template teruji.                        |
| 5\. Integration    | Calendar atau GitHub read-only; token aman, sync dan disconnect teruji.                               |
| 6\. Polish         | Push notification opsional, desktop layout, backup/export, uji mobile dan error state.                |

## Definition of Done MVP

- Satu pemilik dapat login, mencatat ide, mengelola task, dan membaca briefing dari HP.

- Minimal satu otomatisasi berjalan tanpa chat dan tanpa browser aktif.

- Integrasi read-only yang dipilih menampilkan sumber dan waktu sinkronisasi.

- Fitur inti tetap dapat dipakai ketika AI gagal; tidak ada pengeluaran otomatis.

- Uji RLS, idempotensi, zona waktu Asia/Jakarta, kegagalan API, dan tampilan mobile lulus.

## Ukuran keberhasilan pribadi

Evaluasi mingguan: apakah briefing berguna, apakah pengingat tepat waktu, apakah aktivitas otomatis mengurangi perpindahan aplikasi, dan apakah biaya tetap nol? Hindari mengejar jumlah fitur atau chat.

07 / GOVERNANCE

# Aturan pengembangan dengan AI

## Filter sebelum menambah fitur

Apakah fitur membantu memahami aktivitas, mengetahui prioritas, atau mengambil tindakan? Apakah cocok untuk satu pengguna dan mobile? Bisakah dibuat tanpa AI atau dengan biaya lebih rendah? Apakah masuk tahap saat ini? Jika tidak, masukkan backlog dan jangan implementasikan dahulu.

## Instruksi untuk coding agent (salin ke AGENTS.md)

Anda adalah coding agent untuk JARVIS, Personal Intelligence System single-user. Gunakan dokumen blueprint ini sebagai sumber kebenaran produk. Prioritaskan mobile-first PWA, fungsi proaktif, free-first, privasi, dan arsitektur modular. Chat bukan halaman utama. Implementasikan hanya scope tahap yang diminta. Jangan menambah dependensi, integrasi, model berbayar, atau merombak UI/arsitektur tanpa alasan dan persetujuan. Periksa kode yang ada sebelum mengubahnya. Gunakan TypeScript, validasi input, RLS, server-side secrets, dan audit log. Gunakan rule engine sebelum AI. Selesaikan fitur secara bertahap dengan test, lint, typecheck, migration yang aman, serta laporan file yang diubah, risiko, dan pekerjaan tersisa. Jangan menyatakan fitur selesai jika belum diuji.

## Struktur repository (usulan)

src/app/ — halaman dan Route Handlers; src/components/ — UI; src/lib/ — auth, utilitas, AI adapter; src/db/ — koneksi Neon dan schema Drizzle; src/core/ — observer, memory, rules, executor; drizzle/ — SQL migrations; tests/ — pengujian; docs/ — blueprint, ADR, roadmap; AGENTS.md — instruksi coding agent.

## Change control

Catat perubahan besar dalam docs/decisions/ dengan tanggal, masalah, alternatif, keputusan dan dampak biaya/privasi. Pemilik menyetujui perubahan scope. Blueprint diperbarui ketika keputusan resmi berubah.

Status: rancangan awal, belum merupakan implementasi atau hasil pengujian. Pilihan stack, kuota, dan urutan tahap adalah rekomendasi yang bisa disesuaikan.
