# JAWIR — Agent Collaboration Modes

**Last Updated:** 2026-12-11

Implemented in `src/core/collaboration/team-formation.ts`:

- **Creative Collaboration:** `memory_agent` -> `creative_agent` -> `planning_agent`
- **Project Collaboration:** `coding_agent` -> `analyst_agent` -> `planning_agent`
- **Research Collaboration:** `research_agent` -> `analyst_agent` (internal sources only; web search disabled)
- **Parallel Collaboration:** Up to 2 independent read-only tasks (`parallelGroup: "group_a"`) sharing an atomic AI budget.
