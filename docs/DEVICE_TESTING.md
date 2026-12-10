# JAWIR — Physical Device & Standalone PWA Testing Guide

> **Production Origin:** `https://ai-jawir.vercel.app`  
> Note: Automated headless browser tests verify local responsiveness and routes; real device installation and OS push delivery must be verified manually on physical hardware.

---

## 1. Android Chrome Checklist
- [ ] Open `https://ai-jawir.vercel.app` and sign in.
- [ ] Open `/settings` -> **App & Data** -> tap **Install JAWIR** (or browser menu -> *Install app*).
- [ ] Launch JAWIR from Home Screen (verify standalone mode, `JAWIR` icon, `#101010` theme).
- [ ] Long-press app icon -> verify shortcuts (*Create Task*, *Capture Note or Idea*, *Latest Briefing*).
- [ ] Enable Web Push in `/settings` and trigger **Send Test Notification**; tap notification to verify deep link navigation.
- [ ] Enable Airplane Mode -> navigate -> verify `/offline.html` fallback & **Retry Connection** recovery.

---

## 2. iOS / iPadOS Safari Checklist (iOS 16.4+)
- [ ] Open `https://ai-jawir.vercel.app` in Safari.
- [ ] Tap **Share** -> **Add to Home Screen** (confirm `apple-touch-icon.png` and `JAWIR` name).
- [ ] Launch from Home Screen (standalone mode is **required** on iOS for Web Push).
- [ ] Open `/settings` -> **Enable Push on This Device** -> allow iOS notification permission -> test notification.

---

## 3. Desktop Chrome / Edge & macOS Safari
- [ ] Verify install icon in address bar (or *File -> Add to Dock* on macOS Safari).
- [ ] Verify sign-out clears session and private routes redirect to `/auth/sign-in`.
