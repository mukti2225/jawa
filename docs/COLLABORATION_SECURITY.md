# JAWIR — Collaboration Security

**Last Updated:** 2026-12-11

- **Plan Validation:** `validateCollaborationPlan` rejects circular dependencies, >3 agents, >2 parallel tasks, unauthorized tools, and prohibited data sources (`gmail`, `google_drive`).
- **Agent Enablement:** Every participating member must be `enabled = true` and `emergencyPaused = false` before execution starts.
- **Approval Gate:** Collaboration plans require explicit owner approval (`planApproved = true`) before execution; plan approval never authorizes future data mutations.
- **Atomic Shared Budget:** `tryReserveAiCall` enforces the shared parent AI budget across sequential and parallel tasks.
