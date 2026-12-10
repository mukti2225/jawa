# JARVIS — Recommendation Engine

> **Categories (10):** `task_prioritization`, `deadline_risk`, `focus_window`, `project_continuation`, `project_review`, `goal_progress`, `memory_organization`, `schedule_preparation`, `integration_maintenance`, `ai_budget_management`

---

## 1. Transparent Ranking Formula

`computeRecommendationRankScore()` computes a deterministic score (`0–100`):
- **Priority / Urgency (`10–40`):** `critical = 40`, `high = 30`, `medium = 20`, `low = 10`
- **Evidence & Connections (`0–20`):** `min(20, factsCount * 5 + connectionsCount * 5)`
- **Data Freshness (`5` or `15`):** `+15` when all sources are fresh, `+5` when stale
- **Actionability (`0` or `15`):** `+15` when an explicit `suggestedAction` is attached
- **Feedback Adjustment (`-20` to `+10`):** `clamp(usefulCount * 4 - (notUsefulCount + dismissedCount) * 5, -20, 10)`

Home displays at most `maxHomeRecommendations` (default `5`) ranked `active` items.

---

## 2. Feedback & Preference Guardrails

- Owners can **Accept**, **Dismiss**, **Snooze (24h)**, or mark **Useful / Not useful**, and disable individual categories in Settings.
- **Critical Operational Safeguard:** `critical` warnings in `integration_maintenance` and `ai_budget_management` are never suppressed by category disables or prior dismissals.
- Feedback adjusts deterministic ranking weights in Neon; it does not train or fine-tune any external AI model.

---

## 3. Gemini-Assisted Synthesis & Privacy

- Deterministic recommendations are always generated first (`0` AI calls).
- When `proactiveAiEnabled` is true and both `proactiveAiDailyBudget` (default `1`/day) and global `aiDailyLimit` permit, at most **1** Gemini call synthesizes 1 concise recommendation from a minimal, Zod-validated fact summary.
- **Strict Exclusions:** `memories.isSensitive = true`, **Gmail**, and **Google Drive** data are never sent to Gemini.
- If Gemini is unavailable or quota-exhausted, the engine completes cleanly with deterministic recommendations only.
