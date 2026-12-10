# JAWIR — Environment Variables Reference

> **Rule:** Never commit `.env.local` or expose server-only secrets to client bundles. Only `NEXT_PUBLIC_*` variables are exposed to the browser.

---

## 1. Core Application

| Variable | Required | Scope | Example / Notes |
| --- | --- | --- | --- |
| `APP_TIMEZONE` | Optional | Server | `Asia/Jakarta` (default) |
| `NEXT_PUBLIC_APP_URL` | Yes (Prod) | Public | `https://<your-domain>.vercel.app` (local: `http://localhost:3000`) |

---

## 2. Database & Authentication (Neon)

| Variable | Required | Scope | Notes |
| --- | --- | --- | --- |
| `DATABASE_URL` | **Yes** | Server-only | Pooled Neon PostgreSQL connection string (`-pooler`) for runtime queries |
| `DATABASE_URL_UNPOOLED` | **Yes** (Migrations) | Server-only | Direct Neon connection string for `npx drizzle-kit migrate` |
| `NEON_AUTH_BASE_URL` | **Yes** | Server-only | Neon Auth endpoint URL |
| `NEON_AUTH_COOKIE_SECRET` | **Yes** | Server-only | Strong random cookie signing secret |
| `OWNER_EMAIL` | **Recommended** | Server-only | Single-owner email lock (recommended in production) |

---

## 3. Scheduler & AI

| Variable | Required | Scope | Notes |
| --- | --- | --- | --- |
| `CRON_SECRET` | **Yes** (Prod Scheduler) | Server-only | 32+ byte bearer secret for `POST /api/cron/dispatch` |
| `SCHEDULER_ENABLED` | Optional | Server-only | `true` (default); set `false` to pause `/api/cron/dispatch` (`503`) |
| `AI_PRIMARY_PROVIDER` | Optional | Server-only | `gemini` (default) |
| `GEMINI_API_KEY` | Optional | Server-only | Google Gemini API key (non-AI features work if omitted) |
| `AI_MODEL` | Optional | Server-only | `gemini-2.5-flash` (default; `GEMINI_MODEL` also supported) |
| `AI_DAILY_REQUEST_LIMIT` | Optional | Server-only | `20` (free-first daily cap) |
| `AI_MAX_TOOL_STEPS` | Optional | Server-only | `3` |
| `AI_MAX_OUTPUT_TOKENS` | Optional | Server-only | `512` |

---

## 4. External Integrations (Read-Only)

| Variable | Required | Scope | Notes |
| --- | --- | --- | --- |
| `GITHUB_TOKEN` | Optional | Server-only | Fine-grained read-only PAT |
| `GITHUB_USERNAME` | Optional | Server-only | Owner GitHub username |
| `GOOGLE_CLIENT_ID` | Optional | Server-only | Google OAuth 2.0 Client ID |
| `GOOGLE_CLIENT_SECRET` | Optional | Server-only | Google OAuth 2.0 Client Secret |
| `GOOGLE_REDIRECT_URI` | Optional | Server-only | Prod: `https://<your-domain>.vercel.app/api/integrations/google/callback` |
| `INTEGRATION_ENCRYPTION_KEY` | Yes if Google OAuth used | Server-only | 64 hex chars (32-byte AES-256-GCM key). Preserve across deploys! |
| `ALLOW_GOOGLE_WORKSPACE_AI` | Optional | Server-only | `false` (default — keeps Gmail/Drive excluded from Gemini) |

---

## 5. Notifications & Web Push

| Variable | Required | Scope | Notes |
| --- | --- | --- | --- |
| `NOTIFICATIONS_ENABLED` | Optional | Server-only | `true` (default) |
| `WEB_PUSH_ENABLED` | Optional | Server-only | `false` until VAPID keys are configured; set `true` to enable |
| `NEXT_PUBLIC_VAPID_PUBLIC_KEY` | If Web Push enabled | Public | Generated via `npx web-push generate-vapid-keys` |
| `VAPID_PRIVATE_KEY` | If Web Push enabled | Server-only | Private VAPID key (never expose to client) |
| `VAPID_SUBJECT` | If Web Push enabled | Server-only | `mailto:<owner-email>` |
