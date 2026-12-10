import assert from "node:assert/strict";
import test from "node:test";
import {
  BRIEFING_TYPES,
  BRIEFING_SPEC_MAP,
  getLocalTimeParts,
  getReportingPeriod,
  isBriefingScheduleDue,
  type StructuredBriefingContext,
} from "../src/core/intelligence/types.ts";
import { buildDeterministicBriefing } from "../src/core/intelligence/templates.ts";

function makeContext(
  overrides: Partial<StructuredBriefingContext> = {}
): StructuredBriefingContext {
  const now = new Date("2026-12-10T00:05:00.000Z");
  return {
    ownerId: "owner-1",
    ownerName: "Raehan",
    timezone: "Asia/Jakarta",
    now,
    reportingPeriod: "2026-12-10",
    localParts: getLocalTimeParts(now, "Asia/Jakarta"),
    greeting: "Good morning",
    stats: {
      activeProjects: 1,
      totalProjects: 1,
      openTasks: 2,
      completedToday: 1,
      completedThisWeek: 4,
      overdueTasks: 0,
      dueWithin24h: 1,
      activeInsights: 1,
      criticalOrHighInsights: 1,
      unreadEmailsLocal: 3,
      recentDriveFilesLocal: 2,
    },
    agendaToday: [{ title: "Architecture review", timeLabel: "10:00 WIB" }],
    agendaTomorrow: [{ title: "Sprint check-in", timeLabel: "09:00 WIB" }],
    upcomingDeadlines: [
      {
        title: "Verify daily briefing tests",
        dueLabel: "Today",
        projectName: "JARVIS",
      },
    ],
    priorityTasks: [
      {
        title: "Verify daily briefing tests",
        projectName: "JARVIS",
      },
    ],
    completedTasksToday: ["Connect Neon database"],
    projectSummaries: [
      {
        name: "JARVIS",
        status: "Active",
        openTasks: 2,
        completedTasks: 5,
        inactiveDays: 0,
      },
    ],
    githubHighlights: [
      {
        repo: "owner/jarvis",
        type: "commit",
        title: "Add intelligence engine",
      },
    ],
    insights: [
      {
        title: "Priority task due today",
        priority: "high",
        source: "tasks",
      },
    ],
    recentActivityTitles: ["Completed Connect Neon database"],
    permittedMemories: [
      {
        title: "Keep briefings concise",
        snippet: "Prefer bullet summaries.",
      },
    ],
    dataFreshness: [
      {
        provider: "google_calendar",
        status: "connected",
        lastSyncAt: "2026-12-10T00:00:00.000Z",
        stale: false,
      },
      {
        provider: "github",
        status: "connected",
        lastSyncAt: "2026-12-10T00:00:00.000Z",
        stale: false,
      },
    ],
    sourceReferences: [
      {
        source: "tasks",
        label: "Tasks (2 open)",
        syncedAt: "2026-12-10T00:05:00.000Z",
      },
    ],
    integrationWarnings: [],
    contextHash: "hash-1",
    aiSafePromptContext: "Owner: Raehan",
    ...overrides,
  };
}

test("All 5 briefing types have valid specs and generate deterministic output", () => {
  assert.equal(BRIEFING_TYPES.length, 5);
  const ctx = makeContext();

  for (const type of BRIEFING_TYPES) {
    const spec = BRIEFING_SPEC_MAP.get(type);
    assert.ok(spec, `Missing spec for ${type}`);
    const out = buildDeterministicBriefing(type, ctx);
    assert.ok(out.headline.length > 0, `Empty headline for ${type}`);
    assert.ok(
      out.deterministicSummary.length > 0,
      `Empty summary for ${type}`
    );
  }
});

test("Midday Check and Project Progress Review disable AI by default", () => {
  assert.equal(
    BRIEFING_SPEC_MAP.get("morning_briefing")?.defaultAiEnabled,
    true
  );
  assert.equal(BRIEFING_SPEC_MAP.get("midday_check")?.defaultAiEnabled, false);
  assert.equal(
    BRIEFING_SPEC_MAP.get("progress_review")?.defaultAiEnabled,
    false
  );
  assert.equal(BRIEFING_SPEC_MAP.get("daily_recap")?.defaultAiEnabled, true);
  assert.equal(BRIEFING_SPEC_MAP.get("weekly_review")?.defaultAiEnabled, true);
});

test("Empty workspace data and stale integration warnings are handled cleanly", () => {
  const emptyCtx = makeContext({
    stats: {
      activeProjects: 0,
      totalProjects: 0,
      openTasks: 0,
      completedToday: 0,
      completedThisWeek: 0,
      overdueTasks: 0,
      dueWithin24h: 0,
      activeInsights: 0,
      criticalOrHighInsights: 0,
      unreadEmailsLocal: 0,
      recentDriveFilesLocal: 0,
    },
    agendaToday: [],
    agendaTomorrow: [],
    upcomingDeadlines: [],
    priorityTasks: [],
    completedTasksToday: [],
    projectSummaries: [],
    githubHighlights: [],
    insights: [],
    recentActivityTitles: [],
    permittedMemories: [],
    integrationWarnings: ["github: Integration data is stale"],
    dataFreshness: [
      {
        provider: "github",
        status: "connected",
        lastSyncAt: "2026-12-08T00:00:00.000Z",
        stale: true,
      },
    ],
  });

  const morning = buildDeterministicBriefing("morning_briefing", emptyCtx);
  assert.match(morning.headline, /Ruang kerjamu bersih/);
  assert.match(morning.deterministicSummary, /github: Integration data is stale/);
});

test("Asia/Jakarta local time parts and schedule due evaluation work including Sunday weekly_review", () => {
  // 2026-12-10T00:05:00Z === 07:05 Asia/Jakarta (Thursday)
  const thuMorning = new Date("2026-12-10T00:05:00.000Z");
  const parts = getLocalTimeParts(thuMorning, "Asia/Jakarta");
  assert.equal(parts.dateKey, "2026-12-10");
  assert.equal(parts.hour, 7);
  assert.equal(parts.minute, 5);

  assert.equal(
    isBriefingScheduleDue({
      localTime: "07:00",
      timeZone: "Asia/Jakarta",
      dayOfWeek: null,
      type: "morning_briefing",
      lastGeneratedPeriod: null,
      now: thuMorning,
    }),
    true
  );

  // Already generated today -> not due again
  assert.equal(
    isBriefingScheduleDue({
      localTime: "07:00",
      timeZone: "Asia/Jakarta",
      dayOfWeek: null,
      type: "morning_briefing",
      lastGeneratedPeriod: "2026-12-10",
      now: thuMorning,
    }),
    false
  );

  // Weekly review (dayOfWeek = 0) should NOT be due on Thursday
  assert.equal(
    isBriefingScheduleDue({
      localTime: "20:00",
      timeZone: "Asia/Jakarta",
      dayOfWeek: 0,
      type: "weekly_review",
      lastGeneratedPeriod: null,
      now: new Date("2026-12-10T13:30:00.000Z"),
    }),
    false
  );

  // 2026-12-13T13:15:00Z === Sunday 20:15 Asia/Jakarta -> weekly_review IS due
  const sunEvening = new Date("2026-12-13T13:15:00.000Z");
  assert.equal(
    isBriefingScheduleDue({
      localTime: "20:00",
      timeZone: "Asia/Jakarta",
      dayOfWeek: 0,
      type: "weekly_review",
      lastGeneratedPeriod: null,
      now: sunEvening,
    }),
    true
  );

  const expectedWeekKey = getLocalTimeParts(sunEvening, "Asia/Jakarta").weekKey;
  assert.equal(
    getReportingPeriod("weekly_review", sunEvening, "Asia/Jakarta"),
    expectedWeekKey
  );
});
