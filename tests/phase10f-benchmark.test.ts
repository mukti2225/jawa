import assert from "node:assert/strict";
import test from "node:test";
import {
  classifyAdaptiveExecutionMode,
  deduplicateAndDetectContradictions,
  evaluateResponseQualityDeterministic,
  selectScopedContextItems,
} from "../src/core/ai/intelligence-pure.ts";

/**
 * Reproducible Phase 10F Intelligence Benchmark using synthetic fixtures
 * across 4 realistic scenarios: Creative, Web Development, Planning, Document Analysis.
 */
test("Phase 10F Intelligence Benchmark improves context precision, dedup, adaptive budget, and evaluation vs baseline", () => {
  const fixtureProjects = [
    { id: "p-web", name: "Website Jawir", status: "Active" },
    { id: "p-ig", name: "Kampanye Ramadan", status: "Active" },
    { id: "p-doc", name: "Audit Kontrak Vendor", status: "Monitoring" },
  ];
  const fixtureTasks = [
    { id: "t1", title: "Fix mobile composer scroll", projectId: "p-web", isPriority: true, dueAt: null },
    { id: "t2", title: "Draft 5 carousel hooks", projectId: "p-ig", isPriority: true, dueAt: null },
    { id: "t3", title: "Review SLA clause", projectId: "p-doc", isPriority: false, dueAt: null },
  ];

  const scenarios = [
    {
      name: "Web Development (Scoped)",
      prompt: "Apa prioritas Website Jawir sekarang?",
      expectedMode: "quick" as const,
      expectedProjectId: "p-web",
      simulatedResponse: "Prioritas Website Jawir saat ini adalah Fix mobile composer scroll.",
    },
    {
      name: "Creative Ideation (Deep)",
      prompt: "Analisis ide hook untuk Kampanye Ramadan agar lebih ringkas",
      expectedMode: "deep" as const,
      expectedProjectId: "p-ig",
      simulatedResponse: "Fokus Kampanye Ramadan dapat diarahkan ke 3 hook singkat yang langsung menyentuh masalah audiens.",
    },
    {
      name: "Planning (Agent)",
      prompt: "Buatkan rencana bertahap dan milestone untuk Website Jawir minggu ini",
      expectedMode: "agent" as const,
      expectedProjectId: "p-web",
      simulatedResponse: "Milestone Website Jawir: 1) Finalisasi layout mobile, 2) Uji build produksi.",
    },
    {
      name: "Document Analysis (Deep)",
      prompt: "Evaluasi ringkasan Audit Kontrak Vendor",
      expectedMode: "deep" as const,
      expectedProjectId: "p-doc",
      simulatedResponse: "Audit Kontrak Vendor berstatus dipantau dengan fokus pada Review SLA clause.",
    },
  ];

  // Baseline: sends all 3 projects & 3 tasks on every query, max 5 steps regardless of complexity
  const baselineTotalContextItems = scenarios.length * (fixtureProjects.length + fixtureTasks.length);

  let phase10fTotalContextItems = 0;
  let modeMatchCount = 0;
  let isolationPassCount = 0;
  let evaluationPassCount = 0;

  for (const sc of scenarios) {
    const mode = classifyAdaptiveExecutionMode({ prompt: sc.prompt });
    if (mode.mode === sc.expectedMode) modeMatchCount += 1;

    const scoped = selectScopedContextItems({
      query: sc.prompt,
      projects: fixtureProjects,
      tasks: fixtureTasks,
    });
    phase10fTotalContextItems +=
      scoped.selectedProjects.length + scoped.selectedTasks.length;

    if (
      scoped.selectedProjects.length === 1 &&
      scoped.selectedProjects[0]?.id === sc.expectedProjectId
    ) {
      isolationPassCount += 1;
    }

    const evalRes = evaluateResponseQualityDeterministic({
      instruction: sc.prompt,
      responseText: sc.simulatedResponse,
      scopedProjectNames: scoped.matchedProjects.map((p) => p.name),
      allProjectNames: fixtureProjects.map((p) => p.name),
      webSearchAvailable: false,
    });
    if (evalRes.passed) evaluationPassCount += 1;
  }

  // Deduplication & contradiction benchmark
  const { deduplicated, contradictions } = deduplicateAndDetectContradictions([
    { id: "1", title: "Gaya Bahasa", content: "Ringkas", memoryType: "preference", verificationStatus: "verified", updatedAtMs: 200 },
    { id: "2", title: "Gaya Bahasa", content: "Ringkas", memoryType: "preference", verificationStatus: "unverified", updatedAtMs: 100 },
    { id: "3", title: "Gaya Bahasa", content: "Panjang", memoryType: "preference", verificationStatus: "unverified", updatedAtMs: 150 },
  ]);

  assert.equal(modeMatchCount, scenarios.length);
  assert.equal(isolationPassCount, scenarios.length);
  assert.equal(evaluationPassCount, scenarios.length);
  assert.ok(phase10fTotalContextItems < baselineTotalContextItems);
  assert.equal(deduplicated.length, 1);
  assert.equal(contradictions.length, 1);
});
