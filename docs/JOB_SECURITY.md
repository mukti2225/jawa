# JARVIS — Background Job & Scheduler Security

> **Scope:** Security controls for `POST /api/cron/dispatch`, database locks, and manual job execution.

---

## 1. Separation of Authentication

- **Scheduler Auth (`CRON_SECRET`):** `POST /api/cron/dispatch` does **not** use interactive browser cookies. It requires `Authorization: Bearer <CRON_SECRET>` verified with `crypto.timingSafeEqual`.
- **User Auth (Neon Auth):** Manual job controls in `/settings` (`toggleJobAction`, `updateJobIntervalAction`, `runJobNowAction`, `dispatchDueJobsManualAction`) strictly require an authenticated single-owner session via `requireOwnerForAction()`.
- **Trusted Owner Resolution:** `POST /api/cron/dispatch` never accepts an arbitrary `ownerId` from the request body or query string; it resolves the owner strictly from server-side `OWNER_EMAIL` or the single `profiles` record.

---

## 2. Credential & Data Protection

- `CRON_SECRET`, `GITHUB_TOKEN`, Google OAuth tokens, and `DATABASE_URL` remain strictly server-side and are never logged or returned in API responses.
- `job_executions.sanitized_summary` stores only high-level counts and status messages—never email bodies, document contents, or credentials.
- Scheduler responses return only minimal execution metadata (`status`, `dueCount`, `executedCount`, `deferredCount`, `aiCallsUsed`, `durationMs`, per-job `jobId`/`status`/`durationMs`).

---

## 3. Abuse & Concurrency Protection

- **Rate Limiting:** Scheduled dispatches are rate-limited to at most once per 30 seconds (`429 Too Many Requests`).
- **Concurrency Locks:** Dispatcher and per-job database leases (`job_locks`) prevent concurrent duplicate execution (`409 Conflict` when locked).
- **No AI / No External Writes:** All Phase 06B jobs are deterministic and read-only on external services (`0` Gemini calls).
