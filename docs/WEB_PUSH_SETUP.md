# JARVIS — Web Push Setup Guide (VAPID)

> **Runtime:** Node.js (`web-push` library)  
> **Cost:** Rp0 (standards-based Web Push, zero third-party push brokers)

---

## 1. Generate VAPID Keys (One-Time Manual Step)

Run once locally and never commit keys to Git:

```bash
npx web-push generate-vapid-keys
```

Add the generated keys to `.env.local` (and Vercel Environment Variables for production):

```env
NOTIFICATIONS_ENABLED="true"
WEB_PUSH_ENABLED="true"
NEXT_PUBLIC_VAPID_PUBLIC_KEY="<your-public-key>"
VAPID_PRIVATE_KEY="<your-private-key>"
VAPID_SUBJECT="mailto:your-email@example.com"
```

---

## 2. Browser & Device Subscription Flow

1. Open `/settings` -> **Notifications & Web Push** on a supported HTTPS browser (`localhost` is treated as a secure context).
2. Click **Enable Push on This Device** (JARVIS never requests permission automatically on page load).
3. Approve the browser prompt; `ServiceWorkerRegister` + `/sw.js` registers the `PushManager` subscription and sends it to `POST /api/notifications/subscriptions`.
4. Click **Send Test Notification** to verify in-app + Web Push delivery.

---

## 3. Known Limitations

- Background scheduled push delivery requires Vercel deployment + external scheduler (`POST /api/cron/dispatch`).
- iOS Safari requires adding the PWA to the Home Screen (`display: standalone`) on iOS 16.4+ for Web Push support.
- Real mobile device push delivery must be tested on an actual supported HTTPS device after deployment.
