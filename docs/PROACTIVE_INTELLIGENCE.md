# JARVIS — Proactive Intelligence Architecture

> **Location:** `src/core/proactive/` (`types.ts`, `pure.ts`, `pattern-engine.ts`, `context-connection-engine.ts`, `goal-engine.ts`, `recommendation-engine.ts`, `action-proposal-engine.ts`)  
> **UI:** Home (`/`), Archive & Goals (`/recommendations`), Settings (`Proactive Recommendations`)  
> **Database:** `goals`, `goal_relationships`, `detected_patterns`, `recommendations`, `recommendation_feedback`, `recommendation_preferences`, `action_proposals` (`drizzle/0007_brief_hawkeye.sql`)

---

## 1. Pattern Recognition Engine (`pattern-engine.ts`)

- Analyzes authorized Neon workspace and integration records: task completion rate, deadline proximity, overdue frequency, project inactivity, project momentum, calendar workload, focus windows, GitHub activity, unresolved insights, and recent job/integration failures.
- **Insufficient Data Guard:** Requires `minPatternSampleSize` (default `3`, minimum `2`) before claiming behavioral trends; marks sparse datasets with `insufficientData = true`.
- **Fact vs Indicator Separation:** Stores observed facts (`facts[]`), calculated indicators (`indicators[]`), and `sampleSize` separately in `detected_patterns`.

---

## 2. Context Connection Engine (`context-connection-engine.ts`)

- Discovers explainable relationships across projects, tasks, memories, goals, calendar events, GitHub events, and insights using:
  1. Explicit foreign keys (`goal_relationships`, `memories.projectId`)
  2. Keyword overlap (normalized >= 4-char tokens)
  3. Temporal proximity (tasks due within 24h of calendar events)
  4. Shared memory tags
- Every connection stores an explicit `reason` and `matchType` so the owner can inspect why it was suggested. Never fabricates links.

---

## 3. Goal Awareness (`goal-engine.ts`)

- Lightweight personal goals (`goals`) linked to projects or tasks via `goal_relationships`.
- Progress (`0–100%`) is calculated deterministically as `completedLinkedTasks / totalLinkedTasks`.
- Appends timestamped `reviewNotes` history when progress changes and flags `atRisk` when `targetDate <= 7 days` and `progressPercent < 100`.

---

## 4. Action Proposal Engine & Confirmation Gate (`action-proposal-engine.ts`)

- Recommendations may propose internal actions (`review_project`, `create_task`, `update_task_priority`, `organize_memory`, `review_calendar_window`, `open_external_resource`).
- **Explicit Confirmation:** Mutations are never executed automatically. Every proposal renders an explicit `previewSummary`, binds confirmation to `paramsHash` (SHA-256 of sorted parameters) and `idempotencyKey`, rejects duplicate executions (`status !== "pending"`), verifies resulting database state, and logs to `activity_logs`.
- **No External Write Actions:** Zero writes to Google Calendar, Gmail, Drive, or GitHub.
