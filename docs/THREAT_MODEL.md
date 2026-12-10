# JAWIR — Threat Model

## 1. Assets Protected
- Single-owner personal workspace (`projects`, `tasks`, `goals`, `memories`, `briefings`, `recommendations`, `notifications`).
- Encrypted Google OAuth refresh/access tokens (`oauth_tokens`, AES-256-GCM).
- Server-only secrets (`DATABASE_URL`, `NEON_AUTH_COOKIE_SECRET`, `CRON_SECRET`, `GEMINI_API_KEY`, `GITHUB_TOKEN`, `INTEGRATION_ENCRYPTION_KEY`, `VAPID_PRIVATE_KEY`).

## 2. Trust Boundaries & Mitigations
- **Public Internet -> App & APIs:** `src/proxy.ts` enforces Neon Auth session redirects; every Server Action and API route independently calls `requireOwnerForAction()` / `getOwnerContext()` + `OWNER_EMAIL` lock.
- **External Scheduler -> `/api/cron/dispatch`:** Constant-time `CRON_SECRET` Bearer verification, `SCHEDULER_ENABLED` kill switch, 30s burst rate limit, and PostgreSQL lease locks.
- **External Data -> Gemini AI:** `isSensitive` memories, Gmail, and Google Drive are excluded by default; `frameUntrustedData()` neutralizes directive injections; mutations require explicit owner confirmation bound to `paramsHash`.
- **Web Push Endpoints:** `validatePushEndpointUrl()` blocks `http:`, `localhost`, loopback, private RFC1918, and link-local SSRF targets.
