"use server";

import { revalidatePath } from "next/cache";
import { and, eq } from "drizzle-orm";
import { z } from "zod";
import { db } from "@/db";
import { goalDeliverables } from "@/db/schema";
import {
  approveGoalPlan,
  configureGoalExecutionPolicy,
  createGoalWithDecomposedPlan,
  executeNextGoalWorkItem,
  removeGoalWorkItem,
  revokeScheduledGoalAuthorization,
  updateGoalLifecycleStatus,
} from "@/core/goals/executor";
import { GOAL_EXECUTION_POLICY_MODES } from "@/core/goals/types";
import { requireOwnerForAction } from "@/lib/auth/owner";
import type { ActionResult } from "@/lib/workspace/validation";

const CreateDecomposedGoalSchema = z.object({
  title: z.string().min(3).max(160),
  description: z.string().max(600).optional(),
  contextReason: z.string().max(400).optional(),
  priority: z.enum(["high", "medium", "low"]).optional(),
  targetDate: z.string().optional(),
  projectId: z.string().uuid().optional().or(z.literal("")),
  preferredAgentId: z.string().max(40).optional(),
});

export async function createDecomposedGoalAction(input: {
  title: string;
  description?: string;
  contextReason?: string;
  priority?: "high" | "medium" | "low";
  targetDate?: string;
  projectId?: string;
  preferredAgentId?: string;
}): Promise<
  ActionResult<{ goalId: string; milestonesCount: number; workItemsCount: number }>
> {
  try {
    const owner = await requireOwnerForAction();
    const parsed = CreateDecomposedGoalSchema.safeParse(input);
    if (!parsed.success) {
      return {
        ok: false,
        error: parsed.error.issues[0]?.message ?? "Data tujuan tidak valid.",
      };
    }

    const res = await createGoalWithDecomposedPlan({
      ownerId: owner.userId,
      title: parsed.data.title,
      description: parsed.data.description,
      contextReason: parsed.data.contextReason,
      priority: parsed.data.priority ?? "medium",
      targetDate: parsed.data.targetDate ? new Date(parsed.data.targetDate) : null,
      projectId: parsed.data.projectId || null,
      preferredAgentId: parsed.data.preferredAgentId || null,
    });

    revalidatePath("/recommendations");
    revalidatePath("/");
    revalidatePath("/activity");
    return {
      ok: true,
      data: {
        goalId: res.goal.id,
        milestonesCount: res.milestonesCount,
        workItemsCount: res.workItemsCount,
      },
    };
  } catch (error) {
    return {
      ok: false,
      error: error instanceof Error ? error.message : "Gagal membuat tujuan.",
    };
  }
}

export async function approveGoalPlanAction(input: {
  goalId: string;
  approved: boolean;
}): Promise<ActionResult<{ status: string }>> {
  try {
    const owner = await requireOwnerForAction();
    const res = await approveGoalPlan({
      ownerId: owner.userId,
      goalId: input.goalId,
      approved: input.approved,
    });
    if (!res.ok) return { ok: false, error: res.error };

    revalidatePath("/recommendations");
    revalidatePath("/");
    return { ok: true, data: { status: res.status } };
  } catch (error) {
    return {
      ok: false,
      error: error instanceof Error ? error.message : "Gagal memproses persetujuan rencana.",
    };
  }
}

export async function executeNextGoalWorkItemAction(
  goalId: string
): Promise<
  ActionResult<{
    workItemTitle: string;
    goalProgressPercent: number;
    aiCallsUsed: number;
  }>
> {
  try {
    const owner = await requireOwnerForAction();
    const res = await executeNextGoalWorkItem({
      profile: owner.profile,
      goalId,
      trigger: "manual",
    });
    if (!res.ok) return { ok: false, error: res.error };

    revalidatePath("/recommendations");
    revalidatePath("/");
    revalidatePath("/activity");
    revalidatePath("/notifications");
    return {
      ok: true,
      data: {
        workItemTitle: res.workItemTitle,
        goalProgressPercent: res.goalProgressPercent,
        aiCallsUsed: res.aiCallsUsed,
      },
    };
  } catch (error) {
    return {
      ok: false,
      error: error instanceof Error ? error.message : "Gagal menjalankan pekerjaan tujuan.",
    };
  }
}

export async function configureGoalPolicyAction(input: {
  goalId: string;
  mode: string;
  scheduledEnabled: boolean;
  expiresInDays?: number;
}): Promise<ActionResult> {
  try {
    const owner = await requireOwnerForAction();
    const modeParsed = z.enum(GOAL_EXECUTION_POLICY_MODES).safeParse(input.mode);
    if (!modeParsed.success) {
      return { ok: false, error: "Mode kebijakan eksekusi tidak valid." };
    }

    const res = await configureGoalExecutionPolicy({
      ownerId: owner.userId,
      goalId: input.goalId,
      mode: modeParsed.data,
      scheduledEnabled: input.scheduledEnabled,
      expiresInDays: input.expiresInDays,
    });
    if (!res.ok) return { ok: false, error: res.error };

    revalidatePath("/recommendations");
    return { ok: true, data: undefined };
  } catch (error) {
    return {
      ok: false,
      error: error instanceof Error ? error.message : "Gagal menyimpan kebijakan eksekusi.",
    };
  }
}

export async function revokeGoalScheduledAction(
  goalId: string
): Promise<ActionResult> {
  try {
    const owner = await requireOwnerForAction();
    const res = await revokeScheduledGoalAuthorization({
      ownerId: owner.userId,
      goalId,
    });
    if (!res.ok) return { ok: false, error: res.error };

    revalidatePath("/recommendations");
    return { ok: true, data: undefined };
  } catch (error) {
    return {
      ok: false,
      error: error instanceof Error ? error.message : "Gagal mencabut otorisasi terjadwal.",
    };
  }
}

export async function updateGoalLifecycleAction(input: {
  goalId: string;
  status: "active" | "paused" | "cancelled" | "archived";
}): Promise<ActionResult> {
  try {
    const owner = await requireOwnerForAction();
    const res = await updateGoalLifecycleStatus({
      ownerId: owner.userId,
      goalId: input.goalId,
      status: input.status,
    });
    if (!res.ok) return { ok: false, error: res.error };

    revalidatePath("/recommendations");
    revalidatePath("/");
    return { ok: true, data: undefined };
  } catch (error) {
    return {
      ok: false,
      error: error instanceof Error ? error.message : "Gagal mengubah status tujuan.",
    };
  }
}

export async function removeGoalWorkItemAction(input: {
  goalId: string;
  workItemId: string;
}): Promise<ActionResult> {
  try {
    const owner = await requireOwnerForAction();
    const res = await removeGoalWorkItem({
      ownerId: owner.userId,
      goalId: input.goalId,
      workItemId: input.workItemId,
    });
    if (!res.ok) return { ok: false, error: res.error };

    revalidatePath("/recommendations");
    return { ok: true, data: undefined };
  } catch (error) {
    return {
      ok: false,
      error: error instanceof Error ? error.message : "Gagal menghapus langkah pekerjaan.",
    };
  }
}

export async function reviewGoalDeliverableAction(input: {
  deliverableId: string;
  reviewStatus: "accepted" | "needs_revision";
}): Promise<ActionResult> {
  try {
    const owner = await requireOwnerForAction();
    await db
      .update(goalDeliverables)
      .set({ reviewStatus: input.reviewStatus, updatedAt: new Date() })
      .where(
        and(
          eq(goalDeliverables.id, input.deliverableId),
          eq(goalDeliverables.ownerId, owner.userId)
        )
      );

    revalidatePath("/recommendations");
    return { ok: true, data: undefined };
  } catch (error) {
    return {
      ok: false,
      error: error instanceof Error ? error.message : "Gagal memperbarui status deliverable.",
    };
  }
}
