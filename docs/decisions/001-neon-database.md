# ADR-001: Replace Supabase with Neon PostgreSQL + Drizzle ORM + Neon Auth

- **Status:** Accepted
- **Date:** 2026-12-10
- **Decision Makers:** Project Owner
- **Scope:** Infrastructure & Data Layer (effective before Phase 03)

---

## 1. Context

JARVIS is a single-user, mobile-first **Personal Intelligence System** (*"Your life, connected."*) with a strict **free-first** target (Rp0 operational cost while free tiers remain available), **privacy-first** isolation, and a **modular architecture** built on Next.js App Router, TypeScript, Tailwind CSS, shadcn/ui, Base UI, Nova preset, Geist typography, and Lucide icons.

Phase 01 (Project Foundation) and Phase 02 (UI/UX Foundation) have been completed with zero database or auth dependencies installed yet. Before starting Phase 03 (Backend, Auth & Persistence), the project owner decided to replace the originally proposed Supabase backend bundle with **Neon PostgreSQL**, **Drizzle ORM / Drizzle Kit**, and **Neon Auth / Managed Better Auth**, paired with **Vercel** and an **external scheduler** for future automations.

## 2. Previous Architecture

The initial blueprint proposed Supabase as an all-in-one backend platform:

- **Database:** Supabase PostgreSQL (with Row-Level Security)
- **Authentication:** Supabase Auth
- **Migrations & Server Functions:** `supabase/` migrations and Supabase Edge Functions
- **Scheduling:** Supabase Cron
- **File / Backup Storage:** Assumed optional Supabase Storage
- **Web & AI:** Vercel hosting + Gemini/Groq AI adapter

## 3. New Architecture

The updated architecture decouples persistence, authentication, application logic, and scheduling into standard, portable components:

- **Database:** Neon Serverless PostgreSQL (`@neondatabase/serverless` planned for Phase 03)
  - Pooled connection (`DATABASE_URL`) for serverless Next.js runtime
  - Direct/unpooled connection (`DATABASE_URL_UNPOOLED`) for Drizzle Kit migrations
- **ORM & Migrations:** Drizzle ORM + Drizzle Kit (`src/db/` schema + `drizzle/` SQL migrations)
- **Authentication:** Neon Auth / Managed Better Auth (exact integration mode — Neon Managed Auth vs. self-hosted Better Auth with Drizzle adapter — remains a pending pre-Phase 03 technical decision)
- **Future Semantic Memory:** Native PostgreSQL `pgvector` extension (deferred to Post-MVP / P1–P2)
- **Application Backend & Hosting:** Next.js App Router (Server Components, Server Actions, Route Handlers) deployed on Vercel
- **Future Scheduling / Automation:** External scheduler calling authenticated Next.js Route Handlers (exact scheduler provider — e.g., Vercel Cron, GitHub Actions, or Cloudflare Workers Cron — remains pending for the Proactive Core phase)
- **AI Layer:** Provider-agnostic AI adapter interface (starting with one free-tier provider in the Intelligence phase, with deterministic template fallback)
- **Object / File Storage:** Not bundled in Neon; MVP relies on structured PostgreSQL storage and JSON exports. External object storage (if ever required for binary attachments/backups) is deferred as a pending decision.

## 4. Reasons for Choosing Neon

1. **Pure serverless PostgreSQL with database branching:** Neon allows isolated database branches for testing migrations, auth flows, and schema changes safely before touching production data.
2. **Scale-to-zero fits single-user usage patterns:** A personal intelligence app is idle most of the day. Neon automatically suspends idle compute after 5 minutes, preserving free-tier compute hours without manual pausing.
3. **First-class TypeScript + Drizzle ORM ergonomics:** Standard PostgreSQL with Drizzle ORM provides full compile-time type safety, explicit SQL migrations, and zero vendor-specific client lock-in.
4. **Native `pgvector` readiness:** `pgvector` is supported out of the box on Neon's Free tier (`CREATE EXTENSION vector;`), enabling future semantic memory search without adding a separate vector database.
5. **Better Auth alignment:** Neon Auth / Managed Better Auth integrates cleanly with Next.js App Router and TypeScript while keeping auth data alongside PostgreSQL.

## 5. Expected Benefits

- **Cleaner modular boundaries:** Application logic lives in one Next.js TypeScript codebase instead of splitting across Next.js Route Handlers and Supabase Edge Functions.
- **No inactivity project-pausing surprises:** Unlike free tiers that pause an entire project after days of inactivity, Neon's scale-to-zero wakes automatically on incoming requests within the monthly CU-hour allowance.
- **Safer migration workflow:** Branching + Drizzle Kit SQL migrations (`DATABASE_URL_UNPOOLED`) make schema evolution repeatable and auditable.
- **Future-proof memory:** `pgvector` sits in the same PostgreSQL database when semantic search becomes a P1/P2 priority.

## 6. Trade-offs and Limitations

Neon is **not** a drop-in replacement for every bundled Supabase feature:

| Capability | Previously (Supabase) | Now (Neon Architecture) | Trade-off / Mitigation |
| --- | --- | --- | --- |
| Scheduled Jobs | Supabase Cron | External scheduler → secured Next.js Route Handlers | Requires an external cron trigger and shared secret (`CRON_SECRET`) + idempotent job keys. |
| Edge Functions | Supabase Edge Functions | Next.js Route Handlers / Server Actions on Vercel | Subject to Vercel serverless function timeout limits; keep jobs short and idempotent. |
| Object / File Storage | Supabase Storage | Not included in Neon | MVP stores text/JSON in Postgres; binary storage is deferred until genuinely needed. |
| Realtime Push Streams | Supabase Realtime | Not included in Neon | Not required for single-user MVP; use standard server revalidation and scheduled jobs. |
| Cold Start Latency | Always-warm until paused | Scale-to-zero wake-up (~hundreds of ms) | Acceptable for a personal companion app; keep queries lean. |

## 7. Security Implications

- **Server-only credentials:** `DATABASE_URL`, `DATABASE_URL_UNPOOLED`, auth secrets, `CRON_SECRET`, AI keys, and OAuth tokens must remain strictly server-side and never be committed to Git.
- **Single-owner access control:** Public registration must be disabled or strictly restricted to the single owner account via Neon Auth / Better Auth configuration and Next.js route protection.
- **Defense in depth (App Auth + PostgreSQL RLS):** Application queries must always scope by authenticated `owner_id` on the server, and PostgreSQL Row-Level Security (RLS) policies should be defined alongside Drizzle schema/migrations and tested against anonymous and cross-account access.
- **Cron endpoint security:** Any Route Handler triggered by an external scheduler must verify a server-side `CRON_SECRET` header and enforce idempotency (`idempotency_key`) to prevent duplicate notifications or replay abuse.
- **Untrusted external content:** External integration payloads remain untrusted data, never executable instructions; AI outputs remain schema- and allowlist-validated.

## 8. Free-Tier Considerations

Verified against official Neon documentation (`neon.com/pricing`, subject to provider updates before deployment):

- **Compute:** 100 CU-hours per project/month, autoscaling up to 2 CU, automatic scale-to-zero after 5 minutes of inactivity. For a single owner at 0.25 CU, 100 CU-hours covers roughly 400 active hours/month.
- **Storage:** 1 GB per project (20 GB account cap). Note that future `pgvector` embeddings and indexes share this 1 GB limit and must remain compact.
- **Branching & Egress:** Up to 10 branches per project; 5 GB data transfer per project/month.
- **No automatic paid upgrades:** On the Free tier, Neon does not auto-charge overages; hitting compute limits suspends compute until the next cycle, and hitting storage limits blocks writes until space is freed.
- **Cost policy preserved:** Rp0 remains a target, not a guarantee. Always re-verify current quotas for Neon (`neon.com/pricing`), Vercel (`vercel.com/pricing`), chosen scheduler, and chosen AI provider before production deployment.

## 9. Impact on Future Development Phases

- **Phase 01 & Phase 02:** Completed and unaffected; UI, design system, and mock data remain intact.
- **Phase 03 (Backend, Auth & Core Persistence):** Introduces Neon PostgreSQL, Drizzle ORM, Drizzle Kit migrations (`DATABASE_URL_UNPOOLED`), Neon Auth / Managed Better Auth, single-owner route protection, and real CRUD for Projects, Tasks, Quick Capture, and Memory.
- **Phase 04 (Proactive Core):** Uses Next.js Route Handlers secured with `CRON_SECRET` and triggered by an external scheduler (replacing Supabase Cron), with idempotent job logs in Neon PostgreSQL.
- **Phase 05 (Intelligence):** Provider-agnostic AI adapter with daily quota tracking (`ai_usage` table in Neon) and deterministic template fallbacks.
- **Phase 06 (Integration & Polish):** Read-only Calendar or GitHub integration with encrypted server-side token storage, PWA manifest/service worker, JSON export/backup, and optional future `pgvector` enablement in P1/P2.

## 10. Pending Technical Decisions (To Resolve Before Implementation)

1. **Auth Mode (Before Phase 03):** Finalize whether to use **Neon Managed Auth (Managed Better Auth)** or **self-hosted Better Auth** with the Drizzle PostgreSQL adapter, and confirm exact RLS context propagation pattern.
2. **External Scheduler Provider (Before Proactive Core):** Choose between Vercel Cron, GitHub Actions scheduled workflows, or Cloudflare Workers Cron based on free-tier reliability and `Asia/Jakarta` timing precision.
3. **Binary Backup / Attachment Storage (Before Polish / Post-MVP):** Decide whether JSON export via Route Handler is sufficient for MVP or if a free-tier object store is needed later.
4. **Primary AI Provider (Before Intelligence Phase):** Select the initial free-tier provider (e.g., Gemini or Groq) behind the provider-agnostic AI adapter.
