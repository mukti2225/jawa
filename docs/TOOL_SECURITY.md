# JAWIR — Tool Security

- **Owner Isolation:** Seluruh query Neon difilter berdasarkan `ownerId`.
- **No Arbitrary Execution:** Kalkulator (`executeCalculator`), tanggal/waktu (`executeDateTimeUtility`), pemroses data, dan teks berjalan deterministik tanpa `eval`, shell, atau SQL dinamis.
- **SSRF & XXE:** `read_public_web` dan `fetch_rss_feed` menggunakan `safePublicFetch()` (connection-time IP pinning, port `80`/`443`, TLS verified, limit 1.5 MB).
- **Gmail & Drive Boundary:** Tidak diekspos ke model AI maupun agent handoffs.
- **Untrusted Data:** Seluruh hasil web/dokumen dibungkus `frameUntrustedData()`.
