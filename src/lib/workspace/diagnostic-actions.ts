"use server";

import { revalidatePath } from "next/cache";
import { eq } from "drizzle-orm";
import { db } from "@/db";
import { notifications, pushSubscriptions } from "@/db/schema";
import {
  getVapidConfigStatus,
  sendWebPushPayload,
} from "@/core/notifications/web-push";
import { requireOwnerForAction } from "@/lib/auth/owner";

export interface TestPushResult {
  ok: boolean;
  notificationRecordCreated: boolean;
  pushSubscriptionsCount: number;
  pushServiceAcceptedCount: number;
  expiredRemovedCount: number;
  status:
    | "push_service_accepted"
    | "in_app_only_web_push_disabled"
    | "in_app_only_no_subscription"
    | "failed";
  message: string;
}

export async function sendTestNotificationAction(): Promise<TestPushResult> {
  try {
    const owner = await requireOwnerForAction();
    const vapid = getVapidConfigStatus();

    const dedupeKey = `test_push:${owner.userId}:${Date.now()}`;
    await db.insert(notifications).values({
      ownerId: owner.userId,
      category: "system",
      title: "Notifikasi Pengujian JAWIR",
      message:
        "Ini adalah notifikasi pengujian untuk memeriksa inbox dan pengiriman Web Push.",
      priority: "medium",
      sourceType: "system",
      relatedUrl: "/notifications",
      deliveryStatus: "sent",
      deduplicationKey: dedupeKey,
    });

    revalidatePath("/notifications");

    const subs = await db
      .select()
      .from(pushSubscriptions)
      .where(eq(pushSubscriptions.ownerId, owner.userId));

    if (!vapid.ready) {
      return {
        ok: true,
        notificationRecordCreated: true,
        pushSubscriptionsCount: subs.length,
        pushServiceAcceptedCount: 0,
        expiredRemovedCount: 0,
        status: "in_app_only_web_push_disabled",
        message:
          "Record notifikasi berhasil dibuat di inbox, tetapi Web Push belum aktif (WEB_PUSH_ENABLED=false atau VAPID belum lengkap).",
      };
    }

    if (subs.length === 0) {
      return {
        ok: true,
        notificationRecordCreated: true,
        pushSubscriptionsCount: 0,
        pushServiceAcceptedCount: 0,
        expiredRemovedCount: 0,
        status: "in_app_only_no_subscription",
        message:
          "Record notifikasi berhasil dibuat di inbox, tetapi belum ada Push Subscription terdaftar di browser ini.",
      };
    }

    let accepted = 0;
    let expiredRemoved = 0;
    let lastErr = "";

    for (const sub of subs) {
      const res = await sendWebPushPayload({
        subscription: {
          endpoint: sub.endpoint,
          p256dh: sub.p256dh,
          auth: sub.auth,
        },
        payload: {
          title: "JAWIR · Uji Notifikasi",
          body: "Pengujian pipeline Web Push berhasil diterima layanan push.",
          url: "/notifications",
          tag: "jawir-test-push",
        },
      });
      if (res.ok) {
        accepted += 1;
      } else {
        lastErr = res.sanitizedError;
        if (res.expired) {
          await db
            .delete(pushSubscriptions)
            .where(eq(pushSubscriptions.id, sub.id));
          expiredRemoved += 1;
        }
      }
    }

    if (accepted > 0) {
      return {
        ok: true,
        notificationRecordCreated: true,
        pushSubscriptionsCount: subs.length,
        pushServiceAcceptedCount: accepted,
        expiredRemovedCount: expiredRemoved,
        status: "push_service_accepted",
        message: `Record dibuat & layanan push menerima ${accepted}/${subs.length} permintaan (tampilan pada perangkat bergantung izin OS/browser).`,
      };
    }

    return {
      ok: false,
      notificationRecordCreated: true,
      pushSubscriptionsCount: subs.length,
      pushServiceAcceptedCount: 0,
      expiredRemovedCount: expiredRemoved,
      status: "failed",
      message: `Record dibuat, namun pengiriman Web Push gagal: ${lastErr || "galat layanan push"}.`,
    };
  } catch (err) {
    return {
      ok: false,
      notificationRecordCreated: false,
      pushSubscriptionsCount: 0,
      pushServiceAcceptedCount: 0,
      expiredRemovedCount: 0,
      status: "failed",
      message:
        err instanceof Error
          ? err.message
          : "Gagal menjalankan pengujian notifikasi.",
    };
  }
}
