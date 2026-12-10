# JAWIR — Shared Collaboration Workspace

**Last Updated:** 2026-12-11

Stored in `collaboration_artifacts` (`accessScope: "workflow_members"`, 14-day retention `expiresAt`, cleaned up by `cleanup_expired_collaboration_states`).

- Not an unrestricted shared memory.
- Each agent receives only outputs and handoffs permitted by its role and `contextPermissions`.
- Final aggregated results linked to a `goalId` are persisted in `goal_deliverables`.
