"use server";

import { revalidatePath } from "next/cache";
import { and, eq } from "drizzle-orm";
import { db } from "@/db";
import {
  actionProposals,
  activityLogs,
  backgroundJobs,
  profiles,
} from "@/db/schema";
import { requireOwnerForAction } from "@/lib/auth/owner";
import type { ActionResult } from "@/lib/workspace/validation";

export async function emergencyPauseJobsAction(
  paused: boolean
): Promise<ActionResult> {
  try {
    const owner = await requireOwnerForAction();
    const now = new Date();

    await db
      .update(backgroundJobs)
      .set({
        enabled: !paused,
        status: paused ? "paused" : "idle",
        updatedAt: now,
      })
      .where(eq(backgroundJobs.ownerId, owner.userId));

    await db.insert(activityLogs).values({
      ownerId: owner.userId,
      title: paused
        ? "Emergency pause: All background jobs paused"
        : "Resumed all background jobs",
      detail: "Enforced server-side across Scheduler and Job Dispatcher.",
      category: "automation",
      engine: "Safety Controls",
      status: paused ? "warning" : "ok",
      aiCallsUsed: 0,
    });

    revalidatePath("/settings");
    revalidatePath("/activity");
    return { ok: true, data: undefined };
  } catch (error) {
    return {
      ok: false,
      error:
        error instanceof Error
          ? error.message
          : "Failed to toggle background jobs.",
    };
  }
}

export async function emergencyPauseAiAction(
  paused: boolean
): Promise<ActionResult<{ newLimit: number }>> {
  try {
    const owner = await requireOwnerForAction();
    const newLimit = paused ? 0 : 20;

    await db
      .update(profiles)
      .set({
        aiDailyLimit: newLimit,
        updatedAt: new Date(),
      })
      .where(eq(profiles.id, owner.userId));

    await db.insert(activityLogs).values({
      ownerId: owner.userId,
      title: paused
        ? "Emergency pause: AI workflows disabled (limit = 0)"
        : "Resumed AI workflows (limit = 20/day)",
      detail: "Deterministic briefings, rules, and CRUD remain operational.",
      category: "update",
      engine: "Safety Controls",
      status: paused ? "warning" : "ok",
      aiCallsUsed: 0,
    });

    revalidatePath("/");
    revalidatePath("/assistant");
    revalidatePath("/settings");
    revalidatePath("/activity");
    return { ok: true, data: { newLimit } };
  } catch (error) {
    return {
      ok: false,
      error:
        error instanceof Error
          ? error.message
          : "Failed to update AI emergency limit.",
    };
  }
}

export async function cancelAllPendingProposalsAction(): Promise<
  ActionResult<{ cancelledCount: number }>
> {
  try {
    const owner = await requireOwnerForAction();
    const now = new Date();

    const cancelled = await db
      .update(actionProposals)
      .set({ status: "dismissed", updatedAt: now })
      .where(
        and(
          eq(actionProposals.ownerId, owner.userId),
          eq(actionProposals.status, "pending")
        )
      )
      .returning({ id: actionProposals.id });

    await db.insert(activityLogs).values({
      ownerId: owner.userId,
      title: `Cancelled ${cancelled.length} pending action proposal(s)`,
      detail: "Emergency proposal clear triggered by owner.",
      category: "update",
      engine: "Safety Controls",
      status: "ok",
      aiCallsUsed: 0,
    });

    revalidatePath("/");
    revalidatePath("/recommendations");
    revalidatePath("/settings");
    revalidatePath("/activity");
    return { ok: true, data: { cancelledCount: cancelled.length } };
  } catch (error) {
    return {
      ok: false,
      error:
        error instanceof Error
          ? error.message
          : "Failed to cancel pending proposals.",
    };
  }
}
