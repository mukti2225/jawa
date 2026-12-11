import assert from "node:assert/strict";
import test from "node:test";
import {
  ATTACHMENT_LIFECYCLE_LABELS,
  ATTACHMENT_LIFECYCLE_STATES,
  MODALITY_CAPABILITY_IDS,
  MULTIMODAL_CAPABILITY_REGISTRY,
} from "../src/core/multimodal/types.ts";
import {
  buildMultimodalUserParts,
  routeMultimodalIntent,
  validateMixedAttachmentBatch,
} from "../src/core/multimodal/pure.ts";

test("Attachment lifecycle states and Capability Registry are complete and localized", () => {
  assert.equal(ATTACHMENT_LIFECYCLE_STATES.length, 8);
  for (const s of ATTACHMENT_LIFECYCLE_STATES) {
    assert.ok(ATTACHMENT_LIFECYCLE_LABELS[s]);
  }
  assert.equal(MODALITY_CAPABILITY_IDS.length, 8);
  for (const c of MODALITY_CAPABILITY_IDS) {
    assert.ok(MULTIMODAL_CAPABILITY_REGISTRY[c]);
  }
});

test("Mixed attachment validator enforces combined payload, pixel, and text limits", () => {
  assert.equal(
    validateMixedAttachmentBatch({
      images: [{ sizeBytes: 1_000_000, width: 1200, height: 1200 }],
      documents: [{ sizeBytes: 500_000, textLength: 5000 }],
    }).valid,
    true
  );

  // Combined > 3.8 MB even if each file is under its own limit
  assert.equal(
    validateMixedAttachmentBatch({
      images: [
        { sizeBytes: 1_800_000, width: 1000, height: 1000 },
        { sizeBytes: 1_800_000, width: 1000, height: 1000 },
      ],
      documents: [{ sizeBytes: 500_000, textLength: 5000 }],
    }).valid,
    false
  );

  // Combined pixels > 25 MP
  assert.equal(
    validateMixedAttachmentBatch({
      images: [
        { sizeBytes: 500_000, width: 4000, height: 4000 },
        { sizeBytes: 500_000, width: 4000, height: 4000 },
      ],
      documents: [],
    }).valid,
    false
  );
});

test("Multimodal Intent Router routes mixed creative, troubleshooting, spreadsheet, document, and manual modes", () => {
  const creative = routeMultimodalIntent({
    prompt: "Bandingkan desain feed ini dengan brand guideline",
    hasVoiceTranscript: false,
    imageCount: 1,
    documentCount: 1,
    hasSpreadsheet: false,
  });
  assert.equal(creative.agentId, "creative_agent");
  assert.ok(creative.requiredCapabilities.includes("multimodal_synthesis"));

  const coding = routeMultimodalIntent({
    prompt: "Kenapa error terminal ini terjadi saat deploy?",
    hasVoiceTranscript: true,
    imageCount: 1,
    documentCount: 0,
    hasSpreadsheet: false,
  });
  assert.equal(coding.agentId, "coding_agent");
  assert.ok(coding.requiredCapabilities.includes("voice_transcript_processing"));

  const analyst = routeMultimodalIntent({
    prompt: "Hitung total pengeluaran dari CSV ini",
    hasVoiceTranscript: false,
    imageCount: 0,
    documentCount: 1,
    hasSpreadsheet: true,
  });
  assert.equal(analyst.agentId, "analyst_agent");
  assert.ok(analyst.requiredCapabilities.includes("spreadsheet_analysis"));

  const manual = routeMultimodalIntent({
    prompt: "Cek ini",
    hasVoiceTranscript: false,
    imageCount: 0,
    documentCount: 1,
    hasSpreadsheet: false,
    manualAgentId: "planning_agent",
  });
  assert.equal(manual.agentId, "planning_agent");
});

test("Unified message parts builder constructs typed references without storing raw binaries", () => {
  const parts = buildMultimodalUserParts({
    prompt: "Analisis desain dan guideline ini",
    hasVoiceTranscript: true,
    images: [{ fileName: "desain.png", contentHash: "abcdef1234567890" }],
    documents: [{ id: "doc-123", fileName: "guideline.md" }],
    nowIso: "2026-12-11T03:00:00.000Z",
  });

  assert.equal(parts.length, 3);
  assert.equal(parts[0].type, "voice_transcript");
  assert.equal(parts[1].type, "image_ref");
  assert.equal(parts[1].retentionPolicy, "metadata_only");
  assert.equal(parts[2].type, "document_ref");
  assert.equal(parts[2].retentionPolicy, "extracted_only");
});
