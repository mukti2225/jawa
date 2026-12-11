import assert from "node:assert/strict";
import test from "node:test";
import {
  CALENDAR_WRITE_SCOPE,
  UNIVERSAL_ACTION_REGISTRY,
  computeActionParamsHash,
  listRegisteredActions,
} from "../src/core/actions/registry.ts";
import { classifyActionIntent } from "../src/core/actions/intent.ts";
import { parseIndonesianSchedule } from "../src/core/actions/scheduling.ts";
import {
  GOOGLE_CALENDAR_WRITE_SCOPE,
  buildGoogleAuthUrl,
} from "../src/core/integrations/google-oauth-pure.ts";

test("Universal Action Registry defines complete metadata, risk levels, and scopes", () => {
  const actions = listRegisteredActions();
  assert.ok(actions.length >= 11);

  for (const act of actions) {
    assert.ok(act.actionId.length > 0);
    assert.ok(act.inputSchema);
    assert.ok(act.outputSchema);
    assert.ok(act.version.length > 0);
    if (act.riskClassification !== "read_only") {
      assert.equal(act.approvalRequired, true);
    }
  }

  assert.deepEqual(
    UNIVERSAL_ACTION_REGISTRY["calendar.create_event"].requiredOAuthScopes,
    [CALENDAR_WRITE_SCOPE]
  );
  assert.equal(
    UNIVERSAL_ACTION_REGISTRY["calendar.delete_event"].riskClassification,
    "high_risk_mutation"
  );
});

test("Action Intent Understanding distinguishes read, analyze, create, update, and delete", () => {
  const readIntent = classifyActionIntent("Apa agenda saya besok?");
  assert.equal(readIntent.kind, "read");
  assert.equal(readIntent.isMutationRequest, false);

  const analyzeIntent = classifyActionIntent("Menurutmu kapan waktu yang cocok untuk meeting?");
  assert.equal(analyzeIntent.kind, "analyze");
  assert.equal(analyzeIntent.isMutationRequest, false);

  const createIntent = classifyActionIntent("Buatkan agenda meeting SEVA besok jam 10 pagi");
  assert.equal(createIntent.kind, "schedule");
  assert.equal(createIntent.isMutationRequest, true);
  assert.equal(createIntent.targetDomain, "google_calendar");

  const updateIntent = classifyActionIntent("Pindahkan meeting ke jam 2 siang");
  assert.equal(updateIntent.kind, "update");
  assert.equal(updateIntent.isMutationRequest, true);

  const deleteIntent = classifyActionIntent("Hapus agenda meeting lama");
  assert.equal(deleteIntent.kind, "delete");
  assert.equal(deleteIntent.isMutationRequest, true);

  const multiIntent = classifyActionIntent("Buatkan tiga tugas produksi konten SEVA dan jadwalkan deadline-nya");
  assert.equal(multiIntent.kind, "execute_workflow");
  assert.equal(multiIntent.isMutationRequest, true);
});

test("Natural Language Scheduling parses Indonesian relative dates in Asia/Jakarta", () => {
  // Reference: 2026-12-11T10:00:00+07:00 (Friday)
  const ref = new Date("2026-12-11T03:00:00.000Z");

  const tomorrow = parseIndonesianSchedule("besok jam 10 pagi selama 1 jam", ref);
  assert.equal(tomorrow.ok, true);
  if (tomorrow.ok) {
    assert.equal(tomorrow.dateKeyJakarta, "2026-12-12");
    assert.equal(tomorrow.durationMinutes, 60);
    assert.ok(tomorrow.labelJakarta.includes("10.00"));
  }

  const afternoon = parseIndonesianSchedule("besok jam 2 siang selama 2 jam", ref);
  assert.equal(afternoon.ok, true);
  if (afternoon.ok) {
    assert.equal(afternoon.durationMinutes, 120);
    assert.ok(afternoon.labelJakarta.includes("14.00"));
  }

  const twoHoursLater = parseIndonesianSchedule("dua jam lagi", ref);
  assert.equal(twoHoursLater.ok, true);
  if (twoHoursLater.ok) {
    assert.equal(twoHoursLater.startAtUtc, "2026-12-11T05:00:00.000Z");
  }
});

test("Parameter hash invalidates modified proposals and incremental OAuth requests calendar.events.owned", () => {
  const hashA = computeActionParamsHash({
    title: "Meeting SEVA",
    startAtUtc: "2026-12-12T03:00:00.000Z",
  });
  const hashB = computeActionParamsHash({
    title: "Meeting SEVA",
    startAtUtc: "2026-12-12T07:00:00.000Z",
  });
  assert.notEqual(hashA, hashB);

  const authUrl = buildGoogleAuthUrl(
    {
      service: "google_calendar",
      state: "test-nonce",
      forceConsent: true,
      extraScopes: [GOOGLE_CALENDAR_WRITE_SCOPE],
    },
    {
      GOOGLE_CLIENT_ID: "test-client-id",
      GOOGLE_CLIENT_SECRET: "test-secret",
      GOOGLE_REDIRECT_URI: "https://ai-jawir.vercel.app/api/integrations/google/callback",
    }
  );
  const parsed = new URL(authUrl);
  const scopes = parsed.searchParams.get("scope") ?? "";
  assert.ok(scopes.includes("https://www.googleapis.com/auth/calendar.readonly"));
  assert.ok(scopes.includes("https://www.googleapis.com/auth/calendar.events.owned"));
  assert.equal(parsed.searchParams.get("include_granted_scopes"), "true");
});
