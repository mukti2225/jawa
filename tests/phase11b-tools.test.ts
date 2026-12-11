import assert from "node:assert/strict";
import test from "node:test";
import {
  UNIVERSAL_TOOL_REGISTRY,
  getToolsForAgent,
  listAllUniversalTools,
} from "../src/core/tools/registry.ts";
import { selectToolsForPrompt } from "../src/core/tools/selector.ts";
import { executeNormalizedTool } from "../src/core/tools/executor.ts";
import {
  executeCalculator,
  executeDataProcessing,
  executeDateTimeUtility,
  executeTextProcessing,
} from "../src/core/tools/utilities.ts";
import { analyzeCalendarSchedule } from "../src/core/tools/calendar.ts";
import { AGENT_REGISTRY_SPECS } from "../src/core/agent/types.ts";

test("Universal Tool Registry defines complete metadata and never exposes Gmail/Drive tools", () => {
  const all = listAllUniversalTools();
  assert.ok(all.length >= 25);

  for (const tool of all) {
    assert.ok(tool.toolId.length > 0);
    assert.ok(tool.displayName.length > 0);
    assert.ok(tool.version.length > 0);
    assert.ok(tool.inputSchema);
    assert.ok(tool.outputSchema);
    assert.ok(tool.supportedAgents.length > 0);
    assert.ok(!tool.toolId.includes("gmail") && !tool.toolId.includes("drive"));
  }

  assert.equal(
    UNIVERSAL_TOOL_REGISTRY.propose_create_task.approvalRequirement,
    "owner_confirmation"
  );
  assert.equal(
    UNIVERSAL_TOOL_REGISTRY.calculate_math.budgetRequirement,
    "none_deterministic"
  );
});

test("Intelligent Tool Selection applies minimum necessary tool principle and skips greetings", () => {
  const greeting = selectToolsForPrompt({ prompt: "Halo JAWIR, pagi!" });
  assert.equal(greeting.needsTools, false);
  assert.equal(greeting.selectedChatTools.length, 0);
  assert.equal(greeting.selectedAgentTools.length, 0);

  const seva = selectToolsForPrompt({
    prompt: "Evaluasi progres proyek SEVA dan tugas yang terlambat",
  });
  assert.equal(seva.needsTools, true);
  assert.ok(seva.selectedChatTools.includes("listProjects"));
  assert.ok(seva.selectedChatTools.includes("listTasks"));
  assert.ok(!seva.selectedChatTools.includes("listGitHubRepositories"));

  const calc = selectToolsForPrompt({
    prompt: "Hitung persentase pertumbuhan 120 ke 150",
  });
  assert.ok(calc.selectedChatTools.includes("calculateMath"));
  assert.ok(calc.selectedAgentTools.includes("calculate_math"));
});

test("Least privilege enforces agent tool boundaries and blocks unauthorized execution", async () => {
  const creativeAllowed = AGENT_REGISTRY_SPECS.creative_agent.allowedTools;
  assert.ok(!creativeAllowed.includes("read_github"));
  assert.ok(!creativeAllowed.includes("propose_create_task"));

  const researchAllowed = AGENT_REGISTRY_SPECS.research_agent.allowedTools;
  assert.ok(researchAllowed.includes("read_public_web"));
  assert.ok(researchAllowed.includes("fetch_rss_feed"));
  assert.ok(!researchAllowed.includes("propose_create_task"));

  const denied = await executeNormalizedTool({
    toolId: "read_github",
    agentId: "creative_agent",
    allowedTools: creativeAllowed,
    params: {},
    runner: async () => ({ summary: "should not run", data: {} }),
  });
  assert.equal(denied.status, "permission_denied");
  assert.equal(denied.data, null);

  const invalid = await executeNormalizedTool({
    toolId: "calculate_math",
    agentId: "analyst_agent",
    allowedTools: AGENT_REGISTRY_SPECS.analyst_agent.allowedTools,
    params: { operation: "invalid_op", values: [] },
    runner: async () => ({ summary: "should not run", data: {} }),
  });
  assert.equal(invalid.status, "invalid_input");

  const valid = await executeNormalizedTool({
    toolId: "calculate_math",
    agentId: "analyst_agent",
    allowedTools: AGENT_REGISTRY_SPECS.analyst_agent.allowedTools,
    params: { operation: "growth_comparison", values: [100, 125] },
    runner: async (p) => {
      const calc = executeCalculator(p as never);
      if (!calc.ok) throw new Error(calc.error);
      return { summary: calc.formatted, data: calc };
    },
  });
  assert.equal(valid.status, "success");
  assert.equal(valid.budgetUsage.aiCalls, 0);
  assert.equal((valid.data as { formatted: string }).formatted, "25%");
});

test("Deterministic utilities compute math, datetime, data, and text safely without eval", () => {
  const divZero = executeCalculator({ operation: "divide", values: [10, 0] });
  assert.equal(divZero.ok, false);

  const avg = executeCalculator({ operation: "average", values: [10, 20, 30] });
  assert.equal(avg.ok, true);
  if (avg.ok) assert.equal(avg.result, 20);

  const dt = executeDateTimeUtility({
    operation: "timezone_convert",
    startIso: "2026-12-12T03:00:00.000Z",
    targetTimeZone: "Asia/Jakarta",
  });
  assert.equal(dt.ok, true);

  const dp = executeDataProcessing({
    operation: "deduplicate",
    items: [{ id: "a" }, { id: "a" }, { id: "b" }],
    field: "id",
  });
  assert.equal(dp.ok, true);
  if (dp.ok) assert.equal(dp.data.uniqueCount, 2);

  const txt = executeTextProcessing({
    operation: "word_count",
    text: "JAWIR membantu merapikan prioritas kerja harian.",
  });
  assert.equal(txt.ok, true);
  if (txt.ok) assert.equal(txt.data.words, 6);
});

test("Calendar Intelligence detects schedule conflicts and Asia/Jakarta free windows", () => {
  const analysis = analyzeCalendarSchedule({
    targetDateJakarta: "2026-12-12",
    events: [
      {
        title: "Standup Tim",
        startAt: new Date("2026-12-12T09:00:00+07:00"),
        endAt: new Date("2026-12-12T10:00:00+07:00"),
      },
      {
        title: "Sync SEVA",
        startAt: new Date("2026-12-12T09:30:00+07:00"),
        endAt: new Date("2026-12-12T10:30:00+07:00"),
      },
    ],
  });

  assert.equal(analysis.totalEvents, 2);
  assert.equal(analysis.conflicts.length, 1);
  assert.equal(analysis.conflicts[0].overlapMinutes, 30);
  assert.ok(analysis.freeWindows.length >= 2);
  assert.ok(getToolsForAgent("planning_agent").length >= 10);
});
