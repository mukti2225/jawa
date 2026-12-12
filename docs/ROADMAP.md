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

### Phase 07D — Security, Performance & Optimization *(Completed)*
- **Deliverables:** HTTP security headers & CSP (`next.config.ts`), `src/core/ai/agent-safety.ts` (default-deny tool capability policy, prompt-injection `frameUntrustedData`, `verifyApprovalBinding`), server-side emergency pause controls (`src/lib/workspace/safety-actions.ts`), Settings **System Health & Emergency Controls**, Neon `EXPLAIN ANALYZE` & `npm audit` verification, and `docs/SECURITY_AUDIT.md`, `docs/THREAT_MODEL.md`, `docs/PERFORMANCE_REPORT.md`, `docs/AGENT_SAFETY.md`, `docs/BACKUP_AND_RECOVERY.md`, `docs/PRODUCTION_READINESS.md`.

### Phase 08A — Agent Orchestrator *(Completed)*
- **Deliverables:** `src/core/agent/` (`agent_definitions`, `agent_runs`, `agent_plans`, `agent_steps`, `agent_approvals`, `agent_execution_events`), `JAWIR General Agent` (default disabled), deterministic intent & DAG plan validation, bounded execution loop, parameter-bound & expiring approvals, `/assistant` **Agent Mode**, Settings **Agent Orchestrator** controls, and `docs/AGENT_*.md`.

### Phase 08A.1 — Full Indonesian Localization & JAWIR Personality *(Completed)*
- **Deliverables:** Centralized `src/lib/i18n/` (`id-ID`, `Asia/Jakarta`, `IDR`), `src/core/ai/personality.ts` ("aku"/"kamu"), `lang="id"` layout/manifest/offline fallback, localized UI views, notifications, briefings, recommendations, and Agent Orchestrator outputs, plus `docs/LOCALIZATION.md` and `docs/JAWIR_PERSONALITY.md`.

### Phase 08B — Specialized Personal Agents *(Completed)*
- **Deliverables:** 6 specialized agents (`planning_agent`, `creative_agent`, `coding_agent`, `research_agent`, `analyst_agent`, `memory_agent`) + `jawir_general` fallback in `src/core/agent/`, deterministic-first `selectAgentForObjective` router (`auto`/`manual`), 6 read-only specialized tools, `DisabledWebSearchAdapter`, `drizzle/0010_busy_epoch.sql`, `/assistant` & `/settings` per-agent controls, and `docs/SPECIALIZED_AGENTS.md`, `docs/AGENT_ROUTING.md`, `docs/AGENT_CAPABILITIES.md`.

### Phase 08C — Goal-Oriented Agent Execution *(Completed)*
- **Deliverables:** Extended `goals` + 6 tables (`goal_milestones`, `goal_work_items`, `goal_plan_versions`, `goal_execution_policies`, `goal_execution_checkpoints`, `goal_deliverables`), deterministic goal decomposition & DAG validation (`src/core/goals/`), 3 execution policies (`manual`, `semi_automatic`, `scheduled_proactive`), checkpointed durable execution, deliverables, 6 goal background jobs (`src/core/jobs/registry.ts`), `/recommendations` Goal Workspace UI, and `docs/GOAL_*.md`, `docs/AGENT_CHECKPOINTS.md`, `docs/DELIVERABLE_MANAGEMENT.md`.

### Phase 08D — Multi-Agent Collaboration *(Completed)*
- **Deliverables:** 5 collaboration tables (`collaboration_workflows`, `collaboration_members`, `collaboration_tasks`, `agent_handoffs`, `collaboration_artifacts`), `src/core/collaboration/` (Team Formation, DAG validator, Sequential & Bounded Parallel `max 2` Team Orchestrator, Handoff Sanitizer, Result Aggregator, Conflict Detector, Quality Evaluator), 4 collaboration background jobs, `/assistant` **Kolaborasi Tim** workspace, and `docs/MULTI_AGENT_*.md`, `docs/AGENT_COLLABORATION.md`, `docs/AGENT_HANDOFF_PROTOCOL.md`, `docs/SHARED_WORKSPACE.md`, `docs/COLLABORATION_SECURITY.md`.

### Phase 08E — AI Model & Dynamic Budget Optimization *(Completed)*
- **Deliverables:** Default model upgraded to `gemini-3.5-flash-lite` (`AI_MODEL` / `GEMINI_MODEL`), centralized AI Budget Manager (`src/core/ai/budget-pure.ts` & `src/core/ai/budget-manager.ts`) with RPD/RPM/TPM enforcement, `America/Los_Angeles` quota reset window, manual chat reserve (`20`), concurrency queue (`max 2`), bounded exponential backoff + jitter retry on HTTP 429/503, per-agent & automation usage accounting (`agent_id`, `execution_mode`), `/settings` **Model & Penggunaan AI** panel, `drizzle/0013_superb_punisher.sql`, `docs/AI_BUDGET_MANAGER.md`, and `docs/MODEL_CONFIGURATION.md`.

### Phase 09 — Personal Knowledge Graph & Intelligent Memory *(Completed)*
- **Deliverables:** Extended `memories` + 6 Knowledge Graph tables (`knowledge_entities`, `knowledge_aliases`, `knowledge_relationships`, `knowledge_sources`, `knowledge_suggestions`, `knowledge_embeddings`, `drizzle/0014_red_moonstone.sql`), `src/core/knowledge/` (deterministic extraction, optional Zod-validated Gemini suggestions, entity resolution with manual review for ambiguous `person`/`organization`/`project` matches, temporal history, bounded hybrid retrieval, per-agent isolation, secure deletion), Context Engine & Background Jobs integration, `/memory` **Peta Pengetahuan** UI, and `docs/PERSONAL_KNOWLEDGE_GRAPH.md`, `docs/MEMORY_ARCHITECTURE.md`, `docs/ENTITY_RELATIONSHIPS.md`, `docs/KNOWLEDGE_RETRIEVAL.md`, `docs/KNOWLEDGE_PRIVACY.md`, `docs/SEMANTIC_SEARCH.md`.

### Phase 10A — Voice Interaction System *(Completed)*
- **Deliverables:** Browser-native Voice Interaction (`src/core/voice/types.ts`, `pure.ts`, `client.ts`) with capability detection, explicit mic permission, 60s max session, `AnalyserNode` amplitude metering, 12-state machine preventing `speaking -> listening` feedback loop, deterministic Voice Command Router (Quick Capture with approval, Voice Briefing, Memory Search, Specialized Agents, Chat), `profiles.voice_settings` (`drizzle/0015_oval_forgotten_one.sql`), `/assistant` **Mode Suara** UI, `/settings` **Suara & Mode Interaksi** panel, and `docs/VOICE_*.md`.

### Phase 10B — Visual Intelligence System *(Completed)*
- **Deliverables:** Multimodal `AIMessageInput` using AI SDK v7 `file` content parts (`src/core/ai/provider.ts`), `src/core/visual/` (magic-byte JPEG/PNG/WEBP validation, 3-image & 5 MB limits, anti-decompression bomb <=8192px/25MP, client Canvas resize & EXIF stripping, 6-mode deterministic router, sensitive visual hint guard, Knowledge Graph context integration), `visual_analyses` metadata-only table (`drizzle/0016_slow_junta.sql`), `/assistant` **Analisis Visual** tab, and `docs/VISUAL_INTELLIGENCE.md`, `docs/MULTIMODAL_ARCHITECTURE.md`, `docs/IMAGE_PROCESSING.md`, `docs/VISUAL_PRIVACY.md`, `docs/VISUAL_ANALYSIS_MODES.md`.

### Phase 10C — Document Intelligence & Document RAG *(Completed)*
- **Deliverables:** `src/core/documents/` (`unpdf@3.0.0`, `mammoth@1.13.1`, `read-excel-file@9.3.25` supporting PDF, DOCX, XLSX, CSV, TSV, TXT, MD, JSON; magic-byte & anti-executable validation, 8 analysis modes, deterministic spreadsheet `sum`/`avg`/`min`/`max`, deterministic diff & action-item extraction, page/section-cited RAG retrieval), `multimodal_documents` & `document_chunks` (`drizzle/0017_cool_juggernaut.sql`), `/memory` **Pustaka Dokumen** panel, `cleanup_expired_documents` job, `tests/phase10c-documents.test.ts`, and `docs/DOCUMENT_*.md`, `docs/SPREADSHEET_ANALYSIS.md`.

### Phase 10D — Unified Multimodal Agent Integration *(Completed)*
- **Deliverables:** `messages.content_parts` & `messages.source_citations` (`drizzle/0018_faulty_gabe_jones.sql`), `src/core/multimodal/` (Attachment Lifecycle, Capability Registry, mixed payload validator <=3.8 MB, Multimodal Intent Router, Context Builder & Orchestrator), `/assistant` `UnifiedComposer` (text + voice + image + document + agent routing + TTS read-aloud + source citations), `tests/phase10d-multimodal.test.ts`, and `docs/UNIFIED_MULTIMODAL_SYSTEM.md`, `docs/MULTIMODAL_*.md`, `docs/ATTACHMENT_LIFECYCLE.md`.

### Phase 10E — Mobile-First Personal AI Agent UX Refinement *(Completed)*
- **Deliverables:** Warm local light theme (`#FAF9F6`, `#594236`, `#24211E`, `#EEE9E1`), 5-destination navigation (`Beranda`, `JAWIR`, `Proyek`, `Ingatan`, `Pengaturan`) with keyboard-aware `MobileBottomNav`, `UnifiedComposer` with `Sheet` bottom sheet for attachments & advanced agent selection, XSS-safe `MarkdownContent` renderer (`src/lib/markdown-pure.ts`), concise `JAWIR_PERSONALITY`, grouped native mobile Settings (`Preferensi` & `Sistem`) with sub-views, List → Detail navigation for Proyek & Ingatan, `Permissions-Policy: microphone=(self)`, `tests/phase10e-ux.test.ts` (`106/106` tests), and updated `DESIGN_SYSTEM.md`, `JAWIR_PERSONALITY.md`, and `DEVELOPMENT_STATUS.md`.

### Phase 10F — Intelligence & Agent Optimization *(Completed)*
- **Deliverables:** `src/core/ai/intelligence-pure.ts`, deterministic Adaptive Execution Modes (`Quick`, `Deep`, `Agent`, `auto` default) integrated in `src/core/multimodal/orchestrator.ts`, project-scoped context isolation & `ContextTrace` in `src/core/ai/context-engine.ts`, memory deduplication & contradiction flagging, feedback learning (`submitResponseFeedbackAction`), deterministic Self-Evaluation Layer (`src/core/agent/evaluator.ts`), `tests/phase10f-intelligence.test.ts`, and `tests/phase10f-benchmark.test.ts` (`113/113` tests).

### Phase 11A — Web Search & Research Intelligence *(Completed)*
- **Deliverables:** `src/core/research/` (`types.ts`, `ssrf.ts`, `pure.ts`, `providers.ts`, `engine.ts`), SSRF-hardened `PublicWebReader`, XXE-safe `RSSProvider`, opt-in `GeminiGroundingProvider` (`GEMINI_SEARCH_GROUNDING_ENABLED="false"` default), `ResearchCacheProvider`, clickable URL citations, `UnifiedComposer` Web mode selector, `run_scheduled_research` job (`defaultEnabled: false`), `tests/phase11a-research.test.ts` (`117/117` tests), and `docs/WEB_SEARCH_ARCHITECTURE.md`, `RESEARCH_*.md`, `SEARCH_PROVIDER_CONFIGURATION.md`, `SCHEDULED_RESEARCH.md`.

### Unified Productivity System *(Completed)*
- **Deliverables:** Single-source `tasks` schema (`drizzle/0020_daily_tasks.sql`, `drizzle/0021_unified_productivity.sql`), `/tasks` Daily To-Do & progress tracking, `/agenda` direct Google Calendar management (`ev<hex>` base32hex ID fix), `/projects/[id]` tabbed Project Workspace (tasks, project memories, related agenda, activity), Beranda Unified Quick Action (`+ Tugas`, `+ Agenda`, `+ Proyek`, `+ Ingatan`), DB-backed Project Context in JAWIR Chat (`UnifiedComposer` + `orchestrator.ts`), `12s` scheduler time-budget optimization, and `task.reminder_due` Web Push pipeline fix (`140/140` unit tests).

### Intelligent Memory & Project Context *(Completed)*
- **Deliverables:** 7 standardized memory categories (`knowledge/types.ts`), deterministic `extractLongTermMemoryCandidate` & `detectMemoryConsolidationCandidates` (`memory-intelligence.ts`), immediate `invalidateOwnerContextCache` on memory CRUD/archive, `proposeCreateMemory` category & `projectId` approval flow, `Konteks & Sumber` transparency in JAWIR Chat, `/memory` scope filter + archive + consolidation UI, and `tests/intelligent-memory.test.ts` (`142/142` unit tests).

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

---

### Milestone Terkini — Smart Daily Planner & Adaptive Scheduling (Completed)
- **Engine:** `src/core/planner/daily-planner-pure.ts` & `src/core/planner/service.ts` (prioritas deterministik dengan alasan, time blocking `Asia/Jakarta`, deteksi konflik, evaluasi adaptif, persiapan besok, preferensi kerja persisten).
- **Integrasi:** Terhubung ke `Ringkasan Hari Ini` (`/planner`), `morning_briefing` / `midday_check` / `daily_recap`, `UniversalActionEngine` (`calendar.create_event`), dan tool Chat AI `getDailyPlan`.
- **Verifikasi:** `147/147` unit test, `lint`, `typecheck`, dan `production build` lulus.
