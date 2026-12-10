import assert from "node:assert/strict";
import test from "node:test";
import { JAWIR_GENERAL_AGENT } from "../src/core/agent/types.ts";
import { classifyAgentObjective } from "../src/core/agent/intent.ts";
import {
  buildDeterministicPlan,
  validateAgentPlan,
} from "../src/core/agent/planner.ts";
import { evaluateAgentRunSteps } from "../src/core/agent/evaluator.ts";

test("JAWIR_GENERAL_AGENT defaults to disabled with bounded execution limits", () => {
  assert.equal(JAWIR_GENERAL_AGENT.agentId, "jawir_general");
  assert.equal(JAWIR_GENERAL_AGENT.defaultEnabled, false);
  assert.equal(JAWIR_GENERAL_AGENT.executionLimits.dailyRunLimit, 3);
  assert.equal(JAWIR_GENERAL_AGENT.executionLimits.perRunAiLimit, 4);
  assert.equal(JAWIR_GENERAL_AGENT.executionLimits.maxSteps, 5);
  assert.equal(JAWIR_GENERAL_AGENT.executionLimits.maxRetries, 1);
  assert.equal(JAWIR_GENERAL_AGENT.executionLimits.maxReplans, 1);
});

test("classifyAgentObjective routes 4 scenarios and rejects unsupported/simple requests", () => {
  assert.equal(
    classifyAgentObjective("Prepare tomorrow's priorities").scenario,
    "personal_planning"
  );
  assert.equal(
    classifyAgentObjective("Review current project progress").scenario,
    "project_intelligence"
  );
  assert.equal(
    classifyAgentObjective("Explain what requires attention today").scenario,
    "intelligence_review"
  );
  assert.equal(
    classifyAgentObjective("Propose task to review backup").intentType,
    "requires_approval"
  );
  assert.equal(
    classifyAgentObjective("Send an email to client").intentType,
    "unsupported_request"
  );
  assert.equal(
    classifyAgentObjective("Run shell command ls").intentType,
    "unsupported_request"
  );
  assert.equal(
    classifyAgentObjective("hi").intentType,
    "simple_question"
  );
  assert.equal(
    classifyAgentObjective("ok").intentType,
    "needs_clarification"
  );
});

test("validateAgentPlan accepts valid plans and rejects unknown tools, unapproved mutations, and bad dependencies", () => {
  const valid = buildDeterministicPlan({
    objective: "Prepare tomorrow's priorities",
    classification: classifyAgentObjective("Prepare tomorrow's priorities"),
  });
  assert.equal(
    validateAgentPlan({
      plan: valid,
      allowedTools: JAWIR_GENERAL_AGENT.allowedTools,
      maxSteps: 5,
    }).ok,
    true
  );

  // Unknown tool rejected
  const badTool = structuredClone(valid);
  badTool.steps[0].toolId = "execute_sql";
  assert.equal(
    validateAgentPlan({
      plan: badTool,
      allowedTools: JAWIR_GENERAL_AGENT.allowedTools,
      maxSteps: 5,
    }).ok,
    false
  );

  // Mutation without requiresApproval rejected
  const unapprovedMutation = structuredClone(valid);
  unapprovedMutation.steps[0].toolId = "propose_create_task";
  unapprovedMutation.steps[0].requiresApproval = false;
  assert.equal(
    validateAgentPlan({
      plan: unapprovedMutation,
      allowedTools: JAWIR_GENERAL_AGENT.allowedTools,
      maxSteps: 5,
    }).ok,
    false
  );

  // Forward/cyclic dependency rejected
  const badDep = structuredClone(valid);
  badDep.steps[0].dependsOn = [1];
  assert.equal(
    validateAgentPlan({
      plan: badDep,
      allowedTools: JAWIR_GENERAL_AGENT.allowedTools,
      maxSteps: 5,
    }).ok,
    false
  );
});

test("evaluateAgentRunSteps distinguishes full completion from partial results", () => {
  const full = evaluateAgentRunSteps([
    { stepIndex: 0, title: "Read tasks", toolId: "read_tasks", status: "completed", summary: "2 tasks" },
    { stepIndex: 1, title: "Read cal", toolId: "read_calendar", status: "completed", summary: "1 event" },
  ]);
  assert.equal(full.satisfied, true);
  assert.equal(full.completedSteps, 2);

  const partial = evaluateAgentRunSteps([
    { stepIndex: 0, title: "Read tasks", toolId: "read_tasks", status: "completed", summary: "2 tasks" },
    { stepIndex: 1, title: "Propose task", toolId: "propose_create_task", status: "awaiting_approval", summary: "" },
  ]);
  assert.equal(partial.satisfied, false);
  assert.equal(partial.completedSteps, 1);
  assert.equal(partial.unresolvedWork.length, 1);
});
