import assert from "node:assert/strict";
import test from "node:test";
import {
  RECOMMENDATION_CATEGORIES,
  computeRecommendationRankScore,
} from "../src/core/proactive/types.ts";
import { computeParamsHash } from "../src/core/proactive/hash.ts";
import {
  buildDeterministicRecommendationsPure,
  calculateGoalProgressPure,
  detectActivityPatternsPure,
  discoverContextConnectionsPure,
} from "../src/core/proactive/pure.ts";

test("All 10 recommendation categories are defined", () => {
  assert.equal(RECOMMENDATION_CATEGORIES.length, 10);
});

test("Pattern engine flags insufficientData when tasks < minSampleSize", () => {
  const now = new Date("2026-12-10T12:00:00.000Z");
  const patterns = detectActivityPatternsPure({
    now,
    minSampleSize: 5,
    inactivityThresholdDays: 7,
    projects: [],
    tasks: [
      {
        id: "t1",
        title: "One task",
        completed: false,
        isPriority: false,
        dueAt: null,
        projectId: null,
        updatedAt: now,
      },
    ],
    calendarEvents: [],
    githubEvents: [],
    activeInsights: [],
    integrations: [],
    recentJobFailures: 0,
  });

  const taskPattern = patterns.find(
    (p) => p.patternType === "task_completion_pattern"
  );
  assert.ok(taskPattern);
  assert.equal(taskPattern.insufficientData, true);
  assert.equal(taskPattern.sampleSize, 1);
});

test("Context connection engine discovers explicit links, keyword overlap, temporal proximity, and shared tags", () => {
  const now = new Date("2026-12-10T12:00:00.000Z");
  const connections = discoverContextConnectionsPure({
    projects: [{ id: "p1", name: "JARVIS Intelligence", summary: "Proactive assistant" }],
    tasks: [
      {
        id: "t1",
        title: "Prepare review notes",
        projectId: "p1",
        dueAt: new Date("2026-12-10T14:00:00.000Z"),
        completed: false,
      },
    ],
    memories: [
      { id: "m1", title: "Architecture note", tags: ["jarvis", "design"], projectId: "p1", isSensitive: false },
      { id: "m2", title: "UI tokens", tags: ["design"], projectId: null, isSensitive: false },
    ],
    goals: [{ id: "g1", title: "Ship Phase 06" }],
    goalLinks: [{ goalId: "g1", targetType: "project", targetId: "p1" }],
    calendarEvents: [{ id: "c1", title: "Sync meeting", occurredAt: new Date("2026-12-10T15:00:00.000Z") }],
    githubEvents: [
      { id: "gh1", title: "Add intelligence engine", repoFullName: "owner/jarvis", occurredAt: now },
    ],
    insights: [],
  });

  assert.ok(connections.some((c) => c.matchType === "explicit_link" && c.sourceType === "goal"));
  assert.ok(connections.some((c) => c.matchType === "keyword_overlap" && c.targetType === "github"));
  assert.ok(connections.some((c) => c.matchType === "temporal_proximity" && c.sourceType === "task"));
  assert.ok(connections.some((c) => c.matchType === "shared_tag" && c.sourceType === "memory"));
});

test("Goal engine calculates deterministic progress and target-date risk", () => {
  const now = new Date("2026-12-10T12:00:00.000Z");
  const res = calculateGoalProgressPure({
    goal: {
      id: "g1",
      title: "Launch MVP",
      targetDate: new Date("2026-12-14T12:00:00.000Z"),
      status: "active",
    },
    linkedProjectIds: ["p1"],
    linkedTaskIds: ["t3"],
    allTasks: [
      { id: "t1", projectId: "p1", completed: true },
      { id: "t2", projectId: "p1", completed: false },
      { id: "t3", projectId: null, completed: true },
    ],
    now,
  });

  assert.equal(res.linkedTaskCount, 3);
  assert.equal(res.completedTaskCount, 2);
  assert.equal(res.progressPercent, 67);
  assert.equal(res.atRisk, true);
});

test("Recommendation ranking scores urgency, evidence, actionability, and feedback transparently", () => {
  const highUseful = computeRecommendationRankScore({
    priority: "high",
    factsCount: 3,
    connectionsCount: 1,
    hasStaleData: false,
    hasAction: true,
    usefulCount: 2,
    notUsefulOrDismissedCount: 0,
  });
  const lowDismissed = computeRecommendationRankScore({
    priority: "high",
    factsCount: 1,
    connectionsCount: 0,
    hasStaleData: true,
    hasAction: false,
    usefulCount: 0,
    notUsefulOrDismissedCount: 3,
  });

  assert.ok(highUseful > lowDismissed);
});

test("computeParamsHash binds confirmation to exact action parameters", () => {
  const h1 = computeParamsHash({ taskId: "123", title: "A" });
  const h2 = computeParamsHash({ title: "A", taskId: "123" });
  const h3 = computeParamsHash({ taskId: "456", title: "A" });
  assert.equal(h1, h2);
  assert.notEqual(h1, h3);
});

test("Deterministic recommendations include operational warnings, deadlines, and AI budget alerts", () => {
  const now = new Date("2026-12-10T12:00:00.000Z");
  const recs = buildDeterministicRecommendationsPure({
    now,
    patterns: [],
    connections: [],
    goals: [],
    openTasks: [
      {
        id: "t1",
        title: "Urgent review",
        isPriority: false,
        dueAt: new Date("2026-12-10T18:00:00.000Z"),
        projectId: null,
      },
    ],
    inactiveProjects: [{ id: "p1", name: "Old Project", daysInactive: 10 }],
    untaggedMemories: [{ id: "m1", title: "Loose note" }],
    calendarEventsNext24h: [],
    failingIntegrations: [{ provider: "github", lastError: "Token expired" }],
    aiQuota: { used: 10, limit: 10 },
    dataFreshness: [],
  });

  const cats = new Set(recs.map((r) => r.category));
  assert.ok(cats.has("integration_maintenance"));
  assert.ok(cats.has("ai_budget_management"));
  assert.ok(cats.has("deadline_risk"));
  assert.ok(cats.has("project_review"));
  assert.ok(cats.has("memory_organization"));
});
