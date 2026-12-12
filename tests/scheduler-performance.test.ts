import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import test from "node:test";
import { selectDueJobs } from "../src/core/jobs/schedule.ts";
import type { BackgroundJobRow } from "../src/db/schema.ts";

function makeRow(jobId: string, nextRunAt: Date): BackgroundJobRow {
  const now = new Date("2026-12-13T00:00:00Z");
  return {
    id: `row-${jobId}`,
    ownerId: "owner-1",
    jobId,
    name: jobId,
    description: "",
    intervalMinutes: 30,
    enabled: true,
    timeoutMs: 8000,
    maxRetries: 2,
    status: "idle",
    lastRunAt: null,
    lastSuccessAt: null,
    nextRunAt,
    consecutiveFailures: 0,
    lastErrorCode: null,
    lastSummary: null,
    createdAt: now,
    updatedAt: now,
  };
}

test("Time-sensitive reminder and notification jobs have higher priority than external syncs in registry.ts", () => {
  const src = fs.readFileSync(
    path.join(process.cwd(), "src/core/jobs/registry.ts"),
    "utf8"
  );
  const getPriority = (jobId: string) => {
    const idx = src.indexOf(`jobId: "${jobId}"`);
    assert.ok(idx !== -1, `Missing ${jobId}`);
    const slice = src.slice(idx, idx + 400);
    const match = slice.match(/priority:\s*(\d+)/);
    assert.ok(match, `Missing priority for ${jobId}`);
    return Number.parseInt(match[1], 10);
  };

  assert.ok(getPriority("run_observer") < getPriority("sync_google_calendar"));
  assert.ok(getPriority("evaluate_rules") < getPriority("sync_google_calendar"));
  assert.ok(
    getPriority("process_notification_queue") < getPriority("sync_google_calendar")
  );
});

test("selectDueJobs returns empty array when all jobs are scheduled in the future", () => {
  const now = new Date("2026-12-13T00:00:00Z");
  const future = new Date("2026-12-13T00:15:00Z");
  const due = selectDueJobs(
    [
      makeRow("evaluate_rules", future),
      makeRow("process_notification_queue", future),
    ],
    now,
    22
  );
  assert.equal(due.length, 0);
});
