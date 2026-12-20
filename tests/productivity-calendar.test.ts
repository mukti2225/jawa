import assert from "node:assert/strict";
import test from "node:test";
import { computeProductivityAnalytics } from "../src/core/analytics/productivity-pure.ts";
import { buildDailyPlan } from "../src/core/planner/daily-planner-pure.ts";

const workday = {
  tasks: [],
  projects: [],
  now: new Date("2026-12-16T08:00:00+07:00"),
  plannerPreferences: {
    workStartHour: 9,
    workStartMinute: 0,
    workEndHour: 17,
    workEndMinute: 0,
    breakDurationMinutes: 0,
    bufferMinutes: 0,
  },
};

test("productivity uses the authoritative Planner plan including saved hours instead of its analytics subset", () => {
  const dailyPlan = buildDailyPlan({
    targetDateKey: "2026-12-16", now: workday.now, preferences: workday.plannerPreferences,
    calendarEvents: [], tasks: [{
      id: "saved", title: "Saved", description: null, scheduledDate: "2026-12-16",
      completed: false, status: "todo", isPriority: false, dueAtIso: null,
      projectId: null, projectName: null, projectStatus: null,
      scheduledStartAtIso: "2026-12-16T09:00:00+07:00", scheduledEndAtIso: "2026-12-16T11:00:00+07:00",
    }],
  });
  const analytics = computeProductivityAnalytics({ ...workday, dailyPlan });
  assert.equal(analytics.planningAccuracy.availableWorkMinutes, 360);
  assert.equal(analytics.planningAccuracy.availableWorkMinutes, dailyPlan.availableWorkMinutes);
  assert.equal(analytics.planningAccuracy.estimatedWorkloadMinutes, dailyPlan.totalEstimatedMinutes);
  assert.equal(analytics.planningAccuracy.unallocatedTodayCount, dailyPlan.unscheduledTasks.length);
  assert.equal(analytics.planningAccuracy.calendarConflictsCount, dailyPlan.conflicts.length);
});

test("productivity uses the synced live duration inside the Jakarta workday", () => {
  const analytics = computeProductivityAnalytics({
    ...workday,
    calendarSource: "google_live",
    calendarEvents: [
      {
        id: "cross-midnight",
        title: "Agenda lintas hari",
        startRaw: "2026-12-15T23:00:00+07:00",
        endRaw: "2026-12-16T10:30:00+07:00",
        allDay: false,
      },
      {
        id: "all-day",
        title: "Tenggat",
        startRaw: "2026-12-16",
        endRaw: "2026-12-17",
        allDay: true,
      },
    ],
  });

  assert.equal(analytics.planningAccuracy.availableWorkMinutes, 390);
  assert.equal(analytics.planningAccuracy.calendarSource, "google_live");
});

test("productivity distinguishes an empty live calendar from missing calendar data", () => {
  const live = computeProductivityAnalytics({ ...workday, calendarSource: "google_live" });
  const unavailable = computeProductivityAnalytics(workday);

  assert.equal(live.planningAccuracy.availableWorkMinutes, 480);
  assert.equal(unavailable.planningAccuracy.availableWorkMinutes, 480);
  assert.equal(live.planningAccuracy.calendarSource, "google_live");
  assert.equal(unavailable.planningAccuracy.calendarSource, "none");
});
