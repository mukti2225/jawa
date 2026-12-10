# JARVIS — Integration Security & Privacy Policy

> **Scope:** Security, encryption, prompt-injection defense, and Google API Services User Data Policy compliance for JARVIS integrations.

---

## 1. Credential & Token Protection

- **Server-Only Secrets:** `GITHUB_TOKEN`, `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET`, `INTEGRATION_ENCRYPTION_KEY`, and `GEMINI_API_KEY` are strictly server-side environment variables and are never exposed to client bundles or logs.
- **Encrypted OAuth Storage:** Google `access_token` and `refresh_token` values are encrypted at rest in Neon PostgreSQL (`oauth_tokens`) using **AES-256-GCM** (`src/core/integrations/crypto.ts`) with a unique 12-byte IV and authentication tag per encryption.
- **Single-Owner Authorization:** Every OAuth connect/callback route, Server Action, and database query enforces the authenticated single-owner session (`src/lib/auth/owner.ts`) and `owner_id` scoping.

---

## 2. Google Workspace API User Data Policy & Gemini Free Tier

Per Google's **API Services User Data Policy (Limited Use)** and **Gemini API Free Tier** terms:
- Google Workspace data (Gmail and Google Drive) must not be transferred to generalized AI/ML models that may review or train on user inputs.
- **Default AI Exclusion:** JARVIS excludes Gmail and Google Drive data from external Gemini AI processing by default (`ALLOW_GOOGLE_WORKSPACE_AI` defaults to `false`).
- Read-only AI tools (`get_unread_email_count`, `get_recent_email_metadata`, `get_important_emails`, `search_email_metadata`, `get_recent_drive_files`, `search_drive_files`) are gated by this server-side check and return a privacy-blocked notice while disabled.
- Email bodies and attachments are never downloaded or forwarded to external AI providers.

---

## 3. Prompt Injection & External Data Handling

- All external content (GitHub commit messages/issues/PRs, Calendar titles/locations, Gmail subjects/snippets, Drive filenames) is treated as **untrusted data**, never executable instructions.
- No integration has write permissions (`github` PAT is read-only; Google scopes are `calendar.readonly`, `gmail.readonly`, `drive.metadata.readonly`).
- No automated email sending, file editing, deletion, or repository mutation tools exist.

---

## 4. Data Retention & Deletion

- **Metadata Only:** Only bounded metadata is cached in Neon PostgreSQL (`gmail_messages`, `drive_files`, `external_events`).
- **Clean Disconnect:** Disconnecting any Google service in `/settings` immediately deletes its cached metadata rows from Neon PostgreSQL and revokes the shared Google OAuth token once no Google services remain connected.
