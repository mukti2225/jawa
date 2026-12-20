import assert from "node:assert/strict";
import test from "node:test";
import { validateApprovalIntervals, type ApprovalInterval } from "../src/core/planner/approval-validation.ts";

const block = (taskId: string, start = "09:00", end = "10:00"): ApprovalInterval => ({
  taskId, title: taskId, targetDateKey: "2026-12-19",
  startAtUtc: `2026-12-19T${start}:00+07:00`, endAtUtc: `2026-12-19T${end}:00+07:00`,
});

test("approval rejects overlapping edited tasks and duplicate selections", () => {
  assert.match(validateApprovalIntervals([block("A"), block("B", "09:30", "10:30")], [])!, /berbenturan/);
  assert.match(validateApprovalIntervals([block("A"), block("A", "10:00", "11:00")], [])!, /lebih dari sekali/);
});

test("approval checks saved tasks and calendar events, permits touching boundaries and self edits", () => {
  assert.match(validateApprovalIntervals([block("A")], [block("saved")])!, /saved/);
  assert.match(validateApprovalIntervals([block("A")], [{ ...block("event"), taskId: undefined }])!, /event/);
  assert.equal(validateApprovalIntervals([block("A"), block("B", "10:00", "11:00")], [block("A")]), null);
});

test("approval rejects invalid, wrong-day and overnight intervals before persistence", () => {
  for (const edited of [block("A", "10:00", "09:00"),
    { ...block("A"), startAtUtc: "invalid" },
    { ...block("A"), targetDateKey: "2026-12-20" },
    { ...block("A"), endAtUtc: "2026-12-20T01:00:00+07:00" }]) {
    assert.match(validateApprovalIntervals([edited], [])!, /Periksa tanggal dan jam/);
  }
});

test("approval detects occupied intervals across midnight and allows ending at midnight", () => {
  const late = { ...block("late", "23:00"), endAtUtc: "2026-12-20T00:00:00+07:00" };
  assert.equal(validateApprovalIntervals([late], []), null);
  assert.match(validateApprovalIntervals([block("A")], [{ title: "lintas hari",
    startAtUtc: "2026-12-18T23:00:00+07:00", endAtUtc: "2026-12-19T09:30:00+07:00" }])!, /lintas hari/);
});
