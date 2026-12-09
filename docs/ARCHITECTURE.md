# JARVIS — System Architecture

> Derived from `docs/PRODUCT_BLUEPRINT.md` (Sections 03, 04, 05, and 07).  
> Status: **Phase 01 Foundation** — documents the verified web foundation alongside the target modular architecture for upcoming phases.

## 1. Architectural Principles

1. **Single-user personal system:** One owner account, one codebase, one source of truth. No multi-tenant abstractions.
2. **Proactive-first execution:** Background jobs and rule engines produce briefings, alerts, and timeline updates even when the browser is closed.
3. **Rule engine before AI:** Deterministic logic handles CRUD, deadlines, deduplication, and syncing. AI is an optional, quota-bounded layer with template fallbacks.
4. **Degrade gracefully:** Core workspace features (tasks, projects, memory, activity history) remain usable when AI quotas are exhausted or external integrations fail.
5. **Privacy and auditability by design:** Server-side secrets, strict data isolation (RLS), untrusted external inputs, schema-validated AI outputs, and auditable action logs.

## 2. Technology Stack

### Active in Phase 01 (Verified)

| Layer | Technology | Notes |
| --- | --- | --- |
| Framework | Next.js `16.5.1` (App Router) | `src/` directory, `cacheComponents: true`, `partialPrefetching: true`, Turbopack CSS loader |
| UI Runtime | React `19.3.1` | Server Components by default (`rsc: true`) |
| Language | TypeScript `^5` | `strict: true`, path alias `@/*` → `./src/*` |
| Styling | Tailwind CSS `4.3.3` | CSS variables + `tw-animate-css` |
| Component System | shadcn/ui (`base-nova` preset) + `@base-ui/react` | Accessible headless primitives with Nova styling |
| Typography | Geist (`Geist`, `Geist_Mono`) | Loaded via `next/font/google` |
| Icons | Lucide (`lucide-react`) | Consistent outline iconography |
| Linting | ESLint `^10` + `eslint-config-next` | Core Web Vitals + TypeScript rules |

### Planned for Later Phases (Not Yet Connected)

| Layer | Planned Technology | Target Phase |
| --- | --- | --- |
| Auth & Database | Supabase Auth + PostgreSQL (with RLS) | Phase 01–02 |
| Backend / Scheduling | Next.js Route Handlers, Supabase Edge Functions, Supabase Cron | Phase 03 |
| AI Adapter | Single primary provider (Gemini or Groq) with compatible fallback interface | Phase 04 |
| External Integrations | Read-only Calendar or GitHub first (OAuth, minimum scopes) | Phase 05 |
| Hosting & PWA | Vercel + Web App Manifest + Service Worker (app shell caching) | Phase 01 / 06 |

## 3. Repository Structure

The repository uses Next.js's `src/` convention and maps the Blueprint's modular layout as follows:

```text
jarvis/
├── src/
│   ├── app/            # App Router pages, layouts, and future Route Handlers
│   ├── components/     # Reusable UI components
│   │   └── ui/         # shadcn/ui (Base UI + Nova) primitives
│   ├── lib/            # Shared utilities now; auth, db, and AI adapters in later phases
│   └── core/           # (Planned) Domain modules: observer, memory, rules, executor
├── public/             # Static assets, PWA icons, and manifest (when added)
├── docs/               # Product blueprint, architecture, design system, roadmap
│   └── decisions/      # (Planned) Architecture Decision Records (ADRs)
├── supabase/           # (Planned) Database migrations and Edge Functions
├── tests/              # (Planned) Unit, integration, and security/RLS tests
├── AGENTS.md           # Coding agent instructions and governance
└── DEVELOPMENT_STATUS.md
```

## 4. Core System Modules (Target Architecture)

| Module | Responsibility |
| --- | --- |
| **Observer** | Synchronizes external sources via webhooks or scheduled polling; normalizes events and deduplicates inputs. |
| **Memory** | Stores facts, notes, projects, tasks, and events with source provenance and timestamps. |
| **Intelligence** | Evaluates deterministic rules first; invokes AI only when interpretation or summarization is needed and quota allows. |
| **Executor** | Validates permissions and confirmation requirements, runs approved actions, and records outcomes. |
| **Delivery** | Renders Home briefing, Activity feed, Jarvis command surface, Memory workspace, Settings, and notifications. |

## 5. Standard Execution Flow

```text
Event / Schedule / Command
  → Input Validation
  → Persist Event (idempotent)
  → Rule Engine Evaluation
  → Optional AI Call (quota-checked, concise context)
  → Output Schema & Allowlist Validation
  → Owner Confirmation (if sensitive / external mutation)
  → Execution
  → Audit Log
  → Delivery (Feed / Briefing / Notification)
```

### Reference Workflows (from Blueprint)

- **Morning Briefing (07:00 WIB / `Asia/Jakarta`):** Scheduler gathers relevant tasks and agenda items, generates a summary via a single AI call if quota permits, and stores the briefing. Falls back to a deterministic template if AI fails or quota is exhausted.
- **H-1 Deadline Reminder:** Deterministic rule engine checks unfinished tasks and emits at most one notification per task per threshold. Uses **0 AI calls**.
- **GitHub Activity (Phase 05):** Valid commit events update the timeline deterministically with deduplication and **0 AI calls**. Commit count is never treated as completion percentage.

## 6. Data Model Overview (Planned)

Minimum entities defined by the Blueprint (to be implemented with migrations and RLS in later phases):

- `profiles` — `id`, `timezone` (default `Asia/Jakarta`), `preferences`
- `projects` / `tasks` — `owner_id`, `title`, `status`, `due_at`, `project_id`
- `memories` — `owner_id`, `content`, `source`, `created_at`, `tags`
- `events` — `source`, `external_id`, `payload`, `occurred_at`
- `briefings` / `notifications` — `owner_id`, `period`, `content`, `status`
- `integrations` — `provider`, `scopes`, `status`, `last_sync_at`
- `jobs` / `action_logs` — `type`, `idempotency_key`, `status`, `attempts`, `error`
- `ai_usage` — `provider`, `model`, `tokens`, `request_count`, `timestamp`

## 7. Security, Privacy & Free-First Guardrails

- **Access Control:** Disable public signups or restrict authentication strictly to the owner account. Enforce PostgreSQL RLS on every personal table and test anonymous and cross-account denial.
- **Secret Handling:** AI API keys, OAuth credentials, and service-role keys stay strictly on the server. Never commit `.env*` files or secrets to Git.
- **Prompt Injection Defense:** Treat external content (calendar descriptions, commits, emails) as untrusted data, never executable instructions. Validate AI output against strict schemas and tool allowlists.
- **Human-in-the-Loop:** Any external action that modifies data, sends messages, deletes records, or shares information requires explicit owner confirmation.
- **Data Ownership & Provenance:** Support memory export/deletion, integration disconnect, and secret-free logs. Always display source and sync time, and distinguish facts, inferences, and suggestions.
- **Quota & Resilience:** Default initial budget of 20 AI requests/day and max 3 steps per agent task (configurable), plus token/timeout/concurrency limits. Use bounded retries with backoff and idempotent job keys (`idempotency_key`) to prevent duplicate notifications. No automatic paid upgrades.
