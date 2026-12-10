import type {
  NotificationCategory,
  NotificationPriority,
} from "./types.ts";

const PRIORITY_RANK: Record<NotificationPriority, number> = {
  critical: 4,
  high: 3,
  medium: 2,
  low: 1,
};

export function meetsMinimumPriority(
  priority: NotificationPriority,
  minPriority: NotificationPriority
): boolean {
  return PRIORITY_RANK[priority] >= PRIORITY_RANK[minPriority];
}

function parseHmMinutes(hm: string, fallbackMinutes: number): number {
  const match = /^([01]\d|2[0-3]):([0-5]\d)$/.exec(hm.trim());
  if (!match) return fallbackMinutes;
  return Number(match[1]) * 60 + Number(match[2]);
}

/**
 * Evaluates whether `now` falls inside quiet hours in `timeZone`,
 * including cross-midnight windows such as 23:00–07:00.
 */
export function isWithinQuietHours(input: {
  now: Date;
  timeZone: string;
  quietHoursStart: string;
  quietHoursEnd: string;
}): boolean {
  const startMin = parseHmMinutes(input.quietHoursStart, 23 * 60);
  const endMin = parseHmMinutes(input.quietHoursEnd, 7 * 60);

  if (startMin === endMin) return false;

  const formatter = new Intl.DateTimeFormat("en-GB", {
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
    timeZone: input.timeZone || "Asia/Jakarta",
  });
  const parts = formatter.formatToParts(input.now);
  const hour = Number(parts.find((p) => p.type === "hour")?.value ?? "0") % 24;
  const minute = Number(parts.find((p) => p.type === "minute")?.value ?? "0");
  const currentMin = hour * 60 + minute;

  if (startMin < endMin) {
    return currentMin >= startMin && currentMin < endMin;
  }
  // Cross-midnight window (e.g., 23:00 -> 07:00)
  return currentMin >= startMin || currentMin < endMin;
}

/**
 * Only allow relative same-origin paths (e.g., "/", "/projects", "/recommendations").
 * Rejects protocol-relative URLs, external origins, javascript:, and data:.
 */
export function isSafeSameOriginUrl(url: string | null | undefined): string {
  if (!url) return "/";
  const trimmed = url.trim();
  if (!trimmed.startsWith("/") || trimmed.startsWith("//")) {
    return "/";
  }
  if (/[\r\n\0]/.test(trimmed)) {
    return "/";
  }
  return trimmed;
}

/**
 * SSRF protection for Web Push subscription endpoints.
 * Requires HTTPS and rejects localhost, loopback, private IPv4/IPv6 ranges,
 * link-local addresses, and embedded credentials.
 */
export function validatePushEndpointUrl(
  endpoint: string
): { ok: true; url: URL } | { ok: false; error: string } {
  let parsed: URL;
  try {
    parsed = new URL(endpoint);
  } catch {
    return { ok: false, error: "Invalid push subscription endpoint URL." };
  }

  if (parsed.protocol !== "https:") {
    return { ok: false, error: "Push endpoint must use HTTPS." };
  }

  if (parsed.username || parsed.password) {
    return { ok: false, error: "Push endpoint must not include credentials." };
  }

  const host = parsed.hostname.toLowerCase();
  if (
    !host ||
    host === "localhost" ||
    host.endsWith(".local") ||
    host.endsWith(".internal") ||
    host === "::1" ||
    host === "[::1]" ||
    host === "0.0.0.0"
  ) {
    return { ok: false, error: "Push endpoint host is not permitted." };
  }

  // Reject IPv4 private/loopback/link-local literals
  const ipv4Match = /^(\d{1,3})\.(\d{1,3})\.(\d{1,3})\.(\d{1,3})$/.exec(host);
  if (ipv4Match) {
    const [a, b] = [Number(ipv4Match[1]), Number(ipv4Match[2])];
    if (
      a === 10 ||
      a === 127 ||
      a === 0 ||
      (a === 169 && b === 254) ||
      (a === 172 && b >= 16 && b <= 31) ||
      (a === 192 && b === 168) ||
      (a === 100 && b >= 64 && b <= 127)
    ) {
      return {
        ok: false,
        error: "Push endpoint IP address is in a restricted range.",
      };
    }
  }

  // Reject IPv6 link-local / unique-local literals
  if (
    host.startsWith("[fe80:") ||
    host.startsWith("fe80:") ||
    host.startsWith("[fc") ||
    host.startsWith("[fd")
  ) {
    return {
      ok: false,
      error: "Push endpoint IPv6 address is in a restricted range.",
    };
  }

  return { ok: true, url: parsed };
}

export function isCategoryEnabledByPrefs(
  category: NotificationCategory,
  prefs: {
    disabledCategories: string[];
    dailyBriefingEnabled: boolean;
    deadlineRemindersEnabled: boolean;
    calendarRemindersEnabled: boolean;
    recommendationNotificationsEnabled: boolean;
    systemAlertsEnabled: boolean;
  }
): boolean {
  if (prefs.disabledCategories.includes(category)) return false;

  if (
    (category === "daily_briefing" ||
      category === "daily_recap" ||
      category === "weekly_review") &&
    !prefs.dailyBriefingEnabled
  ) {
    return false;
  }
  if (category === "task_deadline" && !prefs.deadlineRemindersEnabled) {
    return false;
  }
  if (
    (category === "calendar_event" || category === "schedule_conflict") &&
    !prefs.calendarRemindersEnabled
  ) {
    return false;
  }
  if (
    category === "recommendation" &&
    !prefs.recommendationNotificationsEnabled
  ) {
    return false;
  }
  if (
    (category === "system_alert" ||
      category === "integration_failure" ||
      category === "ai_warning") &&
    !prefs.systemAlertsEnabled
  ) {
    return false;
  }

  return true;
}

export function evaluatePushDeliveryPolicy(input: {
  now: Date;
  category: NotificationCategory;
  priority: NotificationPriority;
  expiresAt: Date | null;
  nonUrgentPushSentToday: number;
  prefs: {
    webPushEnabled: boolean;
    timezone: string;
    quietHoursStart: string;
    quietHoursEnd: string;
    minPushPriority: NotificationPriority;
    maxNonUrgentPushPerDay: number;
    disabledCategories: string[];
    dailyBriefingEnabled: boolean;
    deadlineRemindersEnabled: boolean;
    calendarRemindersEnabled: boolean;
    recommendationNotificationsEnabled: boolean;
    systemAlertsEnabled: boolean;
  };
}):
  | { allowPush: true }
  | {
      allowPush: false;
      reason:
        | "disabled"
        | "expired"
        | "priority_below_threshold"
        | "quiet_hours"
        | "daily_limit";
    } {
  if (input.expiresAt && input.expiresAt.getTime() <= input.now.getTime()) {
    return { allowPush: false, reason: "expired" };
  }

  if (!input.prefs.webPushEnabled) {
    return { allowPush: false, reason: "disabled" };
  }

  if (!isCategoryEnabledByPrefs(input.category, input.prefs)) {
    return { allowPush: false, reason: "disabled" };
  }

  if (!meetsMinimumPriority(input.priority, input.prefs.minPushPriority)) {
    return { allowPush: false, reason: "priority_below_threshold" };
  }

  const isCritical = input.priority === "critical";

  if (
    !isCritical &&
    isWithinQuietHours({
      now: input.now,
      timeZone: input.prefs.timezone,
      quietHoursStart: input.prefs.quietHoursStart,
      quietHoursEnd: input.prefs.quietHoursEnd,
    })
  ) {
    return { allowPush: false, reason: "quiet_hours" };
  }

  if (
    !isCritical &&
    input.nonUrgentPushSentToday >= input.prefs.maxNonUrgentPushPerDay
  ) {
    return { allowPush: false, reason: "daily_limit" };
  }

  return { allowPush: true };
}
