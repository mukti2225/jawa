# JAWIR — Scheduler Architecture & Deployment Guide

> **Endpoint:** `POST /api/cron/dispatch`  
> **Principle:** Scheduler-independent HTTP dispatch, zero persistent workers, deterministic jobs (`0` AI calls in Phase 06B) plus optional quota-guarded Daily Intelligence briefings (Phase 06C), and free-first Vercel + Neon compatibility.

---

## 1. Architecture Overview

JAWIR decouples scheduling from execution:
- An external HTTP scheduler (e.g., `cron-job.org` or Vercel Cron) sends `POST /api/cron/dispatch` with `Authorization: Bearer <CRON_SECRET>`.
- The dispatcher acquires a database-backed lease lock (`job_locks`), detects due jobs in `background_jobs`, runs them in dependency order within a bounded `20s` execution window, records `job_executions`, and persists any remaining due jobs for the next tick.
- All timestamps are stored in **UTC** in Neon PostgreSQL; UI displays convert to the owner's configured timezone (`Asia/Jakarta` by default).

### Timing Limitations & Scheduler Precision
- External free-tier HTTP schedulers (like `cron-job.org`) typically have jitter of several seconds to ~1 minute and minimum intervals of 1–15 minutes.
- Neon Free Tier computes scale to zero after 5 minutes of inactivity; the first cold request wakes compute in ~0.5–1.5 seconds.
- Therefore, JAWIR treats `interval_minutes` as a **minimum eligibility interval** (`next_run_at <= now`), not hard real-time cron precision.

---

## 2. Production Deployment & External `cron-job.org` Setup

> **Note:** Cloud automation is **pending** until the application is deployed to Vercel and an external scheduler is configured against the production URL.

### Required Production Environment Variables (Vercel)
Ensure all server-only variables from `.env.example` are configured in Vercel Project Settings, including:
- `DATABASE_URL` & `DATABASE_URL_UNPOOLED`
- `NEON_AUTH_BASE_URL`, `NEON_AUTH_JWKS_URL`, `NEON_AUTH_COOKIE_SECRET`
- `OWNER_EMAIL` (recommended for single-owner lock)
- `SCHEDULER_ENABLED` (`true` by default; `false` returns `503` from `/api/cron/dispatch`)
- `CRON_SECRET` (strong random 32+ byte secret)
- `INTEGRATION_ENCRYPTION_KEY`, `GITHUB_TOKEN`, `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET`, `GOOGLE_REDIRECT_URI`
- `GEMINI_API_KEY`, `AI_MODEL`

### `cron-job.org` Configuration
- **URL:** `https://<your-vercel-domain>/api/cron/dispatch`
- **Method:** `POST`
- **Headers:**
  - `Authorization: Bearer <YOUR_CRON_SECRET>`
  - `Content-Type: application/json`
- **Schedule:** Every **15** or **30 minutes** (recommended free-first cadence; dispatcher only runs jobs whose `next_run_at <= now`).

### Endpoint Verification & Troubleshooting
- **401 Unauthorized:** Missing or mismatched `Authorization: Bearer <CRON_SECRET>`.
- **429 Too Many Requests:** Burst protection triggered (called more than once within 30 seconds).
- **409 Conflict (`status: "locked"`):** Concurrent dispatch already running.
- **403 Forbidden:** `OWNER_EMAIL` or single `profiles` row not found.
