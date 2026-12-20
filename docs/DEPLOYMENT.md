# JAWIR — Vercel Production Deployment Guide

> **Target Platform:** Vercel Hobby (Free Tier) + Neon PostgreSQL (Free Tier)  
> **Phase 07A Scope:** Prepare and verify production readiness. Do **not** activate external `cron-job.org` scheduling until Phase 07B after production deployment is verified.

---

## 1. Pre-Deployment Requirements

1. **Neon Database Isolation:**
   - Use your dedicated `production` Neon branch for the runtime `DATABASE_URL`. The restricted `jawir_runtime` role is available for a future connection change. See [the RLS rollout](ROW_LEVEL_SECURITY.md).
   - Keep the direct administrator `DATABASE_URL_UNPOOLED` in the migration environment.
   - Do **not** attach untrusted Vercel Preview deployments to the personal production database; create a separate Neon branch for Preview if needed.
   - Apply pending Drizzle migrations manually from a trusted environment before traffic hits new code:
     ```bash
     npx drizzle-kit migrate
     ```
2. **Encryption Key Preservation:**
   - Copy the exact `INTEGRATION_ENCRYPTION_KEY` from `.env.local` into Vercel Production Environment Variables so existing encrypted Google OAuth tokens remain decryptable.

---

## 2. Manual Vercel Deployment Steps

1. Push the repository to your private GitHub repository (verify `.env.local` is **not** tracked by Git).
2. In **Vercel Dashboard -> Add New Project**, import the `jarvis` repository.
3. Configure **Environment Variables** (Production scope only) per [ENVIRONMENT_VARIABLES.md](file:///Users/apple/Project%20Web/jarvis/docs/ENVIRONMENT_VARIABLES.md):
   - Set `NEXT_PUBLIC_APP_URL="https://<your-vercel-domain>"`
   - Set `GOOGLE_REDIRECT_URI="https://<your-vercel-domain>/api/integrations/google/callback"`
   - Set `OWNER_EMAIL`, `CRON_SECRET`, `DATABASE_URL`, `NEON_AUTH_BASE_URL`, `NEON_AUTH_COOKIE_SECRET`, `GEMINI_API_KEY`, `GITHUB_TOKEN`, `GITHUB_USERNAME`, `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET`, `INTEGRATION_ENCRYPTION_KEY`.
   - Optionally generate and set VAPID keys (`NEXT_PUBLIC_VAPID_PUBLIC_KEY`, `VAPID_PRIVATE_KEY`, `VAPID_SUBJECT`, `WEB_PUSH_ENABLED="true"`).
4. Click **Deploy** and wait for the production build to complete.

---

## 3. Post-Deployment Updates (Google OAuth & Web Push)

1. **Google Cloud Console -> OAuth 2.0 Client:**
   - Add Authorized JavaScript origin: `https://<your-vercel-domain>`
   - Add Authorized redirect URI: `https://<your-vercel-domain>/api/integrations/google/callback`
2. **Neon Auth Trusted Origins:**
   - Add `https://<your-vercel-domain>` to Neon Auth allowed origins/redirect URLs.
3. **Web Push Re-Registration:**
   - Browser Push subscriptions are origin-specific (`localhost` subscriptions do not transfer). After deployment, open `https://<your-vercel-domain>/settings` and click **Enable Push on This Device**.

---

## 4. Backup & Rollback Procedures

- **Data Backup:** Before major migrations, download a personal workspace JSON backup via `GET /api/export` (or Settings -> **Data & Backup**) and optionally create a Neon branch snapshot in the Neon Console.
- **Application Rollback:** In Vercel Dashboard -> **Deployments**, promote the previous healthy deployment with **Instant Rollback**.
- **Database Rollback:** Restore a Neon branch point-in-time snapshot from the Neon Console (`Branches -> Restore`). Never run destructive `DROP` migrations automatically.

---

## 5. Phase 07B — Scheduler Activation (Deferred)

Keep `cron-job.org` **disabled** during Phase 07A. Once production deployment, login, and HTTPS routes are verified, proceed to Phase 07B to configure `POST https://<your-vercel-domain>/api/cron/dispatch` with `Authorization: Bearer <CRON_SECRET>` every 15–30 minutes.
