import test from "node:test";
import assert from "node:assert/strict";
import {
  buildDailyPlan,
  DEFAULT_PLANNER_PREFERENCES,
  evaluateAdaptivePlanAdjustment,
  prioritizePlannerTasks,
  type PlannerCalendarEventInput,
  type PlannerTaskInput,
} from "../src/core/planner/daily-planner-pure.ts";
import { selectToolsForPrompt } from "../src/core/tools/selector.ts";

const TARGET_DATE = "2026-12-14"; // Senin (working day)
const REF_MORNING_NOW = new Date("2026-12-14T08:00:00+07:00");

test("saved planner times survive rebuilding and reserve their slot for other tasks", () => {
  const plan = buildDailyPlan({
    targetDateKey: TARGET_DATE,
    now: REF_MORNING_NOW,
    preferences: { ...DEFAULT_PLANNER_PREFERENCES, bufferMinutes: 0 },
    calendarEvents: [],
    tasks: [
      makeTask({ id: "saved", title: "Jadwal disetujui", scheduledStartAtIso: "2026-12-14T09:00:00+07:00", scheduledEndAtIso: "2026-12-14T11:00:00+07:00" }),
      makeTask({ id: "remaining", title: "Tugas berikutnya" }),
    ],
  });
  const saved = plan.confirmedEvents.find((event) => event.eventId === "task:saved");
  assert.equal(saved?.startUtc, "2026-12-14T02:00:00.000Z");
  assert.equal(saved?.endUtc, "2026-12-14T04:00:00.000Z");
  assert.ok(!plan.suggestedBlocks.some((block) => block.taskId === "saved"));
  assert.ok(plan.suggestedBlocks.every((block) => block.startUtc >= saved!.endUtc));
});

function makeTask(overrides: Partial<PlannerTaskInput>): PlannerTaskInput {
  return {
    id: "t-1",
    title: "Tugas Contoh",
    description: null,
    scheduledDate: TARGET_DATE,
    completed: false,
    status: "todo",
    isPriority: false,
    dueAtIso: null,
    projectId: null,
    projectName: null,
    projectStatus: null,
    ...overrides,
  };
}

test("prioritizePlannerTasks ranks priority, deadlines, carryover, and penalizes blocked dependencies", () => {
  const tasks: PlannerTaskInput[] = [
    makeTask({
      id: "t-blocked",
      title: "Deploy Produksi",
      isPriority: true,
      dependsOnTaskId: "t-prereq",
    }),
    makeTask({
      id: "t-prereq",
      title: "Audit Keamanan",
      dueAtIso: "2026-12-14T15:00:00+07:00",
    }),
    makeTask({
      id: "t-carry",
      title: "Follow up Klien",
      scheduledDate: "2026-12-13",
      description: "[dur:30m]",
    }),
  ];

  const ranked = prioritizePlannerTasks({
    tasks,
    targetDateKey: TARGET_DATE,
    preferences: DEFAULT_PLANNER_PREFERENCES,
    now: REF_MORNING_NOW,
  });

  assert.equal(ranked[0].taskId, "t-prereq");
  assert.ok(ranked[0].reasons.some((r) => r.includes("Tenggat")));
  assert.equal(ranked[0].isTemporaryEstimate, true);

  const carry = ranked.find((t) => t.taskId === "t-carry");
  assert.ok(carry);
  assert.equal(carry.estimatedMinutes, 30);
  assert.equal(carry.isTemporaryEstimate, false);
  assert.equal(carry.isCarryover, true);

  const blocked = ranked.find((t) => t.taskId === "t-blocked");
  assert.ok(blocked);
  assert.equal(blocked.blockedByTaskId, "t-prereq");
});

test("buildDailyPlan allocates non-overlapping blocks around Google Calendar events and break in Asia/Jakarta", () => {
  const tasks: PlannerTaskInput[] = [
    makeTask({ id: "t-1", title: "Konten SEVA", isPriority: true, description: "[dur:60m]" }),
    makeTask({ id: "t-2", title: "Review PR", description: "[dur:45m]" }),
  ];

  const calendarEvents: PlannerCalendarEventInput[] = [
    {
      id: "ev-1",
      title: "Standup Tim",
      startRaw: "2026-12-14T09:00:00+07:00",
      endRaw: "2026-12-14T09:30:00+07:00",
      allDay: false,
    },
  ];

  const plan = buildDailyPlan({
    targetDateKey: TARGET_DATE,
    tasks,
    calendarEvents,
    preferences: DEFAULT_PLANNER_PREFERENCES,
    now: REF_MORNING_NOW,
  });

  assert.equal(plan.confirmedEventsCount, 1);
  assert.equal(plan.suggestedBlocks.length, 2);

  // First suggested block must respect 09:30 + 15m buffer = 09:45 WIB
  const firstStart = new Date(plan.suggestedBlocks[0].startUtc).getTime();
  const expectedMinStart = new Date("2026-12-14T09:45:00+07:00").getTime();
  assert.ok(firstStart >= expectedMinStart);

  // None of the suggested blocks overlap with Standup (09:00-09:30) or Break (12:00-13:00)
  const breakStart = new Date("2026-12-14T12:00:00+07:00").getTime();
  const breakEnd = new Date("2026-12-14T13:00:00+07:00").getTime();
  for (const b of plan.suggestedBlocks) {
    const bs = new Date(b.startUtc).getTime();
    const be = new Date(b.endUtc).getTime();
    assert.ok(be <= breakStart || bs >= breakEnd);
  }
});

test("buildDailyPlan detects overlapping calendar events, outside-hours events, and overloaded workload", () => {
  const tasks: PlannerTaskInput[] = Array.from({ length: 12 }, (_, i) =>
    makeTask({
      id: `overload-${i}`,
      title: `Tugas Berat ${i + 1}`,
      description: "[dur:60m]",
      dueAtIso: i === 0 ? "2026-12-14T16:00:00+07:00" : null,
    })
  );

  const calendarEvents: PlannerCalendarEventInput[] = [
    {
      id: "ev-a",
      title: "Meeting A",
      startRaw: "2026-12-14T10:00:00+07:00",
      endRaw: "2026-12-14T11:00:00+07:00",
      allDay: false,
    },
    {
      id: "ev-b",
      title: "Meeting B",
      startRaw: "2026-12-14T10:30:00+07:00",
      endRaw: "2026-12-14T11:30:00+07:00",
      allDay: false,
    },
    {
      id: "ev-late",
      title: "Call Malam",
      startRaw: "2026-12-14T20:00:00+07:00",
      endRaw: "2026-12-14T21:00:00+07:00",
      allDay: false,
    },
  ];

  const plan = buildDailyPlan({
    targetDateKey: TARGET_DATE,
    tasks,
    calendarEvents,
    preferences: DEFAULT_PLANNER_PREFERENCES,
    now: REF_MORNING_NOW,
  });

  assert.ok(plan.conflicts.some((c) => c.type === "calendar_overlap"));
  assert.ok(plan.conflicts.some((c) => c.type === "outside_working_hours"));
  assert.ok(plan.conflicts.some((c) => c.type === "overloaded_workload"));
  assert.ok(plan.unscheduledTasks.length > 0);

  const adaptive = evaluateAdaptivePlanAdjustment({ plan });
  assert.equal(adaptive.needsAdjustment, true);
  assert.ok(adaptive.recommendations.some((r) => r.kind === "reprioritize"));
  assert.ok(adaptive.recommendations.some((r) => r.kind === "reschedule_unfinished"));
});

test("buildDailyPlan handles empty calendar and advances next task after completion", () => {
  const tasks: PlannerTaskInput[] = [
    makeTask({ id: "done-1", title: "Selesai Pagi", scheduledDate: "2026-12-15", completed: true, status: "done" }),
    makeTask({ id: "open-1", title: "Lanjut Desain", scheduledDate: "2026-12-15", isPriority: true, description: "[dur:45m]" }),
  ];

  const plan = buildDailyPlan({
    targetDateKey: "2026-12-15", // Besok
    tasks,
    calendarEvents: [],
    preferences: { ...DEFAULT_PLANNER_PREFERENCES, focusPreference: "afternoon" },
    now: REF_MORNING_NOW,
  });

  assert.equal(plan.confirmedEventsCount, 0);
  assert.equal(plan.suggestedBlocks.length, 1);
  // Afternoon focus preference puts block at >= 13:00 WIB
  const startHour = new Date(plan.suggestedBlocks[0].startUtc).getUTCHours() + 7;
  assert.ok(startHour >= 13);

  const adaptive = evaluateAdaptivePlanAdjustment({ plan });
  assert.equal(adaptive.completedCount, 1);
  assert.ok(adaptive.recommendations.some((r) => r.kind === "advance_next_task"));
});

test("selectToolsForPrompt selects getDailyPlan for Indonesian planner queries without exposing Gmail/Drive", () => {
  const prompts = [
    "Atur rencana pekerjaan saya hari ini.",
    "Tugas mana yang harus saya dahulukan?",
    "Apakah jadwal saya hari ini terlalu padat?",
    "Siapkan rencana pekerjaan besok.",
  ];
  for (const prompt of prompts) {
    const decision = selectToolsForPrompt({ prompt });
    assert.ok(decision.selectedChatTools.includes("getDailyPlan"), `Failed for: ${prompt}`);
    assert.ok(!decision.selectedChatTools.some((k) => k.toLowerCase().includes("gmail")));
    assert.ok(!decision.selectedChatTools.some((k) => k.toLowerCase().includes("drive")));
  }
});
