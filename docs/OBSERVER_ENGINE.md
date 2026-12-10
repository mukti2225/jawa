# JARVIS — Observer Engine

> **Location:** `src/core/observer/` (`types.ts`, `index.ts`)  
> **Principle:** Deterministic, bounded, read-only observation over Neon PostgreSQL with **0 Gemini AI calls**.

---

## 1. Responsibilities

The Observer Engine (`runObserver`) collects a bounded, single-owner snapshot of authorized personal workspace and synced integration data, detects meaningful signals, normalizes timestamps and source attribution, and persists deduplicated `observer_events`.

### Observed Data Sources
- **Workspace:** `projects`, `tasks`, `memories` (count only), `activity_logs`
- **External Integrations (already synced):**
  - Google Calendar (`external_events` where `provider = 'google_calendar'`)
  - GitHub (`external_events` where `provider = 'github'`)
  - Gmail (`gmail_messages` metadata only)
  - Google Drive (`drive_files` metadata only)
- **System State:** `integrations` status/errors/lastSyncAt and `ai_usage` daily request totals

---

## 2. Deduplication & Privacy Boundaries

- **Idempotency:** Every normalized event carries a deterministic `dedupKey` enforced by a unique index on `(owner_id, dedup_key)` in `observer_events` (`onConflictDoNothing`).
- **No Unnecessary External Calls:** The Observer reads only persisted Neon PostgreSQL rows; it never triggers external API polling or Gemini requests.
- **Privacy:** Sensitive memories and Gmail/Drive data are never forwarded to Gemini by the Observer.

---

## 3. Known Limitations (Phase 06A)

- Runs on manual trigger (`Run check`) or via the reusable `runIntelligenceCycle` service; scheduled cron execution is deferred to Phase 06B.
- Integration freshness depends on the owner's last manual sync (`Sync Now`) in `/settings`.
