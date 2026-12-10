import assert from "node:assert/strict";
import test from "node:test";
import {
  computeBackoffNextRetry,
  computeNextRunAt,
  JOB_SPECS,
  selectDueJobs,
} from "../src/core/jobs/schedule.ts";
import type { BackgroundJobRow } from "../src/db/schema.ts";

function makeJobRow(
  overrides: Partial<BackgroundJobRow> & { jobId: string }
): BackgroundJobRow {
  const now = new Date("2026-12-10T12:00:00Z");
  return {
    id: `id-${overrides.jobId}`,
    ownerId: "owner-1",
    name: overrides.jobId,
    description: "",
    intervalMinutes: 30,
    enabled: true,
    timeoutMs: 10000,
    maxRetries: 3,
    status: "idle",
    lastRunAt: null,
    lastSuccessAt: null,
    nextRunAt: now,
    consecutiveFailures: 0,
    lastErrorCode: null,
    lastSummary: null,
    createdAt: now,
    updatedAt: now,
    ...overrides,
  };
}

test("JOB_SPECS defines all 22 required jobs with default intervals", () => {
  assert.equal(JOB_SPECS.length, 22);
  const byId = new Map(JOB_SPECS.map((j) => [j.jobId, j]));
  assert.equal(byId.get("sync_google_calendar")?.defaultIntervalMinutes, 30);
  assert.equal(byId.get("sync_gmail")?.defaultIntervalMinutes, 60);
  assert.equal(byId.get("sync_github")?.defaultIntervalMinutes, 120);
  assert.equal(byId.get("sync_google_drive")?.defaultIntervalMinutes, 240);
  assert.equal(byId.get("run_observer")?.defaultIntervalMinutes, 30);
  assert.equal(byId.get("evaluate_rules")?.defaultIntervalMinutes, 30);
  assert.equal(byId.get("resolve_expired_insights")?.defaultIntervalMinutes, 60);
  assert.equal(byId.get("system_health_check")?.defaultIntervalMinutes, 360);
  assert.equal(byId.get("cleanup_job_logs")?.defaultIntervalMinutes, 1440);
});

test("selectDueJobs filters disabled/future jobs and orders by dependency priority", () => {
  const now = new Date("2026-12-10T12:00:00Z");
  const past = new Date(now.getTime() - 60_000);
  const future = new Date(now.getTime() + 60_000);

  const due = selectDueJobs([
    makeJobRow({ jobId: "evaluate_rules", nextRunAt: past }),
    makeJobRow({ jobId: "sync_google_calendar", nextRunAt: past }),
    makeJobRow({ jobId: "run_observer", nextRunAt: past }),
    makeJobRow({ jobId: "sync_gmail", enabled: false, nextRunAt: past }),
    makeJobRow({ jobId: "sync_github", nextRunAt: future }),
  ], now);

  assert.deepEqual(
    due.map((j) => j.jobId),
    ["sync_google_calendar", "run_observer", "evaluate_rules"]
  );
});

test("computeBackoffNextRetry applies bounded exponential backoff", () => {
  const now = new Date("2026-12-10T12:00:00Z");
  const r1 = computeBackoffNextRetry(now, 1, 60);
  const r2 = computeBackoffNextRetry(now, 2, 60);
  const r3 = computeBackoffNextRetry(now, 5, 60);

  assert.equal((r1.getTime() - now.getTime()) / 60_000, 5);
  assert.equal((r2.getTime() - now.getTime()) / 60_000, 10);
  assert.equal((r3.getTime() - now.getTime()) / 60_000, 60);
});

test("computeNextRunAt computes exact UTC next run timestamp", () => {
  const now = new Date("2026-12-10T12:00:00Z");
  const next = computeNextRunAt(now, 30);
  assert.equal(next.toISOString(), "2026-12-10T12:30:00.000Z");
});
