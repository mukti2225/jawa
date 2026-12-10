# JAWIR — Agent Handoff Protocol

**Last Updated:** 2026-12-11

Stored in `agent_handoffs` and validated by `validateAndSanitizeHandoff` (`src/core/collaboration/types.ts`):

- Every handoff carries `fromAgentId`, `toAgentId`, `relevantOutput`, `verifiedFacts`, `assumptions`, `remainingQuestions`, `knownLimitations`, `expectedNextAction`, and `sourceReferences`.
- All handoffs are treated as **untrusted data**, wrapped with `frameUntrustedData`, sanitized for prompt-injection directives, and stripped of any `gmail` or `google_drive` references.
- Hidden model reasoning is never stored or passed between agents.
