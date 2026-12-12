import { NextRequest, NextResponse } from "next/server";

export const maxDuration = 30;
import { asc, eq } from "drizzle-orm";
import { z } from "zod";
import { db } from "@/db";
import { profiles, type ProfileRow } from "@/db/schema";
import {
  isSchedulerEnabled,
  verifyCronSecret,
} from "@/core/jobs/cron-auth";
import {
  dispatchDueJobs,
  getLastDispatchTime,
} from "@/core/jobs/dispatcher";

const DispatchBodySchema = z
  .object({
    maxJobs: z.number().int().min(1).max(22).optional(),
  })
  .strict()
  .optional();

async function resolveTrustedOwner(): Promise<ProfileRow | null> {
  const configuredEmail = process.env.OWNER_EMAIL?.trim().toLowerCase();
  if (configuredEmail) {
    const [owner] = await db
      .select()
      .from(profiles)
      .where(eq(profiles.email, configuredEmail))
      .limit(1);
    return owner ?? null;
  }

  const rows = await db
    .select()
    .from(profiles)
    .orderBy(asc(profiles.createdAt))
    .limit(2);

  if (rows.length !== 1) {
    return null;
  }
  return rows[0];
}

export async function POST(request: NextRequest) {
  const reqStartedMs = Date.now();
  if (!isSchedulerEnabled()) {
    return NextResponse.json(
      { error: "Scheduler is disabled." },
      { status: 503 }
    );
  }

  if (!verifyCronSecret(request.headers.get("authorization"))) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  let maxJobs: number | undefined;
  const contentLength = request.headers.get("content-length");
  if (contentLength && Number.parseInt(contentLength, 10) > 0) {
    try {
      const rawBody = await request.json();
      const parsed = DispatchBodySchema.safeParse(rawBody);
      if (!parsed.success) {
        return NextResponse.json(
          { error: "Invalid request payload." },
          { status: 400 }
        );
      }
      maxJobs = parsed.data?.maxJobs;
    } catch {
      return NextResponse.json(
        { error: "Malformed JSON body." },
        { status: 400 }
      );
    }
  }

  const owner = await resolveTrustedOwner();
  if (!owner) {
    return NextResponse.json(
      { error: "Authorized owner profile not found." },
      { status: 403 }
    );
  }

  // Rate limit scheduled bursts to at most once every 30 seconds
  const lastDispatch = await getLastDispatchTime(owner.id);
  if (lastDispatch && Date.now() - lastDispatch.getTime() < 30_000) {
    return NextResponse.json(
      { error: "Rate limit: scheduler dispatch called too frequently." },
      { status: 429 }
    );
  }

  const authMs = Date.now() - reqStartedMs;

  try {
    const summary = await dispatchDueJobs({
      ownerId: owner.id,
      timezone: owner.timezone,
      aiDailyLimit: owner.aiDailyLimit,
      trigger: "scheduler",
      maxJobs,
      maxWindowMs: 12_000,
    });

    if (summary.status === "locked") {
      return NextResponse.json(
        { status: "locked", message: "Concurrent dispatch already running." },
        { status: 409 }
      );
    }

    const totalMs = Date.now() - reqStartedMs;
    const payload = {
      status: summary.status,
      dueCount: summary.dueCount,
      executedCount: summary.executed.length,
      deferredCount: summary.deferredCount,
      failedCount: summary.failedCount,
      aiCallsUsed: summary.aiCallsUsed,
      durationMs: summary.durationMs,
      timings: {
        authMs,
        ...summary.timings,
        totalMs,
      },
      jobs: summary.executed.map((item) => ({
        jobId: item.jobId,
        status: item.status,
        durationMs: item.durationMs,
        aiCallsUsed: item.aiCallsUsed,
      })),
    };

    console.info("[cron.dispatch]", JSON.stringify(payload));

    return NextResponse.json(payload, {
      status: summary.status === "failed" ? 500 : 200,
    });
  } catch {
    return NextResponse.json(
      { error: "Scheduler dispatch failed." },
      { status: 500 }
    );
  }
}

function methodNotAllowed() {
  return NextResponse.json(
    { error: "Method not allowed. Use POST." },
    { status: 405, headers: { Allow: "POST" } }
  );
}

export async function GET() {
  return methodNotAllowed();
}

export async function PUT() {
  return methodNotAllowed();
}

export async function DELETE() {
  return methodNotAllowed();
}

export async function PATCH() {
  return methodNotAllowed();
}
