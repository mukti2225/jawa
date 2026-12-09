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

### Active (Phase 01–02)
- **Framework:** Next.js App Router (`16.5.x`, `src/` directory)
- **Language:** TypeScript (`strict: true`)
- **Styling:** Tailwind CSS v4
- **UI Components:** shadcn/ui (`base-nova` preset) + Base UI (`@base-ui/react`)
- **Typography & Icons:** Geist (`Geist`, `Geist_Mono`) + Lucide React

### Planned Backend & Infrastructure (Phase 03+, per ADR-001)
- **Database:** Neon Serverless PostgreSQL (`pgvector` ready for future semantic memory)
- **ORM & Migrations:** Drizzle ORM + Drizzle Kit
- **Authentication:** Neon Auth / Managed Better Auth
- **Hosting & Backend:** Vercel (Next.js Route Handlers & Server Actions)
- **Future Scheduling:** External scheduler calling secured Route Handlers
- **Future AI Layer:** Provider-agnostic AI adapter with daily quota limits and template fallbacks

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

> **Environment Variables:** Copy `.env.example` to `.env.local` when starting Phase 03 (database/auth setup). Phase 01–02 runs entirely with local typed mock data and requires no secrets.

## Documentation Map

- `docs/PRODUCT_BLUEPRINT.md` — Primary product source of truth
- `docs/ARCHITECTURE.md` — System architecture, modules, and security boundaries
- `docs/DESIGN_SYSTEM.md` — Mobile-first monochrome + lavender design system
- `docs/ROADMAP.md` — Phased delivery plan and MVP Definition of Done
- `docs/decisions/001-neon-database.md` — ADR-001: Neon PostgreSQL + Drizzle + Neon Auth
- `DEVELOPMENT_STATUS.md` — Current progress, QA status, and next steps
- `AGENTS.md` — Coding agent governance and instructions
