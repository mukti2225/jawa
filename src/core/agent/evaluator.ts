export interface StepEvaluationInput {
  stepIndex: number;
  title: string;
  toolId: string;
  status: string;
  summary: string;
}

export interface AgentEvaluationResult {
  satisfied: boolean;
  completedSteps: number;
  totalSteps: number;
  unresolvedWork: string[];
  evidenceRefs: string[];
}

export {
  evaluateResponseQualityDeterministic,
  type SelfEvaluationInput,
  type SelfEvaluationReport,
} from "../ai/intelligence-pure.ts";

/**
 * Deterministic Result Evaluator.
 * Evaluates completion strictly from verified step statuses and tool outputs,
 * never relying on model self-evaluation alone.
 */
export function evaluateAgentRunSteps(
  steps: StepEvaluationInput[]
): AgentEvaluationResult {
  const totalSteps = steps.length;
  const completed = steps.filter((s) => s.status === "completed");
  const unresolved = steps
    .filter((s) => s.status !== "completed")
    .map((s) => `Step ${s.stepIndex + 1} (${s.title}): ${s.status}`);
  const evidenceRefs = completed.map(
    (s) => `${s.toolId}: ${s.summary.slice(0, 120)}`
  );

  return {
    satisfied: totalSteps > 0 && completed.length === totalSteps,
    completedSteps: completed.length,
    totalSteps,
    unresolvedWork: unresolved,
    evidenceRefs,
  };
}
