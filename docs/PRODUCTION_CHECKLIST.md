# JARVIS — Production Readiness Checklist

## Code & Build
- [x] `npm run lint` passes with 0 errors
- [x] `npm run typecheck` passes with 0 errors
- [x] `npm run build` succeeds cleanly (all 19 routes)
- [x] All unit tests pass (`21/21` across Phase 06B–06E)
- [x] Node.js runtime explicitly pinned on `/api/cron/dispatch`, `/api/notifications/subscriptions`, and `/api/export`
- [x] `.env*`, `.vercel`, and `.neon` excluded in `.gitignore`

## Security & Privacy
- [x] Single-owner auth (`getOwnerContext` / `requireOwnerForPage` / `requireOwnerForAction` + `OWNER_EMAIL`)
- [x] `CRON_SECRET` constant-time Bearer check on `POST /api/cron/dispatch`
- [x] AES-256-GCM encryption for stored Google OAuth tokens
- [x] SSRF validation on Web Push endpoints (`validatePushEndpointUrl`)
- [x] Sensitive memories, Gmail, and Google Drive excluded from Gemini by default
- [x] Zero hardcoded `localhost` URLs in `src/`

## Manual Owner Actions Required on Vercel
- [ ] Create Vercel project & set Production environment variables
- [ ] Add `https://<domain>` & callback URI to Google Cloud OAuth Console
- [ ] Add `https://<domain>` to Neon Auth trusted origins
- [ ] Verify sign-in, Home, Briefings, Recommendations, Notifications, and `/api/export` on production HTTPS
- [ ] Generate VAPID keys and re-subscribe browser/mobile devices on production HTTPS
- [ ] *(Phase 07B)* Configure `cron-job.org` against `https://<domain>/api/cron/dispatch`
