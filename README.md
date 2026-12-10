# JARVIS

**Your life, connected.**  
A single-user, mobile-first, proactive **Personal Intelligence System** designed to help its owner understand what is happening, know what needs attention, and take action without always having to start a chat with AI.

## Core Principles

- **Personal-first:** Single owner account only — no multi-tenant SaaS, billing, or public social features.
- **Mobile-first, desktop-enhanced:** Companion feel on mobile, focused command center on desktop, single codebase.
- **Proactive-first:** Daily briefings, attention items, and actionable signals come before chat.
- **Free-first:** Target Rp0 operational cost while free tiers remain available; no automatic paid upgrades.
- **Privacy-first:** Strict owner isolation, server-side secrets, untrusted external inputs, and explicit confirmations for sensitive actions.
- **Modular architecture:** Deterministic rules before AI, with graceful template fallbacks.

## Technology Stack

### Active Stack (Phase 01 – Phase 07A Prepared)
- **Framework:** Next.js App Router (`16.5.x`, `src/` directory)
- **Language:** TypeScript (`strict: true`)
- **Styling:** Tailwind CSS v4 + shadcn/ui (`base-nova`) + Base UI + Geist + Lucide
- **Database & Auth:** Neon Serverless PostgreSQL (`33` tables) + Drizzle ORM + Neon Auth
- **AI & Integrations:** Google Gemini (`gemini-2.5-flash` via Vercel AI SDK), GitHub, Google Calendar, Gmail, Google Drive (read-only)
- **Proactive Core:** Observer, Rule Engine, Job Dispatcher, Daily Intelligence, Recommendation Engine, Notification Engine & Web Push (VAPID)
- **Deployment Target:** Vercel Hobby + Neon + external scheduler (Phase 07B)

## Getting Started

```bash
npm install
npm run dev
```

Open `http://localhost:3000` in your browser.

### Available Scripts

- `npm run dev` — Start local development server
- `npm run lint` — Run ESLint
- `npm run typecheck` — Run TypeScript type check (`tsc --noEmit`)
- `npm run build` — Build production bundle
- `npm run start` — Start production server

> **Environment Variables:** Copy `.env.example` to `.env.local` and configure required values per [docs/ENVIRONMENT_VARIABLES.md](file:///Users/apple/Project%20Web/jarvis/docs/ENVIRONMENT_VARIABLES.md) and [docs/DEPLOYMENT.md](file:///Users/apple/Project%20Web/jarvis/docs/DEPLOYMENT.md).

## Documentation Map

- `docs/PRODUCT_BLUEPRINT.md` — Primary product source of truth
- `docs/ARCHITECTURE.md` — System architecture, modules, and security boundaries
- `docs/DESIGN_SYSTEM.md` — Mobile-first monochrome + lavender design system
- `docs/ROADMAP.md` — Phased delivery plan and MVP Definition of Done
- `docs/decisions/001-neon-database.md` — ADR-001: Neon PostgreSQL + Drizzle + Neon Auth
- `docs/DEPLOYMENT.md` — Vercel Hobby deployment, OAuth updates, backup & rollback
- `docs/PRODUCTION_CHECKLIST.md` — Production readiness verification checklist
- `docs/ENVIRONMENT_VARIABLES.md` — Complete environment variable reference
- `DEVELOPMENT_STATUS.md` — Current progress, QA status, and next steps
- `AGENTS.md` — Coding agent governance and instructions
