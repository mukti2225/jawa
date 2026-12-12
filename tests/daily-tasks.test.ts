import assert from "node:assert/strict";
import test from "node:test";
import {
  computeDailyProgress,
  filterTasksForDate,
  getCarryoverUnfinishedTasks,
  getJakartaDateKey,
  parseSmartTaskInput,
  shiftJakartaDateKey,
} from "../src/core/tasks/daily-tasks-pure.ts";

test("parseSmartTaskInput parses Indonesian relative dates, deadlines, reminders, and priority", () => {
  // 2026-12-13 09:00 WIB = 2026-12-13T02:00:00Z
  const ref = new Date("2026-12-13T02:00:00Z");

  const todayTask = parseSmartTaskInput("Buat konten SEVA hari ini", ref);
  assert.equal(todayTask.needsConfirmation, false);
  assert.equal(todayTask.items[0]?.title, "Buat konten SEVA");
  assert.equal(todayTask.items[0]?.scheduledDate, "2026-12-13");

  const tomorrowReminder = parseSmartTaskInput(
    "Revisi kalender besok jam 10 pagi",
    ref
  );
  assert.equal(tomorrowReminder.needsConfirmation, false);
  assert.equal(tomorrowReminder.items[0]?.title, "Revisi kalender");
  assert.equal(tomorrowReminder.items[0]?.scheduledDate, "2026-12-14");
  assert.ok(tomorrowReminder.items[0]?.reminderAtIso);
  assert.equal(tomorrowReminder.items[0]?.dueAtIso, null);

  const deadlineTask = parseSmartTaskInput(
    "Perbaiki bug JAWIR sebelum jam 5 sore penting",
    ref
  );
  assert.equal(deadlineTask.needsConfirmation, false);
  assert.equal(deadlineTask.items[0]?.title, "Perbaiki bug JAWIR");
  assert.equal(deadlineTask.items[0]?.isPriority, true);
  assert.ok(deadlineTask.items[0]?.dueAtIso);
});

test("parseSmartTaskInput flags ambiguous time and multiple tasks for confirmation", () => {
  const ref = new Date("2026-12-13T02:00:00Z");

  const ambiguous = parseSmartTaskInput("Meeting tim jam 7", ref);
  assert.equal(ambiguous.needsConfirmation, true);
  assert.equal(ambiguous.reason, "ambiguous_time");
  assert.equal(ambiguous.items[0]?.ambiguousTimeHour, 7);

  const batch = parseSmartTaskInput("Kirim email; Update repo JAWIR", ref);
  assert.equal(batch.needsConfirmation, true);
  assert.equal(batch.reason, "multiple_tasks");
  assert.equal(batch.items.length, 2);
});

test("computeDailyProgress calculates actual ratio and excludes cancelled tasks", () => {
  const empty = computeDailyProgress([]);
  assert.deepEqual(empty, { total: 0, completed: 0, pending: 0, percent: 0 });

  const metrics = computeDailyProgress([
    { completed: true, status: "done" },
    { completed: false, status: "todo" },
    { completed: false, status: "todo" },
    { completed: false, status: "cancelled" },
  ]);
  assert.deepEqual(metrics, { total: 3, completed: 1, pending: 2, percent: 33 });
});

test("filterTasksForDate and getCarryoverUnfinishedTasks isolate by Asia/Jakarta date", () => {
  const ref = new Date("2026-12-13T02:00:00Z");
  const today = getJakartaDateKey(ref);
  const yesterday = shiftJakartaDateKey(today, -1);

  const tasks = [
    {
      id: "1",
      scheduledDate: today,
      dueAt: null,
      projectId: null,
      createdAt: ref,
      completed: false,
      status: "todo",
    },
    {
      id: "2",
      scheduledDate: yesterday,
      dueAt: null,
      projectId: null,
      createdAt: ref,
      completed: false,
      status: "todo",
    },
    {
      id: "3",
      scheduledDate: yesterday,
      dueAt: null,
      projectId: null,
      createdAt: ref,
      completed: true,
      status: "done",
    },
  ];

  assert.equal(filterTasksForDate(tasks, today).length, 1);
  assert.equal(getCarryoverUnfinishedTasks(tasks, today).length, 1);
  assert.equal(getCarryoverUnfinishedTasks(tasks, today)[0]?.id, "2");
});
