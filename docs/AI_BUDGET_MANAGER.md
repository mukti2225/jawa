# JAWIR — Centralized AI Budget Manager

**Last Updated:** 2026-12-11 (Phase 08E)

Implemented in `src/core/ai/budget-pure.ts` and `src/core/ai/budget-manager.ts`.

## Internal Guardrails (Free-First)

Assumed provider baseline: `500 RPD`, `15 RPM`, `250.000 TPM` (not displayed as real-time provider telemetry).

- `AI_DAILY_REQUEST_LIMIT=400` (reserves `20` requests for interactive manual chat)
- `AI_REQUESTS_PER_MINUTE=12`
- `AI_TOKENS_PER_MINUTE=200000`
- `AI_MAX_CONCURRENT_REQUESTS=2`
- `AI_MAX_TOOL_STEPS=5`

## Reset Window & Retry Policy

- **Reset Window:** Daily request counts reset at midnight Pacific Time (`America/Los_Angeles`) via `getGeminiProviderResetWindow`, matching Gemini API's quota reset.
- **Transient Error Handling:** HTTP `429` and `503` errors trigger at most 1 bounded retry using exponential backoff with jitter (`computeRetryDelayMs`), and every attempt is counted in `ai_usage` with per-agent (`agentId`) and `executionMode` accounting.
