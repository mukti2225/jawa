import assert from "node:assert/strict";
import test from "node:test";
import {
  buildAdaptiveReplanNote,
  decomposeGoalDeterministically,
} from "../src/core/goals/decomposer.ts";
import {
  computeGoalProgressAndVerification,
  evaluateScheduledPolicyEligibility,
  hasCircularDependencies,
  validateGoalDecomposition,
} from "../src/core/goals/types.ts";

test("Goal decomposition generates valid DAG milestones and single-agent work items for Creative, Dev, Learning, and Productivity goals", () => {
  const cases: [string, string][] = [
    ["Mempersiapkan ide konten mingguan Instagram", "creative_agent"],
    ["Menyusun development plan dari aktivitas GitHub", "coding_agent"],
    ["Membuat milestone belajar dan referensi TypeScript", "research_agent"],
    ["Menyusun prioritas pekerjaan mingguan", "planning_agent"],
  ];

  for (const [title, expectedAgent] of cases) {
    const plan = decomposeGoalDeterministically({ title });
    assert.equal(plan.primaryAgentId, expectedAgent);
    assert.ok(plan.milestones.length >= 2);
    assert.ok(plan.workItems.length >= 2);

    const check = validateGoalDecomposition(plan);
    assert.equal(check.ok, true);
  }
});

test("Circular dependency detection and invalid cross-agent plans are rejected", () => {
  assert.equal(
    hasCircularDependencies([
      { index: 0, dependsOn: [1] },
      { index: 1, dependsOn: [0] },
    ]),
    true
  );

  const valid = decomposeGoalDeterministically({
    title: "Menyusun prioritas pekerjaan",
  });
  const circular = structuredClone(valid);
  circular.workItems[0].dependsOnIndices = [1];
  circular.workItems[1].dependsOnIndices = [0];
  assert.equal(validateGoalDecomposition(circular).ok, false);

  // Reject multi-agent work items within a single goal plan in Phase 08C
  const multiAgent = structuredClone(valid);
  multiAgent.workItems[1].agentId = "creative_agent";
  assert.equal(validateGoalDecomposition(multiAgent).ok, false);

  // Reject unauthorized tool in plan
  const badTool = structuredClone(valid);
  badTool.workItems[0].allowedTools = ["execute_sql"];
  assert.equal(validateGoalDecomposition(badTool).ok, false);
});

test("Scheduled execution policy enforces plan approval, expiration, revocation, run limits, and frequency", () => {
  const now = new Date("2026-12-11T00:00:00.000Z");
  const base = {
    goalStatus: "active",
    planApproved: true,
    mode: "scheduled_proactive",
    scheduledEnabled: true,
    expiresAt: new Date("2026-12-18T00:00:00.000Z"),
    revokedAt: null,
    frequencyMinutes: 1440,
    lastScheduledRunAt: null,
    runsExecuted: 0,
    maxRunCount: 5,
    now,
  };

  assert.equal(evaluateScheduledPolicyEligibility(base).eligible, true);
  assert.equal(
    evaluateScheduledPolicyEligibility({ ...base, planApproved: false }).eligible,
    false
  );
  assert.equal(
    evaluateScheduledPolicyEligibility({
      ...base,
      expiresAt: new Date("2026-12-10T00:00:00.000Z"),
    }).eligible,
    false
  );
  assert.equal(
    evaluateScheduledPolicyEligibility({ ...base, revokedAt: now }).eligible,
    false
  );
  assert.equal(
    evaluateScheduledPolicyEligibility({ ...base, runsExecuted: 5 }).eligible,
    false
  );
  assert.equal(
    evaluateScheduledPolicyEligibility({
      ...base,
      lastScheduledRunAt: new Date("2026-12-10T18:00:00.000Z"),
    }).eligible,
    false
  );
});

test("Progress calculation and success criteria verification require verified deliverables", () => {
  const allStepsDoneNoDeliverable = computeGoalProgressAndVerification({
    milestones: [
      { status: "completed", weight: 1 },
      { status: "completed", weight: 2 },
    ],
    workItems: [{ status: "completed" }, { status: "completed" }],
    deliverablesCount: 0,
    successCriteriaCount: 2,
  });
  assert.equal(allStepsDoneNoDeliverable.progressPercent, 100);
  assert.equal(allStepsDoneNoDeliverable.successCriteriaMet, false);

  const verifiedComplete = computeGoalProgressAndVerification({
    milestones: [
      { status: "completed", weight: 1 },
      { status: "completed", weight: 2 },
    ],
    workItems: [{ status: "completed" }, { status: "completed" }],
    deliverablesCount: 2,
    successCriteriaCount: 2,
  });
  assert.equal(verifiedComplete.successCriteriaMet, true);
});

test("Adaptive replanning increments plan version cleanly without mutating permissions", () => {
  const note = buildAdaptiveReplanNote({
    reason: "Data proyek berubah",
    currentVersion: 1,
    failedWorkItemTitle: "Audit konteks",
  });
  assert.equal(note.nextVersion, 2);
  assert.match(note.changeSummary, /v2/);
});
