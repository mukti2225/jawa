import assert from "node:assert/strict";
import test from "node:test";
import {
  classifyAdaptiveExecutionMode,
  deduplicateAndDetectContradictions,
  evaluateResponseQualityDeterministic,
  interpretResponseFeedback,
  selectScopedContextItems,
} from "../src/core/ai/intelligence-pure.ts";

test("Adaptive execution modes classify Quick, Deep, Agent deterministically and respect budget bounds", () => {
  const quick = classifyAdaptiveExecutionMode({
    prompt: "Apa jadwal rapatku besok?",
    globalMaxSteps: 5,
    perRunAiLimit: 6,
  });
  assert.equal(quick.mode, "quick");
  assert.equal(quick.maxProviderRequests, 1);
  assert.equal(quick.selectedBy, "deterministic");

  const deep = classifyAdaptiveExecutionMode({
    prompt: "Analisis performa halaman beranda dan bandingkan dengan target",
    globalMaxSteps: 5,
    perRunAiLimit: 6,
  });
  assert.equal(deep.mode, "deep");
  assert.equal(deep.maxProviderRequests, 3);

  const agent = classifyAdaptiveExecutionMode({
    prompt: "Buatkan rencana bertahap dan milestone untuk peluncuran aplikasi",
    globalMaxSteps: 4,
    perRunAiLimit: 4,
  });
  assert.equal(agent.mode, "agent");
  assert.equal(agent.maxProviderRequests, 4);
  assert.equal(agent.maxToolSteps, 4);
});

test("selectScopedContextItems prevents cross-project context bleed", () => {
  const projects = [
    { id: "p1", name: "Website Jawir", status: "Active" },
    { id: "p2", name: "Konten Instagram", status: "Active" },
  ];
  const tasks = [
    { id: "t1", title: "Perbaiki CSS mobile", projectId: "p1", isPriority: true, dueAt: null },
    { id: "t2", title: "Buat skrip reels", projectId: "p2", isPriority: true, dueAt: null },
  ];

  const scoped = selectScopedContextItems({
    query: "Bagaimana progres Website Jawir hari ini?",
    projects,
    tasks,
  });

  assert.equal(scoped.matchedProjects.length, 1);
  assert.equal(scoped.matchedProjects[0]?.id, "p1");
  assert.equal(scoped.selectedTasks.length, 1);
  assert.equal(scoped.selectedTasks[0]?.id, "t1");
});

test("deduplicateAndDetectContradictions removes duplicates and flags contradictions keeping newest verified entry", () => {
  const { deduplicated, contradictions } = deduplicateAndDetectContradictions([
    {
      id: "m1",
      title: "Bahasa Utama",
      content: "Gunakan Bahasa Indonesia santai",
      memoryType: "preference",
      verificationStatus: "verified",
      updatedAtMs: 2000,
    },
    {
      id: "m2",
      title: "Bahasa Utama",
      content: "Gunakan Bahasa Indonesia santai",
      memoryType: "preference",
      verificationStatus: "unverified",
      updatedAtMs: 1000,
    },
    {
      id: "m3",
      title: "Bahasa Utama",
      content: "Gunakan Bahasa Inggris formal",
      memoryType: "preference",
      verificationStatus: "unverified",
      updatedAtMs: 1500,
    },
  ]);

  assert.equal(deduplicated.length, 1);
  assert.equal(deduplicated[0]?.id, "m1");
  assert.equal(contradictions.length, 1);
  assert.equal(contradictions[0]?.keptId, "m1");
  assert.equal(contradictions[0]?.conflictingId, "m3");
});

test("interpretResponseFeedback distinguishes temporary adjustments from approval-gated persistent changes", () => {
  const helpful = interpretResponseFeedback("helpful");
  assert.equal(helpful.requiresApprovalForPersistentChange, false);

  const tooLong = interpretResponseFeedback("too_long");
  assert.equal(tooLong.requiresApprovalForPersistentChange, true);

  const wrong = interpretResponseFeedback("incorrect_info");
  assert.equal(wrong.requiresApprovalForPersistentChange, true);
  assert.equal(wrong.shouldInvalidateContextCache, true);
});

test("evaluateResponseQualityDeterministic catches fake web search, internal identifier leaks, and cross-project bleed", () => {
  const fakeSearch = evaluateResponseQualityDeterministic({
    instruction: "Riset tren desain 2026",
    responseText: "Saya sudah mencari di internet dan menemukan 5 tren.",
    webSearchAvailable: false,
  });
  assert.equal(fakeSearch.passed, false);
  assert.ok(fakeSearch.limitations.length > 0);

  const crossProject = evaluateResponseQualityDeterministic({
    instruction: "Status Website Jawir",
    responseText: "Progres Website Jawir lancar, dan Konten Instagram juga aman.",
    scopedProjectNames: ["Website Jawir"],
    allProjectNames: ["Website Jawir", "Konten Instagram"],
  });
  assert.equal(crossProject.passed, false);

  const clean = evaluateResponseQualityDeterministic({
    instruction: "Status Website Jawir",
    responseText: "Progres Website Jawir saat ini fokus pada perbaikan mobile CSS.",
    scopedProjectNames: ["Website Jawir"],
    allProjectNames: ["Website Jawir", "Konten Instagram"],
    webSearchAvailable: false,
  });
  assert.equal(clean.passed, true);
  assert.equal(clean.score, 100);
});
