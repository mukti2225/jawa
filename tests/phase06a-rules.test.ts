import assert from "node:assert/strict";
import test from "node:test";
import { RULE_REGISTRY } from "../src/core/rules/registry.ts";
import type { ObservedSnapshot } from "../src/core/observer/types.ts";

function makeBaseSnapshot(now: Date): ObservedSnapshot {
  return {
    ownerId: "owner-1",
    timezone: "Asia/Jakarta",
    now,
    projects: [],
    tasks: [],
    memoriesCount: 0,
    recentActivityLogs: [],
    calendarEvents: [],
    githubEvents: [],
    gmailMessages: [],
    driveFiles: [],
    integrations: [],
    aiQuota: { usedToday: 0, dailyLimit: 20, exhausted: false },
  };
}

function evalRule(ruleId: string, snapshot: ObservedSnapshot, threshold?: number) {
  const def = RULE_REGISTRY.find((r) => r.ruleId === ruleId);
  assert.ok(def, `Rule ${ruleId} must exist`);
  const config = threshold !== undefined ? { ...def.defaultConfig, threshold } : def.defaultConfig;
  return def.evaluate(snapshot, config);
}

test("RULE_REGISTRY contains all 19 required deterministic rules", () => {
  assert.equal(RULE_REGISTRY.length, 19);
});

test("Task rules evaluate boundaries accurately", () => {
  const now = new Date("2026-12-10T12:00:00+07:00");
  const snap = makeBaseSnapshot(now);
  snap.tasks = [
    {
      id: "t-24h",
      ownerId: "owner-1",
      projectId: null,
      title: "Due in 12h",
      description: null,
      scheduledDate: null,
      scheduledStartAt: null,
      scheduledEndAt: null,
      status: "todo",
      completed: false,
      isPriority: false,
      dueAt: new Date(now.getTime() + 12 * 3600 * 1000),
      reminderAt: null,
      completedAt: null,
      googleCalendarEventId: null,
      googleCalendarHtmlLink: null,
      createdAt: now,
      updatedAt: now,
    },
    {
      id: "t-26h",
      ownerId: "owner-1",
      projectId: null,
      title: "Due in 26h",
      description: null,
      scheduledDate: null,
      scheduledStartAt: null,
      scheduledEndAt: null,
      status: "todo",
      completed: false,
      isPriority: false,
      dueAt: new Date(now.getTime() + 26 * 3600 * 1000),
      reminderAt: null,
      completedAt: null,
      googleCalendarEventId: null,
      googleCalendarHtmlLink: null,
      createdAt: now,
      updatedAt: now,
    },
    {
      id: "t-overdue",
      ownerId: "owner-1",
      projectId: null,
      title: "Overdue item",
      description: null,
      scheduledDate: null,
      scheduledStartAt: null,
      scheduledEndAt: null,
      status: "todo",
      completed: false,
      isPriority: true,
      dueAt: new Date(now.getTime() - 3600 * 1000),
      reminderAt: null,
      completedAt: null,
      googleCalendarEventId: null,
      googleCalendarHtmlLink: null,
      createdAt: now,
      updatedAt: now,
    },
  ];

  const upcoming = evalRule("task.deadline_24h", snap, 24);
  assert.equal(upcoming.length, 1);
  assert.equal(upcoming[0].relatedResourceId, "t-24h");

  const overdue = evalRule("task.overdue", snap);
  assert.equal(overdue.length, 1);
  assert.equal(overdue[0].relatedResourceId, "t-overdue");

  const priority = evalRule("task.high_priority_incomplete", snap);
  assert.equal(priority.length, 1);
  assert.equal(priority[0].relatedResourceId, "t-overdue");
});

test("Project rules detect inactivity, upcoming deadline, and review state", () => {
  const now = new Date("2026-12-10T12:00:00+07:00");
  const snap = makeBaseSnapshot(now);
  const eightDaysAgo = new Date(now.getTime() - 8 * 86400 * 1000);
  snap.projects = [
    {
      id: "p-1",
      ownerId: "owner-1",
      name: "Stale Active Project",
      summary: "",
      status: "Active",
      createdAt: eightDaysAgo,
      updatedAt: eightDaysAgo,
    },
    {
      id: "p-2",
      ownerId: "owner-1",
      name: "Monitored Project",
      summary: "",
      status: "Monitoring",
      createdAt: now,
      updatedAt: now,
    },
  ];
  snap.tasks = [
    {
      id: "t-proj",
      ownerId: "owner-1",
      projectId: "p-1",
      title: "Milestone",
      description: null,
      scheduledDate: null,
      scheduledStartAt: null,
      scheduledEndAt: null,
      status: "todo",
      completed: false,
      isPriority: false,
      dueAt: new Date(now.getTime() + 30 * 3600 * 1000),
      reminderAt: null,
      completedAt: null,
      googleCalendarEventId: null,
      googleCalendarHtmlLink: null,
      createdAt: now,
      updatedAt: now,
    },
  ];

  assert.equal(evalRule("project.inactive_7d", snap, 7).length, 1);
  assert.equal(evalRule("project.upcoming_deadline", snap, 48).length, 1);
  assert.equal(evalRule("project.needs_review", snap).length, 1);
});

test("Calendar rules detect upcoming 30m, schedule conflict, and Asia/Jakarta agenda", () => {
  const now = new Date("2026-12-10T10:00:00+07:00");
  const snap = makeBaseSnapshot(now);
  snap.calendarEvents = [
    {
      id: "c-1",
      ownerId: "owner-1",
      provider: "google_calendar",
      externalId: "e1",
      eventType: "calendar_event",
      repoFullName: "primary",
      title: "Standup",
      summary: "",
      url: null,
      payload: null,
      occurredAt: new Date(now.getTime() + 15 * 60 * 1000),
      createdAt: now,
    },
    {
      id: "c-2",
      ownerId: "owner-1",
      provider: "google_calendar",
      externalId: "e2",
      eventType: "calendar_event",
      repoFullName: "primary",
      title: "Design Review",
      summary: "",
      url: null,
      payload: null,
      occurredAt: new Date(now.getTime() + 40 * 60 * 1000),
      createdAt: now,
    },
  ];

  assert.equal(evalRule("calendar.upcoming_30m", snap, 30).length, 1);
  assert.equal(evalRule("calendar.schedule_conflict", snap, 45).length, 1);
  assert.equal(evalRule("calendar.daily_agenda", snap).length, 1);
});

test("GitHub, Gmail, Drive, and System rules evaluate deterministically", () => {
  const now = new Date("2026-12-10T12:00:00+07:00");
  const snap = makeBaseSnapshot(now);

  snap.githubEvents = [
    {
      id: "g-1",
      ownerId: "owner-1",
      provider: "github",
      externalId: "c1",
      eventType: "commit",
      repoFullName: "owner/repo",
      title: "feat: observer",
      summary: "Commit",
      url: "https://github.com",
      payload: null,
      occurredAt: new Date(now.getTime() - 3600 * 1000),
      createdAt: now,
    },
    {
      id: "g-2",
      ownerId: "owner-1",
      provider: "github",
      externalId: "i1",
      eventType: "issue",
      repoFullName: "owner/repo",
      title: "#1 Bug",
      summary: "Open issue",
      url: "https://github.com",
      payload: null,
      occurredAt: now,
      createdAt: now,
    },
    {
      id: "g-3",
      ownerId: "owner-1",
      provider: "github",
      externalId: "p1",
      eventType: "pull_request",
      repoFullName: "owner/repo",
      title: "PR #2",
      summary: "open",
      url: "https://github.com",
      payload: null,
      occurredAt: now,
      createdAt: now,
    },
  ];

  snap.gmailMessages = [
    {
      id: "m-1",
      ownerId: "owner-1",
      messageId: "msg1",
      threadId: "th1",
      sender: "boss@example.com",
      subject: "Urgent review",
      snippet: "Please check",
      labels: ["UNREAD", "IMPORTANT", "STARRED"],
      isUnread: true,
      isImportant: true,
      isStarred: true,
      webUrl: "https://mail.google.com",
      receivedAt: now,
      createdAt: now,
      updatedAt: now,
    },
  ];

  snap.driveFiles = [
    {
      id: "d-1",
      ownerId: "owner-1",
      fileId: "file1",
      name: "Architecture Spec",
      mimeType: "application/vnd.google-apps.document",
      webUrl: "https://drive.google.com",
      projectId: null,
      modifiedAt: new Date(now.getTime() - 2 * 3600 * 1000),
      createdAt: now,
      updatedAt: now,
    },
  ];

  snap.integrations = [
    {
      id: "int-1",
      ownerId: "owner-1",
      provider: "gmail",
      accountLabel: "owner@example.com",
      scopes: [],
      selectedRepos: [],
      status: "error",
      lastSyncAt: null,
      lastError: "Refresh token expired. Please reconnect.",
      createdAt: now,
      updatedAt: now,
    },
    {
      id: "int-2",
      ownerId: "owner-1",
      provider: "github",
      accountLabel: "owner",
      scopes: [],
      selectedRepos: [],
      status: "connected",
      lastSyncAt: new Date(now.getTime() - 72 * 3600 * 1000),
      lastError: null,
      createdAt: now,
      updatedAt: now,
    },
  ];

  snap.aiQuota = { usedToday: 20, dailyLimit: 20, exhausted: true };

  assert.equal(evalRule("github.new_commits", snap, 24).length, 1);
  assert.equal(evalRule("github.open_issues", snap).length, 1);
  assert.equal(evalRule("github.pull_requests", snap).length, 1);
  assert.equal(evalRule("gmail.important_unread", snap).length, 1);
  assert.equal(evalRule("gmail.starred_review", snap).length, 1);
  assert.equal(evalRule("drive.newly_modified", snap, 24).length, 1);
  assert.equal(evalRule("system.integration_sync_failure", snap).length, 1);
  assert.equal(evalRule("system.expired_auth", snap).length, 1);
  assert.equal(evalRule("system.stale_integration", snap, 48).length, 1);
  assert.equal(evalRule("system.ai_budget_exhausted", snap).length, 1);
});
