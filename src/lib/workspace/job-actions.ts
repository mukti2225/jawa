"use server";

import { revalidatePath } from "next/cache";
import { and, eq } from "drizzle-orm";
import { db } from "@/db";
import { activityLogs, backgroundJobs } from "@/db/schema";
import {
  computeNextRunAt,
  dispatchDueJobs,
  ensureDefaultJobs,
  runSingleJobNow,
  type DispatchSummary,
  type ExecutedJobOutcome,
} from "@/core/jobs/dispatcher";
import { requireOwnerForAction } from "@/lib/auth/owner";
import type { ActionResult } from "@/lib/workspace/validation";

export async function toggleJobAction(input: {
  jobId: string;
  enabled: boolean;
}): Promise<ActionResult> {
  try {
    const owner = await requireOwnerForAction();
    await ensureDefaultJobs(owner.userId);

    const [updated] = await db
      .update(backgroundJobs)
      .set({
        enabled: Boolean(input.enabled),
        status: input.enabled ? "idle" : "paused",
        updatedAt: new Date(),
      })
      .where(
        and(
          eq(backgroundJobs.ownerId, owner.userId),
          eq(backgroundJobs.jobId, input.jobId)
        )
      )
      .returning({ name: backgroundJobs.name });

    if (!updated) {
      return { ok: false, error: "Background job not found." };
    }

    await db.insert(activityLogs).values({
      ownerId: owner.userId,
      title: `${input.enabled ? "Resumed" : "Paused"} job "${updated.name}"`,
      detail: input.jobId,
      category: "update",
      engine: "Scheduler",
      status: "ok",
      aiCallsUsed: 0,
    });

    revalidatePath("/settings");
    revalidatePath("/activity");
    return { ok: true, data: undefined };
  } catch (error) {
    return {
      ok: false,
      error: error instanceof Error ? error.message : "Unable to update job.",
    };
  }
}

export async function updateJobIntervalAction(input: {
  jobId: string;
  intervalMinutes: number;
}): Promise<ActionResult> {
  try {
    const owner = await requireOwnerForAction();
    if (
      !Number.isFinite(input.intervalMinutes) ||
      input.intervalMinutes < 5 ||
      input.intervalMinutes > 10080
    ) {
      return {
        ok: false,
        error: "Interval must be between 5 and 10080 minutes.",
      };
    }

    const minutes = Math.round(input.intervalMinutes);
    const now = new Date();
    const [updated] = await db
      .update(backgroundJobs)
      .set({
        intervalMinutes: minutes,
        nextRunAt: computeNextRunAt(now, minutes),
        updatedAt: now,
      })
      .where(
        and(
          eq(backgroundJobs.ownerId, owner.userId),
          eq(backgroundJobs.jobId, input.jobId)
        )
      )
      .returning({ name: backgroundJobs.name });

    if (!updated) {
      return { ok: false, error: "Background job not found." };
    }

    await db.insert(activityLogs).values({
      ownerId: owner.userId,
      title: `Updated interval for "${updated.name}"`,
      detail: `Every ${minutes} minutes`,
      category: "update",
      engine: "Scheduler",
      status: "ok",
      aiCallsUsed: 0,
    });

    revalidatePath("/settings");
    return { ok: true, data: undefined };
  } catch (error) {
    return {
      ok: false,
      error:
        error instanceof Error
          ? error.message
          : "Unable to update job interval.",
    };
  }
}

export async function runJobNowAction(input: {
  jobId: string;
}): Promise<ActionResult<ExecutedJobOutcome>> {
  try {
    const owner = await requireOwnerForAction();
    const outcome = await runSingleJobNow({
      ownerId: owner.userId,
      jobId: input.jobId,
      timezone: owner.profile.timezone,
      aiDailyLimit: owner.profile.aiDailyLimit,
    });

    revalidatePath("/settings");
    revalidatePath("/activity");
    revalidatePath("/");
    return { ok: true, data: outcome };
  } catch (error) {
    return {
      ok: false,
      error: error instanceof Error ? error.message : "Unable to run job.",
    };
  }
}

export async function dispatchDueJobsManualAction(): Promise<
  ActionResult<DispatchSummary>
> {
  try {
    const owner = await requireOwnerForAction();
    const summary = await dispatchDueJobs({
      ownerId: owner.userId,
      timezone: owner.profile.timezone,
      aiDailyLimit: owner.profile.aiDailyLimit,
      trigger: "manual",
      maxJobs: 22,
      maxWindowMs: 20_000,
    });

    revalidatePath("/settings");
    revalidatePath("/activity");
    revalidatePath("/");
    return { ok: true, data: summary };
  } catch (error) {
    return {
      ok: false,
      error:
        error instanceof Error ? error.message : "Unable to dispatch jobs.",
    };
  }
}
