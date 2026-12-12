import assert from "node:assert/strict";
import test from "node:test";
import {
  detectMemoryConsolidationCandidates,
  extractLongTermMemoryCandidate,
} from "../src/core/ai/memory-intelligence.ts";

test("extractLongTermMemoryCandidate extracts durable preferences and project rules while blocking secrets", () => {
  const projects = [
    { id: "p-seva", name: "SEVA" },
    { id: "p-jawir", name: "JAWIR" },
  ];

  const pref = extractLongTermMemoryCandidate(
    "Saya lebih suka desain minimalis tanpa gradient.",
    projects
  );
  assert.ok(pref);
  assert.equal(pref.category, "preferences");
  assert.equal(pref.projectId, null);

  const projRule = extractLongTermMemoryCandidate(
    "Konten SEVA harus menggunakan bahasa natural.",
    projects
  );
  assert.ok(projRule);
  assert.equal(projRule.category, "project_knowledge");
  assert.equal(projRule.projectId, "p-seva");

  const blockedSecret = extractLongTermMemoryCandidate(
    "Saya suka simpan api_key=AIzaSyTestKey12345678901234567890",
    projects
  );
  assert.equal(blockedSecret, null);
});

test("detectMemoryConsolidationCandidates flags same-scope duplicates and expired entries without cross-project bleed", () => {
  const now = new Date("2026-12-13T00:00:00Z");
  const candidates = detectMemoryConsolidationCandidates(
    [
      {
        id: "m1",
        title: "Desain Minimalis Tanpa Gradient",
        content: "Saya lebih suka desain minimalis tanpa gradient",
        projectId: null,
        verificationStatus: "confirmed",
        validUntil: null,
      },
      {
        id: "m2",
        title: "Preferensi Desain Minimalis",
        content: "Saya lebih suka desain minimalis tanpa gradient",
        projectId: null,
        verificationStatus: "confirmed",
        validUntil: null,
      },
      {
        id: "m3",
        title: "Catatan SEVA Expired",
        content: "Promo bulan lalu",
        projectId: "p-seva",
        verificationStatus: "confirmed",
        validUntil: new Date("2026-12-01T00:00:00Z"),
      },
    ],
    now
  );

  assert.ok(candidates.some((c) => c.kind === "duplicate" && c.primaryId === "m1"));
  assert.ok(candidates.some((c) => c.kind === "expired" && c.primaryId === "m3"));
});
