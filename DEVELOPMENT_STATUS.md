# JARVIS — Development Status

**Last Updated:** 2026-12-10  
**Current Phase:** Phase 06E — Notification Engine & Web Push (**Completed**)  
**Primary Source of Truth:** `docs/PRODUCT_BLUEPRINT.md`  
**Latest Architecture Decision:** `docs/decisions/001-neon-database.md`

---

## 1. Phase Summary

| Phase | Name | Status | Notes |
| --- | --- | --- | --- |
| 01 | Project Foundation — Docs, Tokens & Baseline Verification | **Completed** | Documentation, theme alignment, and build verification complete |
| 02 | UI/UX Foundation — Responsive Shell, Theme & 6 Core Pages | **Completed** | Monochrome + lavender design system, dark/light mode, reusable shell, and 6 routes verified across 360–1440px |
| ADR-001 | Architecture Decision — Replace Supabase with Neon PostgreSQL | **Accepted** | Neon PostgreSQL, Drizzle ORM/Kit, Managed Better Auth (`@neon/auth`), `pgvector` (future), and external scheduler |
| 03 | Backend, Auth & Core Persistence (Personal Workspace) | **Completed** | Neon Auth (Managed Better Auth), single-owner isolation, Drizzle schema/migrations, and persistent CRUD |
| 04 | Intelligence (Gemini-Only AI Provider Scope) | **Completed** | Provider-agnostic AI architecture (`src/core/ai/`), Google Gemini (`gemini-2.5-flash` via Vercel AI SDK), tools, confirmation gate, sensitive memory exclusion, and `ai_usage` monitoring |
| 05A | Integration — GitHub Read-Only | **Completed** | Server-side fine-grained PAT auth, repo selection, commits/issues/PR sync, deduplicated `external_events`, Context Engine + read-only Gemini tools, Settings/Home/Activity UI |
| 05B | Integration — Gmail, Google Drive & Unified Google OAuth | **Completed** | Incremental Google OAuth (`calendar.readonly`, `gmail.readonly`, `drive.metadata.readonly`), AES-256-GCM encrypted token storage, shared-grant disconnect, metadata-only sync (`0` AI calls), privacy-guarded read-only tools, Connected Applications UI |
| 06A | Proactive Core — Observer & Rule Engine | **Completed** | `observer_events`, `intelligence_rules`, `intelligence_insights`, `rule_execution_logs`, 19 deterministic rules (`0` AI calls), auto-resolution, snooze/dismiss/read actions |
| 06B | Proactive Core — Scheduler & Background Jobs | **Completed (Local Verified; Cloud Scheduler Pending Deploy)** | `background_jobs`, `job_executions`, `job_locks`, 9 deterministic jobs (`0` AI calls), `POST /api/cron/dispatch` (`CRON_SECRET`), database leases, backoff retries, Settings Automation & Jobs UI |
| 06C | Daily Intelligence | **Completed (Local & Live Gemini Verified; Cloud Scheduler Pending Deploy)** | `briefing_schedules`, `briefings`, 5 briefing types, deterministic-first engine with optional quota-guarded Gemini summary, Home switcher, `/briefings` archive, Settings schedule controls, 5 registered briefing jobs |
| 06D | Proactive Insights & Recommendation Engine | **Completed (Local & Live Gemini Verified; Cloud Scheduler Pending Deploy)** | `goals`, `goal_relationships`, `detected_patterns`, `recommendations`, `recommendation_feedback`, `recommendation_preferences`, `action_proposals`, 10 recommendation categories, transparent ranking, confirmation-gated actions, `/recommendations` archive, Home & Settings UI, 4 registered proactive jobs |
| 06E | Notification Engine & Web Push | **Completed (Local Verified; Real Device Push & Cloud Scheduler Pending VAPID/Deploy)** | `notifications`, `notification_preferences`, `push_subscriptions`, `notification_deliveries`, standards-based `web-push` + VAPID, Service Worker `push`/`notificationclick` (`public/sw.js`), SSRF protection, cross-midnight quiet hours (`23:00–07:00` `Asia/Jakarta`), Notification Bell + `/notifications` inbox, Settings controls, 4 registered notification jobs |
| 07 | Full PWA & Offline Experience | Pending | Next milestone (requires owner approval before starting) |

---

## 2. Completed in Phase 06E

- **Database Schema & Migration:** `drizzle/0008_petite_ken_ellis.sql` applied (`33` tables total in Neon `production`) adding `notifications`, `notification_preferences`, `push_subscriptions`, and `notification_deliveries`.
- **Notification Engine & Web Push (`0` AI Calls):** `src/core/notifications/` (`types.ts`, `policy.ts`, `web-push.ts`, `engine.ts`) with 11 categories, deduplication, grouping, cross-midnight `Asia/Jakarta` quiet hours (`23:00–07:00`), daily non-urgent push cap (`5`/day), SSRF endpoint validation, and safe same-origin click navigation.
- **Service Worker & Background Jobs:** Extended [public/sw.js](file:///Users/apple/Project%20Web/jarvis/public/sw.js) with `push` & `notificationclick` handlers; registered 4 jobs (`process_notification_queue`, `retry_failed_notifications`, `cleanup_expired_subscriptions`, `cleanup_expired_notifications`; `22` jobs total).
- **UI & API:** Added [NotificationBell](file:///Users/apple/Project%20Web/jarvis/src/components/notifications/notification-bell.tsx) in AppShell, `/notifications` inbox, `POST/DELETE /api/notifications/subscriptions`, and **Notifications & Web Push** controls in Settings.
- **Docs:** Created `docs/NOTIFICATION_ENGINE.md` and `docs/WEB_PUSH_SETUP.md`; updated `docs/ARCHITECTURE.md`, `docs/ROADMAP.md`, `docs/BACKGROUND_JOBS.md`, and `.env.example`.

---

## 3. Verification & Test Results

| Check | Scope | Result |
| --- | --- | --- |
| Drizzle Migration | `drizzle/0008_petite_ken_ellis.sql` | **Passed** (`33` tables active in Neon `production`) |
| Automated Unit Tests | `tests/phase06b-jobs.test.ts`, `phase06c-briefings.test.ts`, `phase06d-proactive.test.ts`, `phase06e-notifications.test.ts` | **Passed** (`21/21` tests) |
| Linting & Typecheck | `npm run lint && npm run typecheck` | **Passed** (0 errors) |
| Production Build | `npm run build` | **Passed** (all 19 routes compiled cleanly, including `/notifications` and `/api/notifications/subscriptions`) |
| Browser E2E QA | `http://localhost:3010` (`/`, `/notifications`, `/settings`) | **Passed** (`0` console errors; Bell badge synced; `Collect` created 5 notifications; `Mark read` & filters persisted across reload; `Send Test Notification` & `Save notification preferences` succeeded) |
| Responsive Overflow QA | `/notifications` & `/settings` at `390x844` and `1440x900` | **Passed** (`0` overflow across all tested routes & viewports) |
| Real Device Web Push & Cloud Scheduler | Production HTTPS device | **Pending** (requires generating VAPID keys in `.env.local`/Vercel and deploying + configuring `cron-job.org`) |
