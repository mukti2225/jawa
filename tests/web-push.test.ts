import assert from "node:assert/strict";
import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import test from "node:test";
import { validateVapidKeyFormat } from "../src/core/notifications/web-push.ts";
import { evaluateTaskReminderCandidates } from "../src/core/rules/registry.ts";
import type { ObservedSnapshot } from "../src/core/observer/types.ts";

test("validateVapidKeyFormat accepts valid P-256 base64url VAPID keypair and mailto/https subject", () => {
  const { publicKey, privateKey } = crypto.generateKeyPairSync("ec", {
    namedCurve: "prime256v1",
  });
  const pubJwk = publicKey.export({ format: "jwk" });
  const privJwk = privateKey.export({ format: "jwk" });
  const rawPub = Buffer.concat([
    Buffer.from([0x04]),
    Buffer.from(pubJwk.x!, "base64url"),
    Buffer.from(pubJwk.y!, "base64url"),
  ]).toString("base64url");
  const rawPriv = Buffer.from(privJwk.d!, "base64url").toString("base64url");

  assert.equal(
    validateVapidKeyFormat(rawPub, rawPriv, "mailto:owner@example.com"),
    true
  );
  assert.equal(
    validateVapidKeyFormat(rawPub, rawPriv, "https://ai-jawir.vercel.app"),
    true
  );
  assert.equal(validateVapidKeyFormat("short", rawPriv, "mailto:a@b.com"), false);
  assert.equal(validateVapidKeyFormat(rawPub, rawPriv, "invalid-subject"), false);
});

test("Service Worker implements push waitUntil showNotification and notificationclick navigation", () => {
  const sw = fs.readFileSync(
    path.join(process.cwd(), "public/sw.js"),
    "utf8"
  );
  assert.ok(sw.includes('self.addEventListener("push"'));
  assert.ok(sw.includes("event.waitUntil("));
  assert.ok(sw.includes("self.registration.showNotification("));
  assert.ok(sw.includes('self.addEventListener("notificationclick"'));
  assert.ok(sw.includes("sanitizeRelativePath("));
});

test("evaluateTaskReminderCandidates emits high-priority /tasks reminder for due incomplete tasks only", () => {
  const now = new Date("2026-12-13T08:00:00+07:00");
  const past = new Date("2026-12-13T07:55:00+07:00");
  const future = new Date("2026-12-13T09:00:00+07:00");
  const snapshot: ObservedSnapshot = {
    ownerId: "owner-1",
    timezone: "Asia/Jakarta",
    now,
    projects: [],
    memoriesCount: 0,
    recentActivityLogs: [],
    calendarEvents: [],
    githubEvents: [],
    gmailMessages: [],
    driveFiles: [],
    integrations: [],
    aiQuota: { usedToday: 0, dailyLimit: 20, exhausted: false },
    tasks: [
      {
        id: "t-due",
        ownerId: "owner-1",
        projectId: null,
        title: "Bayar tagihan",
        description: null,
        scheduledDate: "2026-12-13",
        scheduledStartAt: null,
        scheduledEndAt: null,
        status: "todo",
        completed: false,
        isPriority: false,
        dueAt: null,
        reminderAt: past,
        completedAt: null,
        googleCalendarEventId: null,
        googleCalendarHtmlLink: null,
        createdAt: now,
        updatedAt: now,
      },
      {
        id: "t-done",
        ownerId: "owner-1",
        projectId: null,
        title: "Sudah selesai",
        description: null,
        scheduledDate: "2026-12-13",
        scheduledStartAt: null,
        scheduledEndAt: null,
        status: "done",
        completed: true,
        isPriority: false,
        dueAt: null,
        reminderAt: past,
        completedAt: now,
        googleCalendarEventId: null,
        googleCalendarHtmlLink: null,
        createdAt: now,
        updatedAt: now,
      },
      {
        id: "t-future",
        ownerId: "owner-1",
        projectId: null,
        title: "Nanti",
        description: null,
        scheduledDate: "2026-12-13",
        scheduledStartAt: null,
        scheduledEndAt: null,
        status: "todo",
        completed: false,
        isPriority: false,
        dueAt: null,
        reminderAt: future,
        completedAt: null,
        googleCalendarEventId: null,
        googleCalendarHtmlLink: null,
        createdAt: now,
        updatedAt: now,
      },
    ],
  };

  const candidates = evaluateTaskReminderCandidates(snapshot);
  assert.equal(candidates.length, 1);
  assert.equal(candidates[0]?.relatedResourceId, "t-due");
  assert.equal(candidates[0]?.priority, "high");
  assert.equal(candidates[0]?.relatedUrl, "/tasks");
});
