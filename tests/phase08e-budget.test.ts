import assert from "node:assert/strict";
import test from "node:test";
import {
  DEFAULT_AI_BUDGET_LIMITS,
  DEFAULT_GEMINI_MODEL,
  PROVIDER_QUOTA_ASSUMPTION,
  computeRetryDelayMs,
  evaluateBudgetDecision,
  getGeminiProviderResetWindow,
  isTransientProviderError,
  validateModelCapabilities,
} from "../src/core/ai/budget-pure.ts";

test("Gemini 3.5 Flash-Lite is configured as default and passes capability validation", () => {
  assert.equal(DEFAULT_GEMINI_MODEL, "gemini-3.5-flash-lite");
  assert.equal(DEFAULT_AI_BUDGET_LIMITS.dailyRequestLimit, 400);
  assert.equal(DEFAULT_AI_BUDGET_LIMITS.requestsPerMinute, 12);
  assert.equal(DEFAULT_AI_BUDGET_LIMITS.tokensPerMinute, 200_000);
  assert.equal(DEFAULT_AI_BUDGET_LIMITS.maxConcurrentRequests, 2);
  assert.equal(DEFAULT_AI_BUDGET_LIMITS.maxToolSteps, 5);
  assert.equal(PROVIDER_QUOTA_ASSUMPTION.rpd, 500);

  const check = validateModelCapabilities("gemini-3.5-flash-lite");
  assert.equal(check.valid, true);
  assert.equal(check.spec?.supportsToolCalling, true);
  assert.equal(check.spec?.supportsStructuredOutput, true);
});

test("Gemini daily quota reset window follows America/Los_Angeles rather than WIB midnight", () => {
  // 2026-12-11T00:30:00+07:00 === 2026-12-10T17:30:00Z === 2026-12-10T09:30:00-08:00 (PT)
  const wibMidnight = new Date("2026-12-11T00:30:00+07:00");
  const { pacificDateKey, windowStartUtc } =
    getGeminiProviderResetWindow(wibMidnight);
  assert.equal(pacificDateKey, "2026-12-10");
  assert.ok(windowStartUtc.getTime() < wibMidnight.getTime());
});

test("Budget Manager enforces emergency pause, daily limit, manual reserve, RPM, TPM, and concurrency", () => {
  const base = {
    usedToday: 10,
    dailyLimit: 400,
    requestsLastMinute: 2,
    requestsPerMinuteLimit: 12,
    tokensLastMinute: 1000,
    tokensPerMinuteLimit: 200_000,
    activeConcurrent: 0,
    maxConcurrentRequests: 2,
    callerMode: "manual" as const,
    manualChatReserve: 20,
  };

  assert.equal(evaluateBudgetDecision(base).allowed, true);
  assert.equal(
    evaluateBudgetDecision({ ...base, dailyLimit: 0 }).code,
    "emergency_paused"
  );
  assert.equal(
    evaluateBudgetDecision({ ...base, usedToday: 400 }).code,
    "daily_limit_reached"
  );
  assert.equal(
    evaluateBudgetDecision({
      ...base,
      callerMode: "scheduled",
      usedToday: 385,
    }).code,
    "manual_reserve_protected"
  );
  assert.equal(
    evaluateBudgetDecision({ ...base, requestsLastMinute: 12 }).code,
    "rpm_exceeded"
  );
  assert.equal(
    evaluateBudgetDecision({ ...base, tokensLastMinute: 200_000 }).code,
    "tpm_exceeded"
  );
  assert.equal(
    evaluateBudgetDecision({ ...base, activeConcurrent: 2 }).code,
    "concurrency_limit"
  );
});

test("Transient 429/503 detection and bounded exponential backoff with jitter", () => {
  assert.deepEqual(isTransientProviderError(new Error("HTTP 429 rate limit")), {
    transient: true,
    status: 429,
  });
  assert.deepEqual(
    isTransientProviderError(new Error("503 Service Unavailable")),
    { transient: true, status: 503 }
  );
  assert.deepEqual(isTransientProviderError(new Error("Invalid API key")), {
    transient: false,
    status: null,
  });

  const d0 = computeRetryDelayMs(0, 600, 5000, 0.5);
  const d1 = computeRetryDelayMs(1, 600, 5000, 0.5);
  assert.ok(d0 >= 600 && d0 <= 750);
  assert.ok(d1 >= 1200 && d1 <= 1500);
});
