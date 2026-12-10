# JAWIR — AI Model Configuration

**Last Updated:** 2026-12-11 (Phase 08E)

- **Primary Provider:** Google Gemini (`@ai-sdk/google` + Vercel AI SDK `ai`).
- **Primary Model:** `gemini-3.5-flash-lite` (configurable via `AI_MODEL` or `GEMINI_MODEL`).
- **Capability Validation:** `validateModelCapabilities` verifies `supportsToolCalling` and `supportsStructuredOutput`.
- **Live Verification:** Tested `gemini-3.5-flash-lite` via `generateText` with multi-step `tool()` calling (`2` steps) and structured JSON output in Bahasa Indonesia.
- **Privacy Policy:** Sensitive memories (`isSensitive = true`), Gmail, and Google Drive data remain excluded from Gemini processing.
