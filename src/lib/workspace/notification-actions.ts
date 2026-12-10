"use server";

import { revalidatePath } from "next/cache";
import { and, eq, isNull } from "drizzle-orm";
import { z } from "zod";
import { db } from "@/db";
import {
  activityLogs,
  notificationPreferences,
  notifications,
  pushSubscriptions,
} from "@/db/schema";
import {
  ensureNotificationPreferences,
  processNotificationQueue,
  sendTestPushToOwner,
} from "@/core/notifications/engine";
import {
  isNotificationCategory,
  isNotificationPriority,
} from "@/core/notifications/types";
import { requireOwnerForAction } from "@/lib/auth/owner";
import { isValidUuid, type ActionResult } from "@/lib/workspace/validation";

const UpdatePrefsSchema = z.object({
  inAppEnabled: z.boolean(),
  webPushEnabled: z.boolean(),
  timezone: z.string().min(2).max(64),
  quietHoursStart: z
    .string()
    .regex(/^([01]\d|2[0-3]):[0-5]\d$/, "Quiet start must be HH:MM."),
  quietHoursEnd: z
    .string()
    .regex(/^([01]\d|2[0-3]):[0-5]\d$/, "Quiet end must be HH:MM."),
  minPushPriority: z.string().refine(isNotificationPriority),
  maxNonUrgentPushPerDay: z.number().int().min(0).max(50),
  disabledCategories: z.array(z.string().refine(isNotificationCategory)),
  dailyBriefingEnabled: z.boolean(),
  deadlineRemindersEnabled: z.boolean(),
  calendarRemindersEnabled: z.boolean(),
  recommendationNotificationsEnabled: z.boolean(),
  systemAlertsEnabled: z.boolean(),
});

export async function syncNotificationsAction(): Promise<
  ActionResult<{ collected: number; processed: number }>
> {
  try {
    const owner = await requireOwnerForAction();
    const res = await processNotificationQueue(owner.userId);
    revalidatePath("/");
    revalidatePath("/notifications");
    return {
      ok: true,
      data: { collected: res.collected, processed: res.processed },
    };
  } catch (error) {
    return {
      ok: false,
      error:
        error instanceof Error
          ? error.message
          : "Failed to process notification queue.",
    };
  }
}

export async function markNotificationReadAction(
  notificationId: string
): Promise<ActionResult> {
  try {
    const owner = await requireOwnerForAction();
    if (!isValidUuid(notificationId)) {
      return { ok: false, error: "Invalid notification ID." };
    }
    const now = new Date();
    await db
      .update(notifications)
      .set({ readAt: now, updatedAt: now })
      .where(
        and(
          eq(notifications.id, notificationId),
          eq(notifications.ownerId, owner.userId)
        )
      );
    revalidatePath("/");
    revalidatePath("/notifications");
    return { ok: true, data: undefined };
  } catch (error) {
    return {
      ok: false,
      error:
        error instanceof Error ? error.message : "Failed to mark read.",
    };
  }
}

export async function markAllNotificationsReadAction(): Promise<ActionResult> {
  try {
    const owner = await requireOwnerForAction();
    const now = new Date();
    await db
      .update(notifications)
      .set({ readAt: now, updatedAt: now })
      .where(
        and(
          eq(notifications.ownerId, owner.userId),
          isNull(notifications.readAt)
        )
      );
    revalidatePath("/");
    revalidatePath("/notifications");
    return { ok: true, data: undefined };
  } catch (error) {
    return {
      ok: false,
      error:
        error instanceof Error ? error.message : "Failed to mark all read.",
    };
  }
}

export async function dismissNotificationAction(
  notificationId: string
): Promise<ActionResult> {
  try {
    const owner = await requireOwnerForAction();
    if (!isValidUuid(notificationId)) {
      return { ok: false, error: "Invalid notification ID." };
    }
    const now = new Date();
    await db
      .update(notifications)
      .set({
        dismissedAt: now,
        deliveryStatus: "dismissed",
        updatedAt: now,
      })
      .where(
        and(
          eq(notifications.id, notificationId),
          eq(notifications.ownerId, owner.userId)
        )
      );
    revalidatePath("/");
    revalidatePath("/notifications");
    return { ok: true, data: undefined };
  } catch (error) {
    return {
      ok: false,
      error:
        error instanceof Error ? error.message : "Failed to dismiss.",
    };
  }
}

export async function removePushSubscriptionAction(
  subscriptionId: string
): Promise<ActionResult> {
  try {
    const owner = await requireOwnerForAction();
    if (!isValidUuid(subscriptionId)) {
      return { ok: false, error: "Invalid subscription ID." };
    }
    await db
      .delete(pushSubscriptions)
      .where(
        and(
          eq(pushSubscriptions.id, subscriptionId),
          eq(pushSubscriptions.ownerId, owner.userId)
        )
      );
    revalidatePath("/settings");
    return { ok: true, data: undefined };
  } catch (error) {
    return {
      ok: false,
      error:
        error instanceof Error
          ? error.message
          : "Failed to remove device subscription.",
    };
  }
}

export async function sendTestNotificationAction(): Promise<
  ActionResult<{ sent: number; failed: number }>
> {
  try {
    const owner = await requireOwnerForAction();
    const res = await sendTestPushToOwner(owner.userId);
    revalidatePath("/");
    revalidatePath("/notifications");
    revalidatePath("/settings");
    revalidatePath("/activity");
    return { ok: true, data: { sent: res.sent, failed: res.failed } };
  } catch (error) {
    return {
      ok: false,
      error:
        error instanceof Error
          ? error.message
          : "Failed to send test notification.",
    };
  }
}

export async function updateNotificationPreferencesAction(input: {
  inAppEnabled: boolean;
  webPushEnabled: boolean;
  timezone: string;
  quietHoursStart: string;
  quietHoursEnd: string;
  minPushPriority: string;
  maxNonUrgentPushPerDay: number;
  disabledCategories: string[];
  dailyBriefingEnabled: boolean;
  deadlineRemindersEnabled: boolean;
  calendarRemindersEnabled: boolean;
  recommendationNotificationsEnabled: boolean;
  systemAlertsEnabled: boolean;
}): Promise<ActionResult> {
  try {
    const owner = await requireOwnerForAction();
    const parsed = UpdatePrefsSchema.safeParse(input);
    if (!parsed.success) {
      return {
        ok: false,
        error: parsed.error.issues[0]?.message ?? "Invalid preferences.",
      };
    }

    await ensureNotificationPreferences(owner.userId, owner.profile.timezone);

    await db
      .update(notificationPreferences)
      .set({
        inAppEnabled: parsed.data.inAppEnabled,
        webPushEnabled: parsed.data.webPushEnabled,
        timezone: parsed.data.timezone,
        quietHoursStart: parsed.data.quietHoursStart,
        quietHoursEnd: parsed.data.quietHoursEnd,
        minPushPriority: parsed.data.minPushPriority,
        maxNonUrgentPushPerDay: parsed.data.maxNonUrgentPushPerDay,
        disabledCategories: parsed.data.disabledCategories,
        dailyBriefingEnabled: parsed.data.dailyBriefingEnabled,
        deadlineRemindersEnabled: parsed.data.deadlineRemindersEnabled,
        calendarRemindersEnabled: parsed.data.calendarRemindersEnabled,
        recommendationNotificationsEnabled:
          parsed.data.recommendationNotificationsEnabled,
        systemAlertsEnabled: parsed.data.systemAlertsEnabled,
        updatedAt: new Date(),
      })
      .where(eq(notificationPreferences.ownerId, owner.userId));

    await db.insert(activityLogs).values({
      ownerId: owner.userId,
      title: "Updated notification preferences",
      detail: `Quiet hours ${parsed.data.quietHoursStart}–${parsed.data.quietHoursEnd} ${parsed.data.timezone} · Push ${parsed.data.webPushEnabled ? "enabled" : "off"}`,
      category: "update",
      engine: "Notification Engine",
      status: "ok",
      aiCallsUsed: 0,
    });

    revalidatePath("/settings");
    revalidatePath("/notifications");
    revalidatePath("/activity");
    return { ok: true, data: undefined };
  } catch (error) {
    return {
      ok: false,
      error:
        error instanceof Error
          ? error.message
          : "Failed to save notification preferences.",
    };
  }
}
