# JAWIR — Agent Orchestrator Architecture (Phase 08A)

> **Location:** `src/core/agent/` (`types.ts`, `registry.ts`, `intent.ts`, `planner.ts`, `evaluator.ts`, `orchestrator.ts`)  
> **UI:** `/assistant` (**Chat | Agent Mode**), `/settings` (**Agent Orchestrator**)  
> **Database:** `agent_definitions`, `agent_runs`, `agent_plans`, `agent_steps`, `agent_approvals`, `agent_execution_events` (`drizzle/0009_curvy_jimmy_woo.sql`)

---

## 1. Orchestration Lifecycle

1. **Authorization & Limits:** `startAgentRun()` verifies `agent_definitions.enabled && !emergencyPaused` and `dailyRunLimit` (`3`/day).
2. **Intent Classification (`intent.ts`):** Deterministically separates `simple_question`, `unsupported_request`, `needs_clarification`, `multi_step_objective`, and `requires_approval`.
3. **Planning (`planner.ts`):** Builds and Zod-validates a bounded plan (`maxSteps = 5`, DAG dependency check, tool allowlist check). Plans are proposals only, never authorization.
4. **Bounded Execution (`orchestrator.ts`):** Acquires DB lock (`job_locks`), checks cancellation before each step, executes read-only tools with `maxRetries = 1`, and pauses durably at `awaiting_approval` for any mutation.
5. **Evaluation (`evaluator.ts`):** Verifies step completion deterministically against step outputs; optionally synthesizes a concise summary via Gemini (`max 1` call, framed via `frameUntrustedData()`, respecting `perRunAiLimit` and `aiDailyLimit`).
