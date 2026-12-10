# JAWIR — Multi-Agent Architecture (Phase 08D)

**Last Updated:** 2026-12-11

JAWIR Core (`src/core/collaboration/orchestrator.ts`) acts as the sole coordinator for multi-agent workflows (`collaboration_workflows`, `collaboration_members`, `collaboration_tasks`).

## Key Rules

- Maximum `3` specialized agents per workflow.
- Maximum `2` independent parallel tasks (`parallelGroup`) per batch.
- Maximum `1` new multi-agent workflow per day, `6` AI calls (`3` if scheduled), `10` total steps, `1` refinement/replan/retry.
- No recursive delegation, no agent self-replication, and no new external write permissions.
