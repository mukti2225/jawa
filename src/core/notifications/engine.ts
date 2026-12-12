import { and, desc, eq, gte, isNull, lt, lte, ne, sql } from "drizzle-orm";
import { db } from "@/db";
import {
  activityLogs,
  briefings,
  intelligenceInsights,
  notificationDeliveries,
  notificationPreferences,
  notifications,
  pushSubscriptions,
  recommendations,
  type NotificationPreferenceRow,
  type NotificationRow,
} from "@/db/schema";
import { getLocalTimeParts } from "@/core/intelligence/types";
import {
  evaluatePushDeliveryPolicy,
  isCategoryEnabledByPrefs,
  isSafeSameOriginUrl,
} from "./policy.ts";
import {
  isNotificationCategory,
  isNotificationPriority,
  type NotificationCategory,
  type NotificationCreateInput,
  type NotificationPriority,
} from "./types.ts";
import { getVapidConfigStatus, sendWebPushPayload } from "./web-push.ts";

export async function ensureNotificationPreferences(
  ownerId: string,
  timezone = "Asia/Jakarta"
): Promise<NotificationPreferenceRow> {
  const [existing] = await db
    .select()
    .from(notificationPreferences)
    .where(eq(notificationPreferences.ownerId, ownerId))
    .limit(1);
  if (existing) return existing;

  const [created] = await db
    .insert(notificationPreferences)
    .values({ ownerId, timezone })
    .onConflictDoNothing()
    .returning();

  if (created) return created;

  const [refetched] = await db
    .select()
    .from(notificationPreferences)
    .where(eq(notificationPreferences.ownerId, ownerId))
    .limit(1);
  return refetched;
}

export async function createNotification(
  input: NotificationCreateInput
): Promise<{ notification: NotificationRow; created: boolean }> {
  const now = new Date();
  const safeUrl = isSafeSameOriginUrl(input.relatedUrl);

  const [existing] = await db
    .select()
    .from(notifications)
    .where(
      and(
        eq(notifications.ownerId, input.ownerId),
        eq(notifications.deduplicationKey, input.deduplicationKey)
      )
    )
    .limit(1);

  if (existing) {
    return { notification: existing, created: false };
  }

  const [inserted] = await db
    .insert(notifications)
    .values({
      ownerId: input.ownerId,
      category: input.category,
      title: input.title.slice(0, 140),
      message: input.message.slice(0, 320),
      priority: input.priority,
      sourceType: input.sourceType,
      sourceId: input.sourceId ?? null,
      relatedUrl: safeUrl,
      deliveryStatus: "pending",
      expiresAt: input.expiresAt ?? null,
      deduplicationKey: input.deduplicationKey,
      groupKey: input.groupKey ?? null,
      createdAt: now,
      updatedAt: now,
    })
    .returning();

  return { notification: inserted, created: true };
}

/**
 * Collects high-signal items from existing insights, briefings, and recommendations
 * deterministically (0 AI calls) into the notification inbox.
 */
export async function collectPendingNotificationsFromSources(
  ownerId: string
): Promise<{ createdCount: number }> {
  const now = new Date();
  const prefs = await ensureNotificationPreferences(ownerId);
  if (!prefs.inAppEnabled && !prefs.webPushEnabled) {
    return { createdCount: 0 };
  }

  const [insightRows, briefingRows, recRows] = await Promise.all([
    db
      .select()
      .from(intelligenceInsights)
      .where(
        and(
          eq(intelligenceInsights.ownerId, ownerId),
          eq(intelligenceInsights.status, "new")
        )
      )
      .orderBy(desc(intelligenceInsights.updatedAt))
      .limit(10),
    db
      .select()
      .from(briefings)
      .where(eq(briefings.ownerId, ownerId))
      .orderBy(desc(briefings.generatedAt))
      .limit(3),
    db
      .select()
      .from(recommendations)
      .where(
        and(
          eq(recommendations.ownerId, ownerId),
          eq(recommendations.status, "active")
        )
      )
      .orderBy(desc(recommendations.rankScore))
      .limit(5),
  ]);

  let createdCount = 0;

  for (const ins of insightRows) {
    let category: NotificationCategory = "system_alert";
    let relatedUrl = "/";
    if (ins.source === "tasks") {
      category = "task_deadline";
      relatedUrl = isSafeSameOriginUrl(ins.relatedUrl || "/tasks");
    } else if (ins.source === "google_calendar") {
      category = ins.ruleId.includes("conflict")
        ? "schedule_conflict"
        : "calendar_event";
    } else if (ins.source === "system" && ins.ruleId.includes("ai_budget")) {
      category = "ai_warning";
      relatedUrl = "/settings";
    } else if (ins.source === "system") {
      category = "integration_failure";
      relatedUrl = "/settings";
    }

    const priority: NotificationPriority = isNotificationPriority(ins.priority)
      ? ins.priority
      : "medium";

    if (!isCategoryEnabledByPrefs(category, prefs)) continue;

    const res = await createNotification({
      ownerId,
      category,
      title: ins.title,
      message: ins.description,
      priority,
      sourceType: ins.source,
      sourceId: ins.id,
      relatedUrl,
      expiresAt: ins.expiresAt ?? new Date(now.getTime() + 48 * 3600_000),
      deduplicationKey: `notif:insight:${ins.dedupKey}`,
      groupKey: `group:${category}`,
    });
    if (res.created) createdCount++;
  }

  for (const b of briefingRows) {
    const category: NotificationCategory =
      b.briefingType === "weekly_review"
        ? "weekly_review"
        : b.briefingType === "daily_recap"
          ? "daily_recap"
          : "daily_briefing";

    if (!isCategoryEnabledByPrefs(category, prefs)) continue;

    const res = await createNotification({
      ownerId,
      category,
      title: `${b.briefingType.replace(/_/g, " ")} ready`,
      message: b.headline,
      priority: "medium",
      sourceType: "briefing",
      sourceId: b.id,
      relatedUrl: "/briefings",
      expiresAt: new Date(now.getTime() + 24 * 3600_000),
      deduplicationKey: `notif:briefing:${b.idempotencyKey}`,
      groupKey: "group:briefings",
    });
    if (res.created) createdCount++;
  }

  for (const rec of recRows) {
    if (rec.priority !== "critical" && rec.priority !== "high") continue;
    if (!isCategoryEnabledByPrefs("recommendation", prefs)) continue;

    const res = await createNotification({
      ownerId,
      category: "recommendation",
      title: rec.title,
      message: rec.description,
      priority: isNotificationPriority(rec.priority) ? rec.priority : "high",
      sourceType: "recommendation",
      sourceId: rec.id,
      relatedUrl: "/recommendations",
      expiresAt: rec.expiresAt ?? new Date(now.getTime() + 24 * 3600_000),
      deduplicationKey: `notif:rec:${rec.deduplicationKey}`,
      groupKey: "group:recommendations",
    });
    if (res.created) createdCount++;
  }

  return { createdCount };
}

async function getNonUrgentPushCountToday(
  ownerId: string,
  timeZone: string
): Promise<number> {
  const localDate = getLocalTimeParts(new Date(), timeZone).dateKey;
  const startOfDay =
    timeZone === "Asia/Jakarta"
      ? new Date(`${localDate}T00:00:00+07:00`)
      : new Date(`${localDate}T00:00:00Z`);

  const [row] = await db
    .select({ count: sql<number>`count(*)::int` })
    .from(notificationDeliveries)
    .innerJoin(
      notifications,
      eq(notificationDeliveries.notificationId, notifications.id)
    )
    .where(
      and(
        eq(notificationDeliveries.ownerId, ownerId),
        eq(notificationDeliveries.channel, "web_push"),
        eq(notificationDeliveries.status, "accepted_by_provider"),
        ne(notifications.priority, "critical"),
        gte(notificationDeliveries.createdAt, startOfDay)
      )
    );

  return row?.count ?? 0;
}

export async function processNotificationQueue(ownerId: string): Promise<{
  collected: number;
  processed: number;
  acceptedByProvider: number;
  suppressed: number;
  failed: number;
}> {
  const now = new Date();
  const collected = await collectPendingNotificationsFromSources(ownerId);
  const prefs = await ensureNotificationPreferences(ownerId);
  const vapid = getVapidConfigStatus();

  const pendingRows = await db
    .select()
    .from(notifications)
    .where(
      and(
        eq(notifications.ownerId, ownerId),
        eq(notifications.deliveryStatus, "pending")
      )
    )
    .orderBy(desc(notifications.createdAt))
    .limit(20);

  const activeSubs = vapid.ready
    ? await db
        .select()
        .from(pushSubscriptions)
        .where(
          and(
            eq(pushSubscriptions.ownerId, ownerId),
            eq(pushSubscriptions.status, "active")
          )
        )
    : [];

  let nonUrgentSent = await getNonUrgentPushCountToday(ownerId, prefs.timezone);
  let acceptedByProvider = 0;
  let suppressed = 0;
  let failed = 0;

  for (const notif of pendingRows) {
    const category: NotificationCategory = isNotificationCategory(notif.category)
      ? notif.category
      : "system_alert";
    const priority: NotificationPriority = isNotificationPriority(notif.priority)
      ? notif.priority
      : "medium";
    const minPriority: NotificationPriority = isNotificationPriority(
      prefs.minPushPriority
    )
      ? prefs.minPushPriority
      : "high";

    const policy = evaluatePushDeliveryPolicy({
      now,
      category,
      priority,
      expiresAt: notif.expiresAt,
      nonUrgentPushSentToday: nonUrgentSent,
      prefs: {
        webPushEnabled: prefs.webPushEnabled && vapid.ready,
        timezone: prefs.timezone,
        quietHoursStart: prefs.quietHoursStart,
        quietHoursEnd: prefs.quietHoursEnd,
        minPushPriority: minPriority,
        maxNonUrgentPushPerDay: prefs.maxNonUrgentPushPerDay,
        disabledCategories: prefs.disabledCategories,
        dailyBriefingEnabled: prefs.dailyBriefingEnabled,
        deadlineRemindersEnabled: prefs.deadlineRemindersEnabled,
        calendarRemindersEnabled: prefs.calendarRemindersEnabled,
        recommendationNotificationsEnabled:
          prefs.recommendationNotificationsEnabled,
        systemAlertsEnabled: prefs.systemAlertsEnabled,
      },
    });

    if (!policy.allowPush) {
      const nextStatus =
        policy.reason === "expired"
          ? "expired"
          : policy.reason === "quiet_hours" || policy.reason === "daily_limit"
            ? "suppressed"
            : "sent"; // Delivered to in-app inbox only

      console.info(
        "[notification.push]",
        JSON.stringify({
          notificationId: notif.id,
          category,
          priority,
          eligible: false,
          suppressionReason: policy.reason,
          deliveryStatus: nextStatus,
        })
      );

      await db
        .update(notifications)
        .set({ deliveryStatus: nextStatus, updatedAt: now })
        .where(eq(notifications.id, notif.id));

      if (policy.reason === "quiet_hours" || policy.reason === "daily_limit") {
        suppressed++;
      }
      continue;
    }

    if (activeSubs.length === 0) {
      console.info(
        "[notification.push]",
        JSON.stringify({
          notificationId: notif.id,
          category,
          priority,
          eligible: true,
          pushSubscriptionCount: 0,
          pushAttemptCount: 0,
          providerStatus: "no_active_subscription",
        })
      );
      await db
        .update(notifications)
        .set({ deliveryStatus: "sent", updatedAt: now })
        .where(eq(notifications.id, notif.id));
      continue;
    }

    let anyAccepted = false;
    let attemptCount = 0;
    for (const sub of activeSubs) {
      const idempotencyKey = `push:${notif.id}:${sub.id}`;
      const [deliveryRow] = await db
        .insert(notificationDeliveries)
        .values({
          ownerId,
          notificationId: notif.id,
          subscriptionId: sub.id,
          channel: "web_push",
          status: "queued",
          attemptCount: 1,
          idempotencyKey,
        })
        .onConflictDoNothing()
        .returning();

      if (!deliveryRow) continue;
      attemptCount++;

      const sendRes = await sendWebPushPayload({
        subscription: sub,
        payload: {
          title: notif.title,
          body: notif.message,
          url: notif.relatedUrl,
          tag: `jawir-${notif.category}-${notif.id.slice(0, 8)}`,
        },
      });

      console.info(
        "[notification.push]",
        JSON.stringify({
          notificationId: notif.id,
          category,
          priority,
          pushSubscriptionCount: activeSubs.length,
          pushAttemptCount: attemptCount,
          providerStatus: sendRes.ok
            ? `accepted_${sendRes.statusCode}`
            : sendRes.errorCode,
          pushErrorReason: sendRes.ok ? null : sendRes.sanitizedError,
        })
      );

      if (sendRes.ok) {
        anyAccepted = true;
        acceptedByProvider++;
        await db
          .update(notificationDeliveries)
          .set({
            status: "accepted_by_provider",
            deliveredAt: now,
            updatedAt: now,
          })
          .where(eq(notificationDeliveries.id, deliveryRow.id));

        await db
          .update(pushSubscriptions)
          .set({ lastSuccessAt: now, failureCount: 0, lastError: null, updatedAt: now })
          .where(eq(pushSubscriptions.id, sub.id));
      } else {
        failed++;
        await db
          .update(notificationDeliveries)
          .set({
            status: sendRes.expired ? "expired" : "failed",
            errorCode: sendRes.errorCode,
            sanitizedError: sendRes.sanitizedError,
            nextRetryAt: sendRes.expired
              ? null
              : new Date(now.getTime() + 15 * 60_000),
            updatedAt: now,
          })
          .where(eq(notificationDeliveries.id, deliveryRow.id));

        await db
          .update(pushSubscriptions)
          .set({
            status: sendRes.expired ? "expired" : sub.status,
            failureCount: sub.failureCount + 1,
            lastError: sendRes.sanitizedError,
            updatedAt: now,
          })
          .where(eq(pushSubscriptions.id, sub.id));
      }
    }

    if (anyAccepted && priority !== "critical") {
      nonUrgentSent++;
    }

    await db
      .update(notifications)
      .set({ deliveryStatus: anyAccepted ? "sent" : "failed", updatedAt: now })
      .where(eq(notifications.id, notif.id));
  }

  return {
    collected: collected.createdCount,
    processed: pendingRows.length,
    acceptedByProvider,
    suppressed,
    failed,
  };
}

export async function retryFailedNotifications(
  ownerId: string
): Promise<{ retried: number; succeeded: number }> {
  const now = new Date();
  const dueRetries = await db
    .select()
    .from(notificationDeliveries)
    .where(
      and(
        eq(notificationDeliveries.ownerId, ownerId),
        eq(notificationDeliveries.status, "failed"),
        lt(notificationDeliveries.attemptCount, 3),
        lte(notificationDeliveries.nextRetryAt, now)
      )
    )
    .limit(10);

  let retried = 0;
  let succeeded = 0;

  for (const del of dueRetries) {
    if (!del.subscriptionId) continue;
    const [[notif], [sub]] = await Promise.all([
      db
        .select()
        .from(notifications)
        .where(eq(notifications.id, del.notificationId))
        .limit(1),
      db
        .select()
        .from(pushSubscriptions)
        .where(
          and(
            eq(pushSubscriptions.id, del.subscriptionId),
            eq(pushSubscriptions.status, "active")
          )
        )
        .limit(1),
    ]);

    if (!notif || !sub) continue;
    retried++;
    const sendRes = await sendWebPushPayload({
      subscription: sub,
      payload: {
        title: notif.title,
        body: notif.message,
        url: notif.relatedUrl,
        tag: notif.groupKey ?? `jarvis-${notif.category}`,
      },
    });

    if (sendRes.ok) {
      succeeded++;
      await db
        .update(notificationDeliveries)
        .set({
          status: "accepted_by_provider",
          attemptCount: del.attemptCount + 1,
          deliveredAt: now,
          nextRetryAt: null,
          updatedAt: now,
        })
        .where(eq(notificationDeliveries.id, del.id));
    } else {
      await db
        .update(notificationDeliveries)
        .set({
          status: sendRes.expired ? "expired" : "failed",
          attemptCount: del.attemptCount + 1,
          errorCode: sendRes.errorCode,
          sanitizedError: sendRes.sanitizedError,
          nextRetryAt: sendRes.expired
            ? null
            : new Date(now.getTime() + 30 * 60_000),
          updatedAt: now,
        })
        .where(eq(notificationDeliveries.id, del.id));
    }
  }

  return { retried, succeeded };
}

export async function cleanupExpiredSubscriptions(
  ownerId: string
): Promise<{ cleaned: number }> {
  const cutoff = new Date(Date.now() - 14 * 86400_000);
  const deleted = await db
    .delete(pushSubscriptions)
    .where(
      and(
        eq(pushSubscriptions.ownerId, ownerId),
        eq(pushSubscriptions.status, "expired"),
        lte(pushSubscriptions.updatedAt, cutoff)
      )
    )
    .returning({ id: pushSubscriptions.id });

  return { cleaned: deleted.length };
}

export async function cleanupExpiredNotifications(
  ownerId: string
): Promise<{ expiredCount: number }> {
  const now = new Date();
  const updated = await db
    .update(notifications)
    .set({ deliveryStatus: "expired", updatedAt: now })
    .where(
      and(
        eq(notifications.ownerId, ownerId),
        ne(notifications.deliveryStatus, "expired"),
        ne(notifications.deliveryStatus, "dismissed"),
        lte(notifications.expiresAt, now)
      )
    )
    .returning({ id: notifications.id });

  return { expiredCount: updated.length };
}

export async function getUnreadNotificationCount(
  ownerId: string
): Promise<number> {
  const [row] = await db
    .select({ count: sql<number>`count(*)::int` })
    .from(notifications)
    .where(
      and(
        eq(notifications.ownerId, ownerId),
        isNull(notifications.readAt),
        isNull(notifications.dismissedAt),
        ne(notifications.deliveryStatus, "expired")
      )
    );
  return row?.count ?? 0;
}

export async function sendTestPushToOwner(ownerId: string): Promise<{
  sent: number;
  failed: number;
  inAppCreated: boolean;
}> {
  const now = new Date();
  const { notification } = await createNotification({
    ownerId,
    category: "system_alert",
    title: "Uji Notifikasi JAWIR",
    message: "Notifikasi uji terverifikasi dari ruang kerja pemilik.",
    priority: "high",
    sourceType: "system",
    relatedUrl: "/notifications",
    deduplicationKey: `notif:test:${now.getTime()}`,
  });

  const vapid = getVapidConfigStatus();
  let sent = 0;
  let failed = 0;

  if (vapid.ready) {
    const subs = await db
      .select()
      .from(pushSubscriptions)
      .where(
        and(
          eq(pushSubscriptions.ownerId, ownerId),
          eq(pushSubscriptions.status, "active")
        )
      );

    for (const sub of subs) {
      const res = await sendWebPushPayload({
        subscription: sub,
        payload: {
          title: notification.title,
          body: notification.message,
          url: "/notifications",
          tag: "jarvis-test",
        },
      });
      if (res.ok) sent++;
      else failed++;
    }
  }

  await db
    .update(notifications)
    .set({ deliveryStatus: "sent", updatedAt: now })
    .where(eq(notifications.id, notification.id));

  await db.insert(activityLogs).values({
    ownerId,
    title: "Mengirim notifikasi uji",
    detail: `Dalam aplikasi dibuat · Web Push diterima oleh ${sent} langganan, ${failed} gagal.`,
    category: "automation",
    engine: "Notification Engine",
    status: "ok",
    aiCallsUsed: 0,
  });

  return { sent, failed, inAppCreated: true };
}
