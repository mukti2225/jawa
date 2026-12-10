import assert from "node:assert/strict";
import test from "node:test";
import {
  isSchedulerEnabled,
  verifyCronSecret,
} from "../src/core/jobs/cron-auth.ts";

test("verifyCronSecret rejects missing, empty, malformed, and invalid secrets", () => {
  const secret = "test-cron-secret-32-chars-minimum-ok";

  assert.equal(verifyCronSecret(null, secret), false);
  assert.equal(verifyCronSecret("", secret), false);
  assert.equal(verifyCronSecret("Bearer ", secret), false);
  assert.equal(verifyCronSecret("Basic dGVzdDp0ZXN0", secret), false);
  assert.equal(verifyCronSecret("Bearer wrong-secret", secret), false);
  assert.equal(verifyCronSecret(`Bearer ${secret}`, ""), false);
  assert.equal(verifyCronSecret(`Bearer ${secret}`, undefined), false);
});

test("verifyCronSecret accepts exact Bearer CRON_SECRET", () => {
  const secret = "test-cron-secret-32-chars-minimum-ok";
  assert.equal(verifyCronSecret(`Bearer ${secret}`, secret), true);
});

test("isSchedulerEnabled defaults to true and respects false", () => {
  assert.equal(isSchedulerEnabled(undefined), true);
  assert.equal(isSchedulerEnabled("true"), true);
  assert.equal(isSchedulerEnabled("false"), false);
  assert.equal(isSchedulerEnabled("FALSE"), false);
});
