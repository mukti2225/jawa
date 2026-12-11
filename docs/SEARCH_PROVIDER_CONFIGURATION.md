# JAWIR — Search Provider Configuration

| Provider | Model / Mekanisme | Default | Biaya | Konfigurasi & Kebijakan |
| --- | --- | --- | --- | --- |
| `public_web_reader` | `safePublicFetch()` + `robots.txt` + meta directives | Aktif | Rp0 | Otomatis untuk URL publik HTTP/HTTPS port `80`/`443`; hormati `robots.txt`, `noindex`, `nofollow`, dan `noarchive` |
| `rss` | Parser XML XXE-safe (RSS 2.0 / Atom) | Aktif | Rp0 | Feed XML publik via `safePublicFetch()`; bukan pencarian internet umum |
| `research_cache` | Cache TTL 15 menit per pemilik | Aktif | Rp0 | Melewati penyimpanan cache jika halaman memiliki directive `noarchive` |
| `gemini_grounding` | `AI_SEARCH_MODEL` (`gemini-2.5-flash-lite`) | **Nonaktif** | Free Tier / diblokir jika melebihi kuota gratis | Memerlukan `GEMINI_SEARCH_GROUNDING_ENABLED="true"`; `WEB_SEARCH_ALLOW_PAID="false"` secara default |

## Environment Variables
- `AI_MODEL="gemini-3.5-flash-lite"` — Model utama JAWIR (tidak diganti).
- `AI_SEARCH_MODEL="gemini-2.5-flash-lite"` — Model khusus Web Search melalui Google Search Grounding.
- `GEMINI_SEARCH_GROUNDING_ENABLED="false"` — Opt-in eksplisit sebelum mengaktifkan Google Search Grounding.
- `WEB_SEARCH_ALLOW_PAID="false"` — Menahan penggunaan agar tetap pada batas gratis tanpa billing.

## Persistent Budget Enforcement (Neon PostgreSQL)
- Pencarian web, pembacaan URL, dan pengambilan RSS dihitung secara persisten melalui `checkAtomicSearchBudget()` pada tabel `aiUsage` di Neon PostgreSQL (bukan counter in-memory pada deployment serverless), serta dicatat via `recordAiUsage()`.
- Batas harian per jenis aksi dan batas bulanan gratis (`MONTHLY_FREE_SEARCH_CAP = 200` saat `WEB_SEARCH_ALLOW_PAID="false"`) ditegakkan sebelum memanggil provider eksternal.

> **Kebijakan Free-First:** JAWIR tidak pernah mengaktifkan billing atau Google Search Grounding berbayar secara otomatis tanpa otorisasi eksplisit pemilik. Jika kuota gratis atau otorisasi tidak tersedia, provider diblokir dan sistem tidak pernah mengklaim hasil pencarian internet dari pengetahuan bawaan model.
