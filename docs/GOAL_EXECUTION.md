# JAWIR — Durable Goal Execution

**Last Updated:** 2026-12-11

Implemented in `src/core/goals/executor.ts` (`executeNextGoalWorkItem`).

## Execution Guarantees

- **Single Primary Agent:** One agent executes each goal work item; no agent-to-agent delegation.
- **Locking & Idempotency:** Acquires `goal_exec:<goalId>` lock via `acquireJobLock` and tracks per-work-item `idempotencyKey`.
- **Approval Gate:** Any work item with `requiresApproval = true` pauses in `awaiting_approval` and emits an owner notification before mutation.
- **Global AI Budget:** Enforces max `3` total agent runs/day, max `1` scheduled goal run/day, max `3` AI calls for scheduled runs, and max `4` AI calls for manual runs, reserving interactive quota.
