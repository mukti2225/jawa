# JARVIS — Integrations Architecture

> **Scope:** Read-only external integrations for GitHub, Google Calendar, Gmail, and Google Drive.  
> **Principle:** Deterministic synchronization (`0` AI calls), strict deduplication, minimum scopes, and server-side credential protection.

---

## 1. Connected Applications Matrix

| Integration | Auth Method | Minimum Scope(s) | Storage Tables | AI Access |
| --- | --- | --- | --- | --- |
| **GitHub** | Fine-grained PAT (`GITHUB_TOKEN`) | Read-only commits, issues, PRs | `integrations`, `external_events` | Read-only tools (`listGitHubRepositories`, `getGitHubActivity`) + concise Context Engine |
| **Google Calendar** | Incremental Google OAuth 2.0 | `calendar.readonly` | `oauth_tokens`, `integrations`, `external_events` | Excluded by default |
| **Gmail** | Incremental Google OAuth 2.0 | `gmail.readonly` | `oauth_tokens`, `integrations`, `gmail_messages`, `external_events` | **Excluded by default** (`ALLOW_GOOGLE_WORKSPACE_AI=false`) |
| **Google Drive** | Incremental Google OAuth 2.0 | `drive.metadata.readonly` | `oauth_tokens`, `integrations`, `drive_files`, `external_events` | **Excluded by default** (`ALLOW_GOOGLE_WORKSPACE_AI=false`) |

---

## 2. Unified Incremental Google OAuth Flow

Implemented in `src/core/integrations/google-oauth.ts` and `src/app/api/integrations/google/`:

1. **Connect (`GET /api/integrations/google/connect?service=google_calendar|gmail|google_drive`):**
   - Requires authenticated single-owner session.
   - Generates a random CSRF nonce stored in an `HttpOnly` cookie (`jarvis_google_oauth_state`).
   - Requests `openid email` + only the requested service's minimum read-only scope, with `include_granted_scopes=true` and `access_type=offline`.
2. **Callback (`GET /api/integrations/google/callback`):**
   - Validates `state` against the HTTP-only cookie and owner session.
   - Exchanges authorization `code` for tokens and verifies actual granted scopes via `oauth2.googleapis.com/tokeninfo`.
   - Handles denied or partial grants without crashing—marks only services whose required scope is actually present as `connected`.
   - Preserves any existing `refresh_token` if Google omits it on incremental re-consent.
   - Encrypts `access_token` and `refresh_token` with AES-256-GCM (`src/core/integrations/crypto.ts`) before persisting to `oauth_tokens`.
3. **Token Refresh:**
   - `getValidGoogleAccessToken(ownerId, service)` automatically refreshes expired access tokens using the encrypted `refresh_token`.
   - If refresh fails (`invalid_grant`), affected Google integrations are marked `error` (`Reconnect Needed`) with clear UI feedback.
4. **Shared-Grant-Aware Disconnect:**
   - Disconnecting one Google service marks that service `disconnected` and deletes its cached metadata (`gmail_messages`, `drive_files`, or `external_events`).
   - The shared Google OAuth token is revoked via `oauth2.googleapis.com/revoke` **only** when no other Google services remain connected.

---

## 3. Synchronization & Data Retention

- **Manual Sync (`0` AI Calls):** Triggered explicitly from Settings (`Sync Now`). No continuous polling or background loops in Phase 05B.
- **Bounded Windows:**
  - GitHub: up to 5 tracked repos, 5 commits / 5 open issues / 5 PRs per repo.
  - Google Calendar: next 14 days, max 25 events.
  - Gmail: last 20 inbox messages via `format=metadata` (`From`, `Subject`, `Date`, `snippet`, labels `UNREAD`, `IMPORTANT`, `STARRED`, deep-link URL). **No attachments downloaded; no full email bodies stored by default.**
  - Google Drive: 25 most recently modified non-trashed files (`id`, `name`, `mimeType`, `modifiedTime`, `webViewLink`). **No document downloads or content scopes.**
- **Deduplication:** `external_events` enforces a unique index on `(owner_id, provider, external_id)`; `gmail_messages` and `drive_files` use `(owner_id, message_id)` and `(owner_id, file_id)` upserts.

---

## 4. Deterministic Intelligence (Without AI)

- Unread email count (`getUnreadGmailCount`)
- Important/starred email detection via Gmail labels (`IMPORTANT`, `STARRED`)
- Recently modified Drive files & project-document linking (`drive_files.project_id`)
- Normalized external timeline and audit logs in `/activity` and `/`
