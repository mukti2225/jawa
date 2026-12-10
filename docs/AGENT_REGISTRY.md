# JAWIR — Agent Registry & Tool Catalog

## 1. Registered Agent (Phase 08A)
- **`jawir_general` (`JAWIR General Agent`, v1.0.0):** Single general-purpose orchestrator. Default `enabled: false` until explicitly activated by the owner in Settings. Interfaces in `src/core/agent/types.ts` support future specialized agents without implementing them yet.

## 2. Registered Tools (`AGENT_TOOL_CATALOG`)
- **Read-Only (`sideEffect: "none"`):** `read_projects`, `read_tasks`, `read_calendar`, `read_github`, `read_memories` (`isSensitive = false` only), `read_insights`, `analyze_project_progress`.
- **Internal Mutation Proposals (`riskClassification: "internal_mutation"`, `requiresApproval: true`):** `propose_create_task`, `propose_update_task_priority`.
- **Prohibited:** Arbitrary SQL, shell/terminal execution, browser control, and external writes (email sending, GitHub commits, Drive edits). Gmail and Google Drive remain excluded from Gemini processing.
