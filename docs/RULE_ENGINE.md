# JARVIS — Rule Engine & Intelligence Feed

> **Location:** `src/core/rules/` (`registry.ts`, `engine.ts`)  
> **Principle:** Deterministic evaluation before AI (**0 Gemini AI calls**), idempotent insights, automatic resolution, and owner control.

---

## 1. Architecture & Execution Flow

`runIntelligenceCycle({ ownerId, timezone, aiDailyLimit, trigger })` provides a single reusable interface supporting manual triggers today and future scheduled/webhook triggers:

1. **Seed/Load Rules:** `ensureDefaultRules(ownerId)` ensures all `19` built-in rules exist in `intelligence_rules` with owner-configurable `enabled` and `config` (`threshold`, `thresholdUnit`, `cooldownMinutes`).
2. **Run Observer:** Collects `ObservedSnapshot` and records deduplicated `observer_events`.
3. **Evaluate Enabled Rules:** Pure deterministic `evaluateRulesPure(snapshot, ruleConfigs)` runs each enabled rule without AI or arbitrary code execution.
4. **Upsert Insights (`intelligence_insights`):**
   - New `dedupKey` → inserted with `status = 'new'`.
   - Existing `'new'` / `'read'` → updated if title/description/priority changed.
   - Existing `'dismissed'` → preserved (never re-opened while condition persists).
   - Existing `'snoozed'` → hidden until `snoozedUntil`; wakes to `'new'` once expired.
   - Existing `'resolved'` → re-opened to `'new'` if the condition recurs.
5. **Auto-Resolve:** Any active insight (`new`, `read`, `snoozed`) whose evaluated rule no longer triggers it is automatically marked `status = 'resolved'` with `resolvedAt`.
6. **Audit Logging:** Records `rule_execution_logs` (`ai_calls_used = 0`) and a summary entry in `activity_logs`.

---

## 2. Initial Rule Registry (19 Rules)

| Category | Rule ID | Default Threshold | Priority |
| --- | --- | --- | --- |
| **Tasks** | `task.deadline_24h` | `24 hours` | `high` |
| **Tasks** | `task.overdue` | — | `critical` |
| **Tasks** | `task.high_priority_incomplete` | — | `medium` |
| **Projects** | `project.inactive_7d` | `7 days` | `medium` |
| **Projects** | `project.upcoming_deadline` | `48 hours` | `high` |
| **Projects** | `project.needs_review` | — | `low` |
| **Calendar** | `calendar.upcoming_30m` | `30 minutes` | `critical` |
| **Calendar** | `calendar.schedule_conflict` | `45 minutes` | `high` |
| **Calendar** | `calendar.daily_agenda` | — | `low` |
| **GitHub** | `github.new_commits` | `24 hours` | `low` |
| **GitHub** | `github.open_issues` | — | `medium` |
| **GitHub** | `github.pull_requests` | — | `medium` |
| **Gmail** | `gmail.important_unread` | — | `high` |
| **Gmail** | `gmail.starred_review` | — | `medium` |
| **Drive** | `drive.newly_modified` | `24 hours` | `low` |
| **System** | `system.integration_sync_failure` | — | `high` |
| **System** | `system.expired_auth` | — | `critical` |
| **System** | `system.stale_integration` | `48 hours` | `low` |
| **System** | `system.ai_budget_exhausted` | — | `medium` |

---

## 3. Owner Controls & UI

- **Home (`/`):** Displays active insights in **Needs Attention** with **Open**, **Read**, **Snooze 4h**, **Dismiss**, and **Run check** (`0 AI`).
- **Settings (`/settings`):** Enable/disable any rule, customize supported thresholds, inspect last execution summary, and trigger manual checks.
- **Activity (`/activity`):** `Intelligence` tab displays `rule_execution_logs` and `observer_events`.
