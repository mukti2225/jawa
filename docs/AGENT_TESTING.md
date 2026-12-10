# JAWIR — Agent Testing Matrix

- **Automated Unit Tests (`tests/phase08a-agent.test.ts`):**
  - Default-disabled `JAWIR_GENERAL_AGENT` & bounded limits
  - Objective intent classification (`personal_planning`, `project_intelligence`, `intelligence_review`, `action_proposal`, `unsupported_request`, `simple_question`, `needs_clarification`)
  - Plan validation (`validateAgentPlan` rejecting unknown tools, unapproved mutations, excess steps, and cyclic dependencies)
  - Deterministic result evaluator (`evaluateAgentRunSteps` full vs partial completion)
- **Browser E2E QA (`http://localhost:3010`):**
  - Default-disabled Agent Mode gate in `/assistant`
  - Enabling in `/settings` -> **Agent Orchestrator**
  - Multi-step Personal Planning run + Action Proposal approval/rejection flow
  - Mobile (`390x844`) & desktop (`1440x900`) layout overflow verification
