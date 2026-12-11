# JAWIR — Research Security & SSRF Protection

Diimplementasikan di `src/core/research/ssrf.ts` (`validatePublicUrl`, `isPrivateOrReservedIp`, `assertPublicDnsResolution`, `createPinnedLookup`, `safePublicFetch`):
- **Protocol & Port Allowlist:** Hanya `http:` dan `https:` pada port standar (`80` dan `443`).
- **Blocked Targets:** `localhost`, `.local`, `.internal`, `127.0.0.0/8`, `10.0.0.0/8`, `172.16.0.0/12`, `192.168.0.0/16`, CGNAT `100.64.0.0/10`, cloud metadata `169.254.169.254`, IPv6 `::1`, `fc00::/7`, `fe80::/10`, `::ffff:127.0.0.1`, serta IP terenkode desimal/heksadesimal/oktal.
- **Connection-Time IP Pinning & Anti-DNS Rebinding:** `safePublicFetch()` menggunakan `node:http` / `node:https` dengan `createPinnedLookup()` untuk mengikat koneksi TCP langsung ke alamat IP publik hasil `assertPublicDnsResolution()`, memverifikasi sertifikat TLS (`rejectUnauthorized: true`), menerapkan timeout 8 detik, validasi ulang manual di setiap redirect (maks 3 hop), serta tanpa meneruskan cookies atau authorization headers internal.
- **Streaming & Decompressed Size Limits:** Batas ukuran respons streaming dan hasil dekompresi `zlib` maksimal 1.5 MB, serta allowlist `Content-Type`.
- **Granular Source Handling & Citation Verification:** `PublicWebReader` memeriksa `robots.txt` (`isAllowedByRobotsTxt()`) serta membedakan directive `noindex`, `nofollow`, dan `noarchive` (halaman `noarchive` tidak disimpan ke cache). Sitasi hanya dianggap terverifikasi jika lolos `hasVerifiedCitationEvidence()`.
- **XXE & Untrusted Data:** Parser RSS menolak `<!DOCTYPE` / `<!ENTITY`, dan seluruh isi web/RSS dibungkus `frameUntrustedData()`.
