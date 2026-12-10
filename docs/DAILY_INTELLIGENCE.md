# JARVIS — Daily Intelligence Engine

> **Location:** `src/core/intelligence/` (`types.ts`, `context-collector.ts`, `templates.ts`, `engine.ts`)  
> **UI:** Home (`/`), Briefing Archive (`/briefings`), Settings (`Daily Intelligence & Schedules`)  
> **Database:** `briefing_schedules`, `briefings` (`drizzle/0006_gorgeous_cargill.sql`)

---

## 1. Briefing Types & Default Schedules (`Asia/Jakarta`)

| Briefing Type | Default Local Time | Default AI | Job ID | Purpose |
| --- | --- | --- | --- | --- |
| `morning_briefing` | `07:00` daily | Enabled (optional) | `generate_morning_briefing` | Greeting, today's agenda, deadlines, unresolved insights, priorities |
| `midday_check` | `12:00` daily | **Disabled** (deterministic) | `generate_midday_check` | Completed tasks, remaining priorities, upcoming events, morning changes |
| `progress_review` | `18:00` daily | **Disabled** (deterministic) | `generate_progress_review` | Project completion stats, GitHub activity, deadlines, inactive projects |
| `daily_recap` | `22:00` daily | Enabled (optional) | `generate_daily_recap` | Completed work, activity log, unresolved priorities, tomorrow's agenda |
| `weekly_review` | `20:00` Sundays | Enabled (optional) | `generate_weekly_review` | Weekly completion stats, project progress, GitHub activity, suggestions |

All timestamps are persisted in **UTC** in Neon PostgreSQL; schedule matching and reporting periods (`YYYY-MM-DD` or `YYYY-Www`) are evaluated in the owner's configured timezone (`Asia/Jakarta` by default).

---

## 2. Deterministic-First & AI Budget Strategy

1. **Structured Context Collection:** `collectBriefingContext()` gathers bounded records from Neon (projects, tasks, calendar events, GitHub events, active insights, activity logs, non-sensitive memories, integration freshness, and local-only Gmail/Drive counts).
2. **Deterministic Template Output:** `buildDeterministicBriefing()` always builds a complete `headline` and `deterministicSummary` with zero AI calls before any Gemini request is considered.
3. **Cache & Idempotency:** Each context produces a SHA-256 `contextHash`. If a briefing for the same `(ownerId, briefingType, reportingPeriod)` already exists with an identical `contextHash` (and no forced regeneration requires upgrading mode), the cached briefing is reused without calling Gemini.
4. **AI Usage Guardrails:**
   - Maximum **1** Gemini call per eligible briefing (`aiEnabled === true`).
   - Enforces both the schedule's `dailyAiBudget` and the global `aiDailyLimit` via `getDailyAiUsage()`.
   - `midday_check` and `progress_review` default to `aiEnabled: false` (deterministic only).
   - If Gemini is unavailable, fails, or quota is exhausted, `generateBriefing()` stores and returns the complete deterministic briefing cleanly.

---

## 3. Privacy & Security

- **Single-Owner Isolation:** All queries, Server Actions, and scheduled briefings are scoped to the authenticated owner (`profiles.id`).
- **AI Exclusion Rules:**
  - `memories.isSensitive = true` rows are excluded from `aiSafePromptContext`.
  - **Gmail** and **Google Drive** metadata are kept **local-only** (`localOnlyWorkspace`) and are never sent to Gemini.
- **Untrusted External Data:** External titles/summaries are treated as untrusted data and bounded in length before prompt assembly.
- **Clear Labeling:** AI-generated narratives are stored separately in `briefings.aiSummary` and labeled **AI-Assisted Summary (Gemini)** in the UI, distinct from deterministic facts and source references.

---

## 4. Operational Limitations

- Automated background generation depends on `POST /api/cron/dispatch` being invoked by an external scheduler (e.g., `cron-job.org` after Vercel deployment). Until deployed, briefings are generated on demand from Home, `/briefings`, or local `/api/cron/dispatch` tests.
- Scheduler dispatch intervals (e.g., 15–30 minutes) determine when a due `localTime` window is picked up; missed schedules within the same reporting period catch up automatically on the next dispatch.
