# JAWIR — Goal Execution Policies

**Last Updated:** 2026-12-11

Stored in `goal_execution_policies` and enforced by `evaluateScheduledPolicyEligibility` (`src/core/goals/types.ts`).

| Mode | Behavior | Scheduled Runs |
| --- | --- | --- |
| `manual` | Owner explicitly triggers next work item | Disabled |
| `semi_automatic` | Authorized read-only work items run; mutations require approval | Disabled |
| `scheduled_proactive` | Runs via `dispatch_goal_tasks` only when `planApproved = true`, `scheduledEnabled = true`, not expired (`expiresAt`), not revoked (`revokedAt`), within `maxRunCount`, and outside `frequencyMinutes` cooldown | Enabled (default `false`) |
