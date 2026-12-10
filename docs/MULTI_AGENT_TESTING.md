# JAWIR — Multi-Agent Testing

**Last Updated:** 2026-12-11

Automated tests in `tests/phase08d-multi-agent.test.ts` verify:
- Team formation for Creative, Project, Research, and Parallel collaboration.
- Single-agent preference (`shouldUseMultiAgent`).
- Rejection of circular dependencies, >3 agents, >2 parallel tasks, tool escalation, and Gmail/Drive data sources.
- Prompt-injection sanitization and source filtering in handoffs.
- Result aggregation, conflict detection, partial completion status, and source preservation.
