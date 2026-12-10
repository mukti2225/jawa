# JARVIS — Notification Engine

> **Location:** `src/core/notifications/` (`types.ts`, `policy.ts`, `web-push.ts`, `engine.ts`)  
> **UI:** Shell Notification Bell, Inbox (`/notifications`), Settings (`Notifications & Web Push`)  
> **Database:** `notifications`, `notification_preferences`, `push_subscriptions`, `notification_deliveries` (`drizzle/0008_petite_ken_ellis.sql`)

---

## 1. Notification Sources & Categories (`0` AI Calls)

`collectPendingNotificationsFromSources()` deterministically pulls high-signal events from Neon without calling Gemini:
- `task_deadline`, `calendar_event`, `schedule_conflict`, `daily_briefing`, `daily_recap`, `weekly_review`, `recommendation`, `external_activity`, `integration_failure`, `ai_warning`, `system_alert`.

Every notification stores `deduplicationKey`, `groupKey`, `relatedUrl` (validated relative same-origin path), `deliveryStatus`, `readAt`, `dismissedAt`, and `expiresAt`.

---

## 2. Delivery Policy & Quiet Hours

- **Timezone & Quiet Hours:** Defaults to `Asia/Jakarta` and `23:00–07:00` (cross-midnight supported in `isWithinQuietHours()`). Non-urgent push notifications are suppressed/deferred during quiet hours; `critical` alerts are allowed through.
- **Priority & Daily Caps:** Defaults to `minPushPriority = "high"` and `maxNonUrgentPushPerDay = 5`.
- **Provider Acceptance vs Device Display:** `notification_deliveries` records `accepted_by_provider` when the push service returns HTTP 2xx; JARVIS never claims confirmed on-device display from provider acceptance alone.
- **In-App Fallback:** When Web Push is unsupported, denied, or unconfigured, all notifications remain accessible in `/notifications`.

---

## 3. Security & Privacy

- **Owner Isolation:** All subscription endpoints (`POST`/`DELETE /api/notifications/subscriptions`) and inbox actions require authenticated single-owner access.
- **SSRF Protection:** `validatePushEndpointUrl()` enforces `https://` and blocks `localhost`, loopback (`127.*`, `::1`), private RFC1918 (`10.*`, `172.16-31.*`, `192.168.*`), link-local (`169.254.*`, `fe80:*`), and embedded credentials.
- **Safe Payloads & Clicks:** Push payloads omit confidential email bodies and document contents; `isSafeSameOriginUrl()` restricts click navigation to relative `/` paths.
