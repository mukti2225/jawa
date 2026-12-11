# JAWIR — MCP Client

Diimplementasikan di `src/core/mcp/client.ts` (`SsrfSafeStreamableHttpTransport`, `JawirMcpClient`).

- **Protokol Didukung:** `2026-07-28`, `2025-11-25`, `2025-06-18`, `2025-03-26`.
- **Transport:** Remote HTTPS Streamable HTTP (`application/json` & `text/event-stream`), kompatibel dengan Next.js App Router dan Vercel serverless tanpa STDIO/subprocess/Docker.
- **Keamanan Jaringan:** Connection-time IP pinning (`node:https` + `assertPublicDnsResolution`), TLS verified (`rejectUnauthorized: true`), penolakan redirect agar token tidak bocor lintas origin, batas ukuran 1.5 MB, timeout 10 detik, serta menonaktifkan `sampling`, `elicitation`, dan `roots`.
