# JAWIR — Web Search Architecture (Phase 11A)

- **Pipeline:** `Understand -> Plan -> Search -> Retrieve -> Verify -> Synthesize -> Deliver` (`src/core/research/engine.ts`).
- **Search Intent Router:** `classifySearchIntent()` (`src/core/research/pure.ts`) mendukung mode `auto`, `on`, dan `off` secara deterministik (`0` panggilan AI).
- **Providers (`src/core/research/providers.ts`):**
  1. **PublicWebReader:** Membaca URL publik HTTP/HTTPS yang diberikan pengguna (Rp0, SSRF-protected).
  2. **RSSProvider:** Memantau RSS/Atom feed (Rp0, XXE-safe deterministic XML parser).
  3. **GeminiGroundingProvider:** Opsional menggunakan `google.tools.googleSearch({})` melalui `@ai-sdk/google`, **nonaktif secara default** (`GEMINI_SEARCH_GROUNDING_ENABLED="false"`) untuk mematuhi kebijakan Free-First tanpa biaya tak terotorisasi.
  4. **ResearchCacheProvider:** Cache berbatas TTL 15 menit per pemilik dengan stempel waktu `retrievedAt`.
