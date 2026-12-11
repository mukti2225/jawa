# Multimodal Architecture — JAWIR (Phase 10B)

## Adapter Provider (`src/core/ai/provider.ts` & `gemini-provider.ts`)
- `AIMessageInput` diperluas untuk mendukung `AIMessageContentPart[]` dengan `{ type: "text", text }` dan `{ type: "file", data, mediaType }` sesuai standar AI SDK v7 (`ai@7.1.3`) tanpa *deprecation warning*.
- Terverifikasi secara *live* dengan `gemini-3.5-flash-lite` (PNG 1×1: `inputTokens: 1106`, `outputTokens: 6`, respons Bahasa Indonesia).
- Seluruh panggilan multimodal melewati `checkAtomicAiBudget`, `runWithAiConcurrencyQueue`, dan `recordAiUsage` (`route: "visual_intelligence"`).
