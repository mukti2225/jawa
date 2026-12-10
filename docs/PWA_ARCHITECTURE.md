# JAWIR — PWA Architecture

> **Manifest:** [src/app/manifest.ts](file:///Users/apple/Project%20Web/jarvis/src/app/manifest.ts) (`/manifest.webmanifest`)  
> **Service Worker:** [public/sw.js](file:///Users/apple/Project%20Web/jarvis/public/sw.js) (`jawir-static-v2`)  
> **Offline Fallback:** [public/offline.html](file:///Users/apple/Project%20Web/jarvis/public/offline.html)

---

## 1. Single Service Worker & Cache Boundaries

JAWIR registers one application-scope Service Worker (`/sw.js`) via `ServiceWorkerRegister`.

- **Pre-cached Public Assets:** `/offline.html`, `/icons/icon.svg`, `/icons/icon-192.png`, `/icons/icon-512.png`.
- **Runtime Cache Allowlist:** Only `/_next/static/*`, `/icons/*`, and `/offline.html`.
- **Strict Exclusions (Never Cached):** `/api/*`, `/auth/*`, authenticated HTML responses, OAuth tokens, emails, Drive metadata, AI conversations, or personal memories.
- **Navigation Offline Fallback:** Only top-level `navigate` requests fall back to `/offline.html` when the network fails; stale private data is never displayed as current.

---

## 2. Safe App Updates & Installation

- **Update Flow:** When a waiting Service Worker is detected, `PwaStatusBanner` displays a non-intrusive **Update JAWIR** banner (`SKIP_WAITING` + reload only when clicked by the owner). Obsolete caches are deleted during `activate`.
- **Install Flow:** `InstallCard` (in Settings -> **App & Data**) handles `beforeinstallprompt` on Android/Desktop Chromium, provides manual Home Screen / Dock guidance on iOS/iPadOS/macOS Safari, and automatically hides install prompts when `display-mode: standalone` is active.

---

## 3. Application Shortcuts

Defined in `manifest.ts` using safe relative routes (zero automatic mutations on open):
- **Open JAWIR** (`/`)
- **Create Task** (`/?capture=task`)
- **Capture Note or Idea** (`/?capture=note`)
- **Latest Briefing** (`/briefings`)
