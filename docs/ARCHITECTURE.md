# JAWIR — System Architecture

> Derived from `docs/PRODUCT_BLUEPRINT.md` (Sections 03, 04, 05, and 07) and `docs/decisions/001-neon-database.md` (ADR-001).  
> Status: **Intelligent Memory & Project Context Complete** — includes `JAWIR General Agent`, Intelligent Memory (`memory-intelligence.ts`, 7 categories, deterministic extraction & consolidation, immediate `invalidateOwnerContextCache`), `Konteks & Sumber` transparency in chat, unified `tasks`, `/tasks`, `/agenda`, `/projects/[id]` tabbed Project Workspace, `12s`-bounded Scheduler, Notification Engine & Web Push, and Google Stitch UI.

## 1. Architectural Principles

1. **Single-user personal system:** One owner account, one codebase, one source of truth. No multi-tenant abstractions.
2. **Proactive-first execution:** Scheduled jobs and deterministic rule engines produce briefings, alerts, and timeline updates even when the browser is closed.
3. **Rule engine before AI:** Deterministic code handles CRUD, deadlines, deduplication, and syncing. AI is an optional, quota-bounded, provider-agnostic layer with template fallbacks.
4. **Degrade gracefully:** Core workspace features (tasks, projects, memory, activity history) remain usable when AI quotas are exhausted or external integrations fail.
5. **Privacy and auditability by design:** Server-side secrets, strict single-owner access control (app-level auth + PostgreSQL RLS), untrusted external inputs, schema-validated AI outputs, and auditable action logs.

## 2. Technology Stack

### Active in Phase 01–02 (Verified)

| Layer | Technology | Notes |
| --- | --- | --- |
| Framework | Next.js `16.5.1` (App Router) | `src/` directory, `cacheComponents: true`, `partialPrefetching: true`, Turbopack CSS loader |
| UI Runtime | React `19.3.1` | Server Components by default (`rsc: true`) |
| Language | TypeScript `^5` | `strict: true`, path alias `@/*` → `./src/*` |
| Styling | Tailwind CSS `4.3.3` | Centralized dark + light monochrome/lavender CSS variables + `tw-animate-css` |
| Component System | shadcn/ui (`base-nova` preset) + `@base-ui/react` | Accessible headless primitives with Nova styling |
| Typography | Geist (`Geist`, `Geist_Mono`) | Loaded via `next/font/google` |
| Icons | Lucide (`lucide-react`) | Consistent outline iconography |
| Linting | ESLint `^10` + `eslint-config-next` | Core Web Vitals + TypeScript rules |

### Target Infrastructure for Phase 03+ (ADR-001 — Not Yet Connected)

| Layer | Target Technology | Target Phase | Notes |
| --- | --- | --- | --- |
| Database | Neon Serverless PostgreSQL | Phase 03 | Pooled (`DATABASE_URL`) for runtime; direct (`DATABASE_URL_UNPOOLED`) for migrations |
| ORM & Migrations | Drizzle ORM + Drizzle Kit | Phase 03 | Type-safe schema (`src/db/`) and versioned SQL migrations (`drizzle/`) |
| Authentication | Neon Auth / Managed Better Auth | Phase 03 | Exact mode (Managed Auth vs. self-hosted Better Auth) pending final selection |
| Future Semantic Memory | PostgreSQL `pgvector` extension | Post-MVP (P1/P2) | Native on Neon Free tier; shares 1 GB per-project storage budget |
| App Backend & Hosting | Next.js Route Handlers / Server Actions on Vercel | Phase 03+ | Single TypeScript codebase; replaces separate edge function runtime |
| Background Scheduling | External scheduler → secured Next.js Route Handlers | Phase 04 | Exact scheduler provider pending; authenticated via `CRON_SECRET` |
| AI Adapter | Provider-agnostic interface (`Google Gemini` via Vercel AI SDK) | Phase 04 | `ai` + `@ai-sdk/google`, configurable `GEMINI_MODEL` (default `gemini-2.5-flash`); no other providers yet |
| External Integrations | Read-only Calendar or GitHub first | Phase 06 | OAuth with minimum scopes and server-side token storage |
| Object / File Storage | Deferred (none bundled in Neon) | Pending / Post-MVP | MVP uses PostgreSQL + JSON exports |

## 3. Repository Structure

The repository uses Next.js's `src/` convention and separates UI, database, core domain engines, and migrations:

```text
jarvis/
├── src/
│   ├── app/            # App Router pages, layouts, and future Route Handlers
│   ├── components/     # Reusable UI components
│   │   ├── layout/     # Responsive shell (AppShell, DesktopSidebar, MobileBottomNav, PageContainer)
│   │   ├── shared/     # Editorial headers, activity items, state banners, Quick Capture
│   │   ├── theme/      # Dark/light ThemeProvider and ThemeToggle
│   │   └── ui/         # shadcn/ui (Base UI + Nova) primitives
│   ├── lib/            # Shared utilities, navigation, mock data now; auth & AI adapters later
│   ├── db/             # (Planned Phase 03) Neon client, Drizzle schema, RLS policy definitions
│   └── core/           # (Planned Phase 04+) Domain modules: observer, memory, rules, executor
├── drizzle/            # (Planned Phase 03) Generated Drizzle Kit SQL migrations
├── public/             # Static assets, PWA icons, and manifest (when added)
├── docs/               # Product blueprint, architecture, design system, roadmap
│   └── decisions/      # Architecture Decision Records (ADRs), e.g., 001-neon-database.md
├── tests/              # (Planned Phase 03+) Unit, integration, and security/RLS tests
├── .env.example        # Environment variable template (no real secrets)
├── AGENTS.md           # Coding agent instructions and governance
└── DEVELOPMENT_STATUS.md
```

## 4. Core System Modules (Target Architecture)

| Module | Responsibility |
| --- | --- |
| **Observer** | Synchronizes external sources via webhooks or scheduled polling; normalizes events and deduplicates inputs. |
| **Memory** | Stores facts, notes, projects, tasks, and events in Neon PostgreSQL with source provenance and timestamps (with future `pgvector` readiness). |
| **Intelligence** | Evaluates deterministic rules first; invokes the provider-agnostic AI adapter only when interpretation or summarization is needed and quota allows. |
| **Executor** | Validates permissions and confirmation requirements, runs approved actions, and records outcomes. |
| **Delivery** | Renders Home briefing, Activity feed, Jawir command surface, Memory workspace, Projects, Settings, and notifications. |

## 5. Standard Execution Flow

```text
Event / External Schedule / Owner Command
  → Input & Auth Validation (Session or CRON_SECRET)
  → Persist Event in Neon PostgreSQL (idempotent)
  → Rule Engine Evaluation
  → Optional Provider-Agnostic AI Call (quota-checked, concise context)
  → Output Schema & Allowlist Validation
  → Owner Confirmation (if sensitive / external mutation)
  → Execution
  → Audit Log (action_logs)
  → Delivery (Feed / Briefing / Notification)
```

### Reference Workflows (from Blueprint)

- **Morning Briefing (07:00 WIB / `Asia/Jakarta`):** External scheduler triggers a secured Route Handler that gathers relevant tasks and agenda items from Neon, generates a summary via a single AI call if quota permits, and stores the briefing. Falls back to a deterministic template if AI fails or quota is exhausted.
- **H-1 Deadline Reminder:** Deterministic rule engine checks unfinished tasks and emits at most one notification per task per threshold using an idempotency key. Uses **0 AI calls**.
- **GitHub Activity (Integration Phase):** Valid commit events update the timeline deterministically with deduplication and **0 AI calls**. Commit count is never treated as completion percentage.

## 6. Data Model Overview (Planned for Drizzle Schema)

Minimum entities defined by the Blueprint (to be authored in `src/db/schema.ts` and migrated via Drizzle Kit over `DATABASE_URL_UNPOOLED` in Phase 03+):

- `profiles` — `id`, `timezone` (default `Asia/Jakarta`), `preferences`
- `projects` / `tasks` — `owner_id`, `title`, `status`, `due_at`, `project_id`
- `memories` — `owner_id`, `content`, `source`, `created_at`, `tags` (extensible with `pgvector` embedding column in P1/P2)
- `events` — `source`, `external_id`, `payload`, `occurred_at`
- `briefings` / `notifications` — `owner_id`, `period`, `content`, `status`
- `integrations` — `provider`, `scopes`, `status`, `last_sync_at`
- `jobs` / `action_logs` — `type`, `idempotency_key`, `status`, `attempts`, `error`
- `ai_usage` — `provider`, `model`, `tokens`, `request_count`, `timestamp`

## 7. Security, Privacy & Free-First Guardrails

- **Access Control:** Disable public signups or restrict authentication strictly to the single owner account via Neon Auth / Better Auth. Enforce server-side `owner_id` checks and PostgreSQL RLS policies; test anonymous and cross-account denial.
- **Connection Separation:** Use `DATABASE_URL` (Neon `-pooler`) for runtime queries and `DATABASE_URL_UNPOOLED` (direct connection) strictly for Drizzle Kit migrations and schema pushes.
- **Secret Handling:** Database URLs, auth secrets, `CRON_SECRET`, AI API keys, and OAuth tokens stay strictly on the server. Never commit `.env*` files or secrets to Git.
- **Sensitive Memory Exclusion & Gemini Free-Tier Policy:** Memories marked `isSensitive = true` are strictly excluded from external AI context retrieval. Under Google's Gemini API Free Tier terms, prompts, tool schemas, context, and responses may be reviewed by human reviewers and used to improve Google products/models—never send secrets, credentials, or sensitive personal records to Gemini on the Free Tier.
- **Human-in-the-Loop:** Any external action that modifies data, sends messages, deletes records, or shares information requires explicit owner confirmation.
- **Quota & Resilience:** Default initial budget of 20 AI requests/day and max 3 steps per agent task (configurable), plus token/timeout/concurrency limits. Respect Neon Free tier limits (100 CU-hours/month, 1 GB storage/project, 5 GB egress/month) with scale-to-zero and zero automatic paid upgrades.

## 8. Pending Technical Decisions

1. **Auth integration mode (Resolved in Phase 03):** Selected **Neon Auth (Managed Better Auth)** via `@neon/auth` with single-owner profile locking (`src/lib/auth/owner.ts`).
2. **External scheduler provider (Phase 04):** Vercel Cron vs. GitHub Actions vs. Cloudflare Workers Cron.
3. **Binary backup/file storage (Phase 06 / Post-MVP):** Whether JSON export endpoints suffice for MVP or if a separate free-tier object store is needed later.
4. **Initial AI provider (Resolved for Phase 04):** **Google Gemini** (`gemini-2.5-flash` configurable via `GEMINI_MODEL`) using Vercel AI SDK (`ai` + `@ai-sdk/google`) behind a provider-agnostic interface. No other AI providers or active multi-provider fallback yet.
5. **Smart Daily Planner & Adaptive Scheduling:** Deterministic planning engine (`src/core/planner/daily-planner-pure.ts` & `src/core/planner/service.ts`) computes task priorities, available `Asia/Jakarta` time blocks, and schedule conflicts without Gemini, integrating with `UniversalActionEngine` for approval-gated Google Calendar mutations, `collectBriefingContext` / `buildDeterministicBriefing` for Morning Briefing / Midday Check / Daily Recap, and `getDailyPlan` for Chat AI.
