# JAWIR — Agent Safety Foundation (Phase 08 Preparation)

> **Location:** [src/core/ai/agent-safety.ts](file:///Users/apple/Project%20Web/jarvis/src/core/ai/agent-safety.ts)

## 1. Capability & Risk Classification (Default-Deny)
- `read_only`: Permitted without confirmation (`listProjects`, `listTasks`, `searchMemories`, GitHub/local metadata readers).
- `internal_mutation`: Permitted **only** as proposals requiring explicit owner approval (`proposeCreateTask`, `proposeCompleteTask`, `proposeCreateMemory`).
- `prohibited_external_write` & **Unknown Tools**: Denied by default (`evaluateToolCapability()`).

## 2. Approval Binding & Replay Prevention
- `verifyApprovalBinding()` enforces:
  1. `status === "pending"` (prevents replay/duplicate execution)
  2. `expiresAt > now` (prevents stale approvals)
  3. Constant-time SHA-256 `paramsHash` match (binds approval to exact parameters)

## 3. Execution Budgets & Emergency Controls
- `DEFAULT_AGENT_EXECUTION_BUDGET`: `maxToolSteps = 3`, `maxOutputTokens = 512`, `timeoutMs = 15000`.
- Owner emergency controls in Settings (**Pause All Jobs**, **Pause AI Workflows**, **Cancel Pending Proposals**) are enforced server-side.
