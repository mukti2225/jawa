# JARVIS — Delivery Roadmap

> Derived from `docs/PRODUCT_BLUEPRINT.md` (Sections 01 and 06).  
> Scope changes require explicit owner approval and should be logged in `docs/decisions/`.

## 1. MVP Scope Boundaries

| Must-Have (P0 — MVP) | Post-MVP Backlog (P1 / P2) |
| --- | --- |
| Single-owner login, Home briefing, tasks/projects, quick capture | Visual knowledge graph, semantic search |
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

### Phase 01 — Project Foundation *(Current)*
- **Goal:** Establish the repository foundation, governance documentation, design tokens, verified Next.js/TypeScript/Tailwind/shadcn setup, and prepare for owner auth, database/RLS, responsive shell, and PWA setup.
- **Phase 01A (Current Milestone):** Documentation foundation (`AGENTS.md`, `docs/ARCHITECTURE.md`, `docs/DESIGN_SYSTEM.md`, `docs/ROADMAP.md`, `DEVELOPMENT_STATUS.md`), design token & typography alignment, and clean `lint` / `typecheck` / `build` verification.
- **Phase 01B (Next Foundation Milestone):** Responsive mobile-first shell (5-tab bottom nav + desktop sidebar), PWA manifest & app-shell service worker, single-owner authentication, and initial database schema with RLS.
- **Acceptance Criteria:** Repository passes lint, typecheck, and build; owner login and route protection work; responsive shell and PWA installability verified.

### Phase 02 — Core Workspace
- **Deliverables:** Tasks and projects CRUD, quick capture, and basic Memory (notes, ideas, tags, search).
- **Acceptance Criteria:** Data persists reliably and stays consistent across mobile and desktop devices.

### Phase 03 — Proactive Core
- **Deliverables:** Background scheduler, deterministic H-1 deadline rule engine, Activity feed, and idempotent job/action logs.
- **Acceptance Criteria:** Scheduled jobs run while the browser is closed and never emit duplicate events or notifications.

### Phase 04 — Intelligence
- **Deliverables:** Modular AI adapter (starting with one provider), contextual Jarvis chat/command interface, morning briefing generation, daily quota controls (default 20 requests/day), and template fallbacks.
- **Acceptance Criteria:** AI calls respect configured limits, output is schema-validated, and deterministic template fallbacks are tested and working when AI fails or quota is exhausted.

### Phase 05 — Integration
- **Deliverables:** One read-only external integration (Calendar **or** GitHub first) with minimum OAuth scopes, secure server-side token storage, sync status/timestamps, and disconnect support.
- **Acceptance Criteria:** Synced items display source and last sync time; disconnect revokes/clears integration cleanly; sync failures preserve last known data.

### Phase 06 — Polish
- **Deliverables:** Optional push notifications, refined desktop layout, backup/export and memory deletion controls, and full mobile + error/offline/quota-exhausted state verification.
- **Acceptance Criteria:** Verified across `360`, `390`, `768`, and `1440 px` viewports with all 5 mandatory UI states handled cleanly.

## 3. Definition of Done (MVP)

- [ ] A single owner can log in, capture ideas, manage tasks/projects, and read briefings from a mobile phone.
- [ ] At least one proactive automation runs without chat and without an active browser session.
- [ ] The chosen read-only integration displays source provenance and last sync timestamp.
- [ ] Core features remain usable when AI fails or quota is exhausted; zero automatic paid upgrades.
- [ ] Security and quality checks pass: RLS isolation, job idempotency, `Asia/Jakarta` timezone handling, API failure resilience, and mobile responsiveness.

## 4. Weekly Personal Success Metrics

Evaluate weekly rather than chasing feature count or chat volume:
1. Are daily briefings genuinely useful?
2. Are deadline reminders timely and non-noisy?
3. Does proactive automation reduce app-switching?
4. Does operational cost remain Rp0?
