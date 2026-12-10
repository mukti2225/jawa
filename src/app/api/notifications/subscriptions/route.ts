import { NextResponse } from "next/server";
import { and, eq } from "drizzle-orm";
import { z } from "zod";
import { db } from "@/db";
import { activityLogs, pushSubscriptions } from "@/db/schema";
import { validatePushEndpointUrl } from "@/core/notifications/policy";
import { getOwnerContext } from "@/lib/auth/owner";

const SubscribeBodySchema = z.object({
  endpoint: z.string().min(12).max(2000),
  keys: z.object({
    p256dh: z.string().min(10).max(512),
    auth: z.string().min(8).max(256),
  }),
  deviceLabel: z.string().max(100).optional(),
});

const UnsubscribeBodySchema = z.object({
  endpoint: z.string().min(12).max(2000),
});

export async function POST(request: Request) {
  const owner = await getOwnerContext();
  if (!owner) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Invalid JSON body" }, { status: 400 });
  }

  const parsed = SubscribeBodySchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message ?? "Invalid subscription payload" },
      { status: 400 }
    );
  }

  const endpointCheck = validatePushEndpointUrl(parsed.data.endpoint);
  if (!endpointCheck.ok) {
    return NextResponse.json({ error: endpointCheck.error }, { status: 400 });
  }

  const now = new Date();
  const userAgent = request.headers.get("user-agent")?.slice(0, 240) ?? "";
  const deviceLabel =
    parsed.data.deviceLabel?.trim() ||
    (userAgent.includes("Mobile") ? "Mobile Browser" : "Desktop Browser");

  const [sub] = await db
    .insert(pushSubscriptions)
    .values({
      ownerId: owner.userId,
      endpoint: parsed.data.endpoint,
      p256dh: parsed.data.keys.p256dh,
      auth: parsed.data.keys.auth,
      deviceLabel,
      userAgent,
      status: "active",
      failureCount: 0,
      lastError: null,
      createdAt: now,
      updatedAt: now,
    })
    .onConflictDoUpdate({
      target: [pushSubscriptions.ownerId, pushSubscriptions.endpoint],
      set: {
        p256dh: parsed.data.keys.p256dh,
        auth: parsed.data.keys.auth,
        deviceLabel,
        userAgent,
        status: "active",
        failureCount: 0,
        lastError: null,
        updatedAt: now,
      },
    })
    .returning({
      id: pushSubscriptions.id,
      deviceLabel: pushSubscriptions.deviceLabel,
      status: pushSubscriptions.status,
    });

  await db.insert(activityLogs).values({
    ownerId: owner.userId,
    title: `Registered Web Push device: ${deviceLabel}`,
    detail: `Push endpoint host: ${endpointCheck.url.hostname}`,
    category: "automation",
    engine: "Notification Engine",
    status: "ok",
    aiCallsUsed: 0,
  });

  return NextResponse.json({ ok: true, subscription: sub }, { status: 200 });
}

export async function DELETE(request: Request) {
  const owner = await getOwnerContext();
  if (!owner) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Invalid JSON body" }, { status: 400 });
  }

  const parsed = UnsubscribeBodySchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: "Invalid endpoint" }, { status: 400 });
  }

  await db
    .delete(pushSubscriptions)
    .where(
      and(
        eq(pushSubscriptions.ownerId, owner.userId),
        eq(pushSubscriptions.endpoint, parsed.data.endpoint)
      )
    );

  return NextResponse.json({ ok: true }, { status: 200 });
}
