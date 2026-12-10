import assert from "node:assert/strict";
import test from "node:test";
import { classifyAgentObjective } from "../src/core/agent/intent.ts";
import {
  buildDeterministicPlan,
  validateAgentPlan,
} from "../src/core/agent/planner.ts";
import { defaultWebSearchAdapter } from "../src/core/agent/research-adapter.ts";
import { selectAgentForObjective } from "../src/core/agent/router.ts";
import {
  AGENT_IDS,
  AGENT_REGISTRY_SPECS,
  AGENT_TOOL_CATALOG,
  SPECIALIZED_AGENT_IDS,
} from "../src/core/agent/types.ts";

function buildCandidates(enabledIds: string[], paused = false) {
  return AGENT_IDS.map((id) => ({
    agentId: id,
    name: AGENT_REGISTRY_SPECS[id].name,
    enabled: enabledIds.includes(id),
    emergencyPaused: paused,
    allowedCapabilities: AGENT_REGISTRY_SPECS[id].allowedCapabilities,
    allowedTools: AGENT_REGISTRY_SPECS[id].allowedTools,
  }));
}

test("Agent Registry defines all 6 specialized agents + general fallback with least privilege", () => {
  assert.equal(SPECIALIZED_AGENT_IDS.length, 6);
  for (const id of AGENT_IDS) {
    const spec = AGENT_REGISTRY_SPECS[id];
    assert.equal(spec.defaultEnabled, false, `${id} must default to disabled`);
    assert.ok(spec.name.length > 0);
    assert.ok(spec.allowedTools.length > 0);
    assert.ok(!spec.contextPermissions.includes("gmail"));
    assert.ok(!spec.contextPermissions.includes("google_drive"));
    for (const toolId of spec.allowedTools) {
      assert.ok(AGENT_TOOL_CATALOG[toolId], `Unknown tool ${toolId} in ${id}`);
    }
  }
});

test("Automatic Agent Router routes all 6 initial Indonesian use cases accurately", () => {
  const allEnabled = buildCandidates([...AGENT_IDS]);

  const cases: [string, string][] = [
    [
      "Susun prioritas pekerjaan saya untuk besok berdasarkan agenda dan tugas yang tersedia",
      "planning_agent",
    ],
    [
      "Buatkan lima ide konten Instagram berdasarkan konteks brand yang tersimpan",
      "creative_agent",
    ],
    [
      "Tinjau perkembangan proyek dan aktivitas repository yang tersedia",
      "coding_agent",
    ],
    [
      "Bandingkan beberapa referensi yang tersedia dan tampilkan sumbernya",
      "research_agent",
    ],
    [
      "Evaluasi penyelesaian tugas dalam satu minggu berdasarkan data aktual",
      "analyst_agent",
    ],
    [
      "Temukan kembali catatan dan keputusan yang berkaitan dengan proyek tertentu",
      "memory_agent",
    ],
  ];

  for (const [objective, expectedAgentId] of cases) {
    const classification = classifyAgentObjective(objective);
    const routing = selectAgentForObjective({
      objective,
      classification,
      definitions: allEnabled,
    });
    assert.equal(routing.ok, true, `Failed routing for: ${objective}`);
    if (routing.ok) {
      assert.equal(routing.agentId, expectedAgentId);
      assert.equal(routing.selectionMode, "auto");
      assert.match(routing.selectionReason, /Dipilih otomatis/);

      const spec = AGENT_REGISTRY_SPECS[routing.agentId];
      const plan = buildDeterministicPlan({
        objective,
        classification,
        agentId: routing.agentId,
        allowedTools: spec.allowedTools,
      });
      const validated = validateAgentPlan({
        plan,
        allowedTools: spec.allowedTools,
        maxSteps: spec.executionLimits.maxSteps,
      });
      assert.equal(
        validated.ok,
        true,
        `Plan invalid for ${routing.agentId}: ${validated.ok ? "" : validated.error}`
      );
    }
  }
});

test("Router rejects disabled agents, paused orchestrator, simple queries, and unsupported external writes", () => {
  const noneEnabled = buildCandidates([]);
  const planningObj = "Susun prioritas pekerjaan saya untuk besok";
  const planningClass = classifyAgentObjective(planningObj);

  const disabledRes = selectAgentForObjective({
    objective: planningObj,
    classification: planningClass,
    definitions: noneEnabled,
  });
  assert.equal(disabledRes.ok, false);

  const pausedRes = selectAgentForObjective({
    objective: planningObj,
    classification: planningClass,
    definitions: buildCandidates([...AGENT_IDS], true),
  });
  assert.equal(pausedRes.ok, false);

  const simpleRes = selectAgentForObjective({
    objective: "halo",
    classification: classifyAgentObjective("halo"),
    definitions: buildCandidates([...AGENT_IDS]),
  });
  assert.equal(simpleRes.ok, false);

  const unsupportedRes = selectAgentForObjective({
    objective: "kirim email ke klien sekarang",
    classification: classifyAgentObjective("kirim email ke klien sekarang"),
    definitions: buildCandidates([...AGENT_IDS]),
  });
  assert.equal(unsupportedRes.ok, false);
});

test("Manual selection enforces per-agent permissions and blocks cross-agent tool escalation", () => {
  const allEnabled = buildCandidates([...AGENT_IDS]);
  const taskMutationObj = "Buat tugas baru untuk tinjau cadangan";
  const classification = classifyAgentObjective(taskMutationObj);

  // creative_agent is read-only and must be blocked from task mutation proposals
  const blocked = selectAgentForObjective({
    objective: taskMutationObj,
    classification,
    definitions: allEnabled,
    manualAgentId: "creative_agent",
  });
  assert.equal(blocked.ok, false);

  // planning_agent is allowed to propose task mutations (with confirmation)
  const allowed = selectAgentForObjective({
    objective: taskMutationObj,
    classification,
    definitions: allEnabled,
    manualAgentId: "planning_agent",
  });
  assert.equal(allowed.ok, true);

  // Plan validation must reject tools outside coding_agent's allowlist
  const codingPlan = buildDeterministicPlan({
    objective: "Susun prioritas besok",
    classification: classifyAgentObjective("Susun prioritas besok"),
    agentId: "planning_agent",
  });
  const crossCheck = validateAgentPlan({
    plan: codingPlan,
    allowedTools: AGENT_REGISTRY_SPECS.coding_agent.allowedTools,
    maxSteps: 5,
  });
  assert.equal(crossCheck.ok, false);
});

test("Research WebSearchAdapter is disabled by default (free-first, no internet access)", async () => {
  assert.equal(defaultWebSearchAdapter.enabled, false);
  const results = await defaultWebSearchAdapter.search("JAWIR");
  assert.deepEqual(results, []);
});
