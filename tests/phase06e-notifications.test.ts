import assert from "node:assert/strict";
import test from "node:test";
import { NOTIFICATION_CATEGORIES } from "../src/core/notifications/types.ts";
import {
  evaluatePushDeliveryPolicy,
  isCategoryEnabledByPrefs,
  isSafeSameOriginUrl,
  isWithinQuietHours,
  validatePushEndpointUrl,
} from "../src/core/notifications/policy.ts";

test("All 11 notification categories are defined", () => {
  assert.equal(NOTIFICATION_CATEGORIES.length, 11);
});

test("Cross-midnight quiet hours (23:00–07:00 Asia/Jakarta) evaluate accurately", () => {
  // 2026-12-10T16:30:00Z === 23:30 Asia/Jakarta (inside quiet hours)
  assert.equal(
    isWithinQuietHours({
      now: new Date("2026-12-10T16:30:00.000Z"),
      timeZone: "Asia/Jakarta",
      quietHoursStart: "23:00",
      quietHoursEnd: "07:00",
    }),
    true
  );

  // 2026-12-10T23:30:00Z === 06:30 Asia/Jakarta next day (inside quiet hours)
  assert.equal(
    isWithinQuietHours({
      now: new Date("2026-12-10T23:30:00.000Z"),
      timeZone: "Asia/Jakarta",
      quietHoursStart: "23:00",
      quietHoursEnd: "07:00",
    }),
    true
  );

  // 2026-12-10T01:00:00Z === 08:00 Asia/Jakarta (outside quiet hours)
  assert.equal(
    isWithinQuietHours({
      now: new Date("2026-12-10T01:00:00.000Z"),
      timeZone: "Asia/Jakarta",
      quietHoursStart: "23:00",
      quietHoursEnd: "07:00",
    }),
    false
  );
});

test("Push delivery policy enforces quiet hours, daily limits, priority, and critical override", () => {
  const basePrefs = {
    webPushEnabled: true,
    timezone: "Asia/Jakarta",
    quietHoursStart: "23:00",
    quietHoursEnd: "07:00",
    minPushPriority: "high" as const,
    maxNonUrgentPushPerDay: 5,
    disabledCategories: [],
    dailyBriefingEnabled: true,
    deadlineRemindersEnabled: true,
    calendarRemindersEnabled: true,
    recommendationNotificationsEnabled: true,
    systemAlertsEnabled: true,
  };

  // Daytime 10:00 WIB (03:00 UTC)
  const daytime = new Date("2026-12-10T03:00:00.000Z");
  // Nighttime 23:30 WIB (16:30 UTC)
  const nighttime = new Date("2026-12-10T16:30:00.000Z");

  assert.deepEqual(
    evaluatePushDeliveryPolicy({
      now: daytime,
      category: "task_deadline",
      priority: "medium",
      expiresAt: null,
      nonUrgentPushSentToday: 0,
      prefs: basePrefs,
    }),
    { allowPush: false, reason: "priority_below_threshold" }
  );

  assert.deepEqual(
    evaluatePushDeliveryPolicy({
      now: nighttime,
      category: "task_deadline",
      priority: "high",
      expiresAt: null,
      nonUrgentPushSentToday: 0,
      prefs: basePrefs,
    }),
    { allowPush: false, reason: "quiet_hours" }
  );

  assert.deepEqual(
    evaluatePushDeliveryPolicy({
      now: daytime,
      category: "task_deadline",
      priority: "high",
      expiresAt: null,
      nonUrgentPushSentToday: 5,
      prefs: basePrefs,
    }),
    { allowPush: false, reason: "daily_limit" }
  );

  // Critical system alerts bypass quiet hours and non-urgent cap
  assert.deepEqual(
    evaluatePushDeliveryPolicy({
      now: nighttime,
      category: "integration_failure",
      priority: "critical",
      expiresAt: null,
      nonUrgentPushSentToday: 5,
      prefs: basePrefs,
    }),
    { allowPush: true }
  );
});

test("SSRF protection rejects loopback, private IPs, HTTP, and credentials", () => {
  assert.equal(validatePushEndpointUrl("http://fcm.googleapis.com/fcm/send/abc").ok, false);
  assert.equal(validatePushEndpointUrl("https://localhost/push").ok, false);
  assert.equal(validatePushEndpointUrl("https://127.0.0.1/push").ok, false);
  assert.equal(validatePushEndpointUrl("https://192.168.1.10/push").ok, false);
  assert.equal(validatePushEndpointUrl("https://10.0.0.5/push").ok, false);
  assert.equal(validatePushEndpointUrl("https://169.254.169.254/latest/meta-data").ok, false);
  assert.equal(validatePushEndpointUrl("https://user:pass@fcm.googleapis.com/push").ok, false);
  assert.equal(validatePushEndpointUrl("https://fcm.googleapis.com/fcm/send/abc123").ok, true);
});

test("Safe same-origin URL sanitizer blocks external and script URLs", () => {
  assert.equal(isSafeSameOriginUrl("/notifications"), "/notifications");
  assert.equal(isSafeSameOriginUrl("/projects"), "/projects");
  assert.equal(isSafeSameOriginUrl("https://evil.example/phish"), "/");
  assert.equal(isSafeSameOriginUrl("//evil.example"), "/");
  assert.equal(isSafeSameOriginUrl("javascript:alert(1)"), "/");
});

test("Category preference toggles gate delivery cleanly", () => {
  assert.equal(
    isCategoryEnabledByPrefs("daily_briefing", {
      disabledCategories: [],
      dailyBriefingEnabled: false,
      deadlineRemindersEnabled: true,
      calendarRemindersEnabled: true,
      recommendationNotificationsEnabled: true,
      systemAlertsEnabled: true,
    }),
    false
  );
});
