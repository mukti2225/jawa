# JAWIR — Mobile Experience Standards

> **Viewport & Safe Areas:** `viewportFit: "cover"`, `min-h-dvh`, `pb-24` clearance for bottom navigation, `>= 44px` touch targets.

---

## 1. Navigation & Layout Hierarchy

- **Mobile (`< 768px`):** Compact sticky header (`h-14`) with **JAWIR** brand, Projects shortcut, Quick Capture (`+`), Notification Bell (`NotificationBell`), and Theme Toggle, paired with the 5-tab `MobileBottomNav`.
- **Desktop (`>= 768px`):** Persistent `DesktopSidebar` (`w-60` / `lg:w-64`) with Quick Capture, navigation, Notification Bell, and sign-out controls.

---

## 2. Mobile Quick Capture & Shortcuts

- `QuickCaptureDialog` supports `note`, `task`, and `idea` types backed by `quickCaptureAction` (single-owner authenticated + Zod validated).
- Duplicate submissions are blocked while `pending` is true.
- Opening `/?capture=task|note|idea` pre-selects the type via `parseCaptureShortcut` and clears the query parameter cleanly without executing any mutation until submitted.

---

## 3. Offline & Error Ergonomics

- `PwaStatusBanner` listens to `online`/`offline` events and renders an unobtrusive amber status bar with **Retry connection** when offline.
- Online-only features (AI chat, briefings generation, sync, and live mutations) clearly indicate unavailability when offline.
