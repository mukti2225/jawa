# JAWIR — Delivery Roadmap

> Derived from `docs/PRODUCT_BLUEPRINT.md` (Sections 01 and 06) and updated per `docs/decisions/001-neon-database.md` (ADR-001).  
> Scope changes require explicit owner approval and must be logged in `docs/decisions/`.

## 1. MVP Scope Boundaries

| Must-Have (P0 — MVP) | Post-MVP Backlog (P1 / P2) |
| --- | --- |
| Single-owner login, Home briefing, tasks/projects, quick capture | Visual knowledge graph, semantic search (`pgvector`) |
| Basic Memory, contextual chat, activity log | Voice assistant, agent room |
| Scheduler, morning briefing, deadline reminders | Visual workflow builder, Gmail/Drive integrations |
| One read-only integration (Calendar or GitHub), quota controls | Advanced integrations, life analytics |

### Explicit Non-Goals
- Rebuilding a general-purpose ChatGPT clone
- Building an all-in-one productivity suite
- Unauthorized device tracking
- Autonomous agents that send emails or mutate external data without explicit confirmation
- Holographic / sci-fi UI gimmicks that compromise mobile usability

## 2. Phased Delivery Plan

### Phase 01 — Project Foundation *(Completed)*
- **Deliverables:** Repository baseline, governance documentation (`AGENTS.md`, `docs/ARCHITECTURE.md`, `docs/DESIGN_SYSTEM.md`, `docs/ROADMAP.md`, `DEVELOPMENT_STATUS.md`), initial dark-mode tokens, Geist typography fix, `typecheck` script, and clean `lint` / `typecheck` / `build` verification.

### Phase 02 — UI/UX Foundation *(Completed)*
- **Deliverables:** Centralized dark & light monochrome/lavender design tokens, zero-dependency `ThemeProvider`, responsive application shell (desktop sidebar + compact mobile header + 5-tab safe-area bottom nav), reusable shared components, typed mock data layer, and all 6 functional pages (`Home`, `Activity`, `Assistant`, `Memory`, `Projects`, `Settings`).
- **Verification:** Passed `lint`, `typecheck`, `build`, dark/light toggle, and responsive QA across `360px`, `390px`, `768px`, `1024px`, and `1440px` with zero horizontal overflow.

### Phase 03 — Backend, Auth & Core Persistence *(Next — Not Started)*
- **Deliverables:** Neon PostgreSQL connection (`DATABASE_URL` pooled + `DATABASE_URL_UNPOOLED` direct), Drizzle ORM schema (`src/db/`) and Drizzle Kit SQL migrations (`drizzle/`), single-owner authentication via Neon Auth / Managed Better Auth, route protection, PostgreSQL RLS policies, and real persisted CRUD for Projects, Tasks, Quick Capture, and Memory (replacing mock data).
- **Acceptance Criteria:** Single owner can sign in on mobile and desktop; unauthenticated and cross-account access are blocked; tasks, projects, and memories persist consistently across devices.

### Phase 04 — Intelligence (Gemini-Only Scope) *(Current)*
- **Deliverables:** Provider-agnostic AI architecture (`src/core/ai/`) powered initially by **Google Gemini** via Vercel AI SDK (`ai` + `@ai-sdk/google`, configurable `GEMINI_MODEL`), AI Router (deterministic-first), Context Engine, Memory Engine (with `isSensitive` exclusion), Conversation Engine (persistent `conversations` & `messages` in Neon), Tool Calling, Permission Engine (explicit owner confirmation before mutations), and AI Usage Monitoring (`ai_usage`, configurable daily limit & step cap).
- **Acceptance Criteria:** AI calls respect configured daily limits and step caps, sensitive memories are excluded, mutating actions require explicit owner confirmation, and non-AI features remain functional when Gemini is unavailable or quota-exhausted.

### Phase 05 — Proactive Core & Automation *(Planned)*
- **Deliverables:** External scheduler calling secured Next.js Route Handlers (`CRON_SECRET`), deterministic H-1 deadline rule engine, scheduled morning briefing generation with template fallback, and idempotent `jobs` / `action_logs` persistence in Neon PostgreSQL.
- **Acceptance Criteria:** Scheduled jobs execute while the browser is closed, honor `Asia/Jakarta` timezone, and never emit duplicate events or notifications.

### Phase 06A — Proactive Core: Observer & Rule Engine *(Completed)*
- **Deliverables:** `src/core/observer/` (`observer_events`), `src/core/rules/` (`intelligence_rules`, `intelligence_insights`, `rule_execution_logs`), 19 deterministic rules across Tasks, Projects, Calendar, GitHub, Gmail, Drive, and System (`0` AI calls), automatic insight resolution, snooze/dismiss/read actions, and rule configuration UI in Settings.

### Phase 06B — Proactive Core: Scheduler & Background Jobs *(Completed — Local Verified; Cloud Scheduler Pending Deploy)*
- **Deliverables:** `src/core/jobs/` (`background_jobs`, `job_executions`, `job_locks`), `POST /api/cron/dispatch` (`CRON_SECRET`), 9 deterministic jobs (`0` AI calls), exponential backoff, and Settings Automation & Jobs UI.

### Phase 06C — Daily Intelligence *(Completed)*
- **Deliverables:** `src/core/intelligence/` (`briefing_schedules`, `briefings`), 5 briefing types (`morning_briefing`, `midday_check`, `progress_review`, `daily_recap`, `weekly_review`), deterministic-first templates with optional quota-guarded Gemini summary, Home Daily Intelligence switcher, `/briefings` archive, Settings schedule controls, and 5 registered briefing background jobs.

### Phase 06D — Proactive Insights & Recommendation Engine *(Completed)*
- **Deliverables:** `src/core/proactive/` (`goals`, `goal_relationships`, `detected_patterns`, `recommendations`, `recommendation_feedback`, `recommendation_preferences`, `action_proposals`), deterministic pattern & context connection engines, 10 recommendation categories, transparent ranking, confirmation-gated action proposals, `/recommendations` archive, Home & Settings integration, and 4 registered background jobs.

### Phase 06E — Notification Engine & Web Push *(Completed)*
- **Deliverables:** `src/core/notifications/` (`notifications`, `notification_preferences`, `push_subscriptions`, `notification_deliveries`), standards-based VAPID Web Push (`web-push`), service worker `push`/`notificationclick` handlers (`public/sw.js`), SSRF endpoint validation, cross-midnight `Asia/Jakarta` quiet hours (`23:00–07:00`), Notification Bell + `/notifications` inbox, Settings Web Push controls, and 4 registered notification jobs.

### Phase 07A — Production Deployment Preparation *(Completed — Awaiting Manual Vercel Deploy)*
- **Deliverables:** Production readiness audit, `.env.example` & `docs/ENVIRONMENT_VARIABLES.md`, `docs/DEPLOYMENT.md`, `docs/PRODUCTION_CHECKLIST.md`, Node.js runtime pinning on serverless endpoints, and full local validation.

### Phase 07B — Live Production & Cloud Scheduler Activation *(Completed)*
- **Deliverables:** Deployed on `https://ai-jawir.vercel.app`, Neon Auth trusted domain registered, `cron-job.org` configured and verified against `POST https://ai-jawir.vercel.app/api/cron/dispatch` (`200 OK`).

### Phase 07C — PWA & Mobile Experience *(Completed — Physical Device Testing Pending)*
- **Deliverables:** Native Next.js manifest (`src/app/manifest.ts`) with safe shortcuts, PNG + maskable + Apple touch icons (`public/icons/`), `jawir-static-v2` Service Worker with `/offline.html` fallback (`public/sw.js`), `PwaStatusBanner` (offline + SW update), `InstallCard`, `/?capture=task|note|idea` shortcut handling, and `docs/PWA_ARCHITECTURE.md`, `docs/MOBILE_EXPERIENCE.md`, `docs/DEVICE_TESTING.md`.

### Post-MVP (P1 / P2)
- Enable native PostgreSQL `pgvector` on Neon for semantic memory retrieval (respecting the 1 GB free-tier storage budget), plus additional integrations and optional voice/workflow capabilities.

## 3. Definition of Done (MVP)

- [ ] A single owner can log in, capture ideas, manage tasks/projects, and read briefings from a mobile phone.
- [ ] At least one proactive automation runs without chat and without an active browser session.
- [ ] The chosen read-only integration displays source provenance and last sync timestamp.
- [ ] Core features remain usable when AI fails or quota is exhausted; zero automatic paid upgrades.
- [ ] Security and quality checks pass: single-owner auth/RLS isolation, job idempotency, `Asia/Jakarta` timezone handling, API failure resilience, and mobile responsiveness.

## 4. Weekly Personal Success Metrics

Evaluate weekly rather than chasing feature count or chat volume:
1. Are daily briefings genuinely useful?
2. Are deadline reminders timely and non-noisy?
3. Does proactive automation reduce app-switching?
4. Does operational cost remain Rp0?
