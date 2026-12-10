# JAWIR — Agent Checkpoints & Recovery

**Last Updated:** 2026-12-11

Stored in `goal_execution_checkpoints`.

- After every tool step in `executeNextGoalWorkItem`, `lastCompletedStepIndex`, `nextStepIndex`, and `collectedResults` are persisted transactionally.
- If a serverless invocation ends early or is paused/resumed, execution resumes from `nextStepIndex` without repeating already completed steps.
- `leaseOwner` and `leaseExpiresAt` prevent concurrent duplicate execution.
