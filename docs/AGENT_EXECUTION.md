# JAWIR — Durable Agent Execution & Recovery

## 1. Execution States
- `queued`, `planning`, `running`, `awaiting_approval`, `paused`, `completed`, `partially_completed`, `failed`, `cancelled`, `budget_exhausted`.

## 2. Serverless Durability (Vercel Compatible)
- No in-memory state or hanging background promises are relied upon across requests.
- `agent_runs`, `agent_plans`, `agent_steps`, `agent_approvals`, and `agent_execution_events` are persisted in Neon PostgreSQL before and after each step.
- Concurrent runs per owner are prevented via `acquireJobLock("agent_run:<ownerId>")`.
- Mutations pause at `awaiting_approval` and resume deterministically through `resolveAgentApproval()` when the owner clicks **Approve** or **Reject**.

## 3. Initial Budgets (Server-Enforced)
- `dailyRunLimit`: **3** runs/day
- `perRunAiLimit`: **4** AI calls/run
- `maxSteps`: **5** steps/run
- `maxRetries`: **1** retry/step
- `maxReplans`: **1** replan/run
