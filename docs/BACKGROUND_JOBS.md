# JARVIS — Background Jobs Registry

> **Location:** `src/core/jobs/` (`schedule.ts`, `registry.ts`, `locks.ts`, `dispatcher.ts`)  
> **AI Usage:** All 9 Phase 06B jobs execute deterministically with **0 Gemini API calls**; the 5 Phase 06C Daily Intelligence jobs run deterministic-first and only invoke Gemini (`max 1` call) when `aiEnabled` is true and daily budgets permit.

---

## 1. Initial Job Registry

| Job ID | Default Interval | Priority | Dependencies | Responsibility |
| --- | --- | --- | --- | --- |
| `sync_google_calendar` | `30m` | `10` | — | Sync upcoming 14 days of Calendar events (skips if disconnected) |
| `sync_gmail` | `60m` | `20` | — | Sync bounded inbox metadata (skips if disconnected) |
| `sync_github` | `120m` | `30` | — | Sync commits, open issues, PRs for tracked repos |
| `sync_google_drive` | `240m` | `40` | — | Index recent Drive file metadata (skips if disconnected) |
| `run_observer` | `30m` | `50` | `sync_*` | Normalize workspace & integration snapshot into `observer_events` |
| `evaluate_rules` | `30m` | `60` | `run_observer` | Run 19 deterministic rules, update/resolve `intelligence_insights` |
| `resolve_expired_insights` | `60m` | `70` | — | Resolve expired insights and wake expired snoozes |
| `system_health_check` | `360m` | `80` | — | Verify Neon connectivity and integration health counts |
| `cleanup_job_logs` | `1440m` (daily) | `90` | — | Prune `job_executions`, `rule_execution_logs`, and `observer_events` > 30 days |
| `generate_morning_briefing` | `30m` | `100` | `evaluate_rules` | Generate Morning Briefing when due (`07:00 Asia/Jakarta`, optional AI) |
| `generate_midday_check` | `30m` | `110` | `evaluate_rules` | Generate Midday Check when due (`12:00 Asia/Jakarta`, deterministic) |
| `generate_progress_review` | `30m` | `120` | `evaluate_rules` | Generate Project Progress Review when due (`18:00 Asia/Jakarta`, deterministic) |
| `generate_daily_recap` | `30m` | `130` | `evaluate_rules` | Generate Daily Recap when due (`22:00 Asia/Jakarta`, optional AI) |
| `generate_weekly_review` | `60m` | `140` | `evaluate_rules` | Generate Weekly Review when due (Sunday `20:00 Asia/Jakarta`, optional AI) |
| `detect_activity_patterns` | `360m` | `150` | `run_observer` | Detect deterministic activity patterns with sample-size guards |
| `evaluate_goal_progress` | `1440m` | `160` | — | Calculate deterministic progress & risk for active personal goals |
| `generate_proactive_recommendations` | `1440m` | `170` | `detect_activity_patterns`, `evaluate_goal_progress` | Rank & persist evidence-backed recommendations and action proposals |
| `resolve_outdated_recommendations` | `60m` | `180` | — | Expire outdated recommendations and wake expired snoozes |
| `process_notification_queue` | `15m` | `190` | `evaluate_rules` | Collect eligible notifications and deliver via in-app & Web Push |
| `retry_failed_notifications` | `30m` | `200` | — | Retry failed Web Push deliveries up to max attempts |
| `cleanup_expired_subscriptions` | `1440m` | `210` | — | Remove expired push subscriptions older than 14 days |
| `cleanup_expired_notifications` | `1440m` | `220` | — | Mark past-expiration notifications as expired |

---

## 2. Retries, Timeouts & Locks

- **Per-Job Timeout:** `8s–14s` enforced via `Promise.race`, recording `status = 'timed_out'` and `errorCode = 'TIMEOUT'`.
- **Exponential Backoff:** Failed jobs schedule `next_retry_at = now + min(intervalMinutes, 5 * 2^(attempt - 1))` minutes up to `max_retries`.
- **Database Locks (`job_locks`):** Atomic lease acquisition with automatic recovery when `expires_at <= now`.
- **Idempotency (`job_executions`):** Unique `(owner_id, idempotency_key)` prevents duplicate execution within the same scheduled minute bucket.
