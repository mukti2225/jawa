# JARVIS — Delivery Roadmap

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

### Phase 04 — Proactive Core *(Planned)*
- **Deliverables:** External scheduler calling secured Next.js Route Handlers (`CRON_SECRET`), deterministic H-1 deadline rule engine, real Activity timeline, and idempotent `jobs` / `action_logs` persistence in Neon PostgreSQL.
- **Acceptance Criteria:** Scheduled jobs execute while the browser is closed, honor `Asia/Jakarta` timezone, and never emit duplicate events or notifications.

### Phase 05 — Intelligence *(Planned)*
- **Deliverables:** Provider-agnostic AI adapter (starting with one free-tier provider), contextual Jarvis command interface, morning briefing generation, daily quota tracking (`ai_usage`, default 20 requests/day), and deterministic template fallbacks.
- **Acceptance Criteria:** AI calls respect configured limits, output is schema-validated, sensitive actions require explicit owner confirmation, and template fallbacks are tested when AI fails or quota is exhausted.

### Phase 06 — Integration & Polish *(Planned)*
- **Deliverables:** One read-only external integration (Calendar **or** GitHub first) with minimum OAuth scopes and server-side token storage, PWA manifest/icons/app-shell service worker, optional push notifications, JSON backup/export and memory deletion controls, and full mobile + error/offline/quota-exhausted verification.
- **Acceptance Criteria:** Synced items display source and last sync time; disconnect clears integration cleanly; sync failures preserve last known data; PWA installs cleanly on mobile.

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
