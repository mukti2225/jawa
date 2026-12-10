"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import {
  approveCollaborationWorkflow,
  createCollaborationWorkflow,
  executeCollaborationWorkflow,
  updateCollaborationWorkflowStatus,
} from "@/core/collaboration/orchestrator";
import { COLLABORATION_SCENARIOS } from "@/core/collaboration/types";
import { requireOwnerForAction } from "@/lib/auth/owner";
import type { ActionResult } from "@/lib/workspace/validation";

const CreateWorkflowSchema = z.object({
  objective: z.string().min(6).max(400),
  scenarioOverride: z.enum(COLLABORATION_SCENARIOS).optional(),
  executionModeOverride: z.enum(["sequential", "parallel_bounded"]).optional(),
});

export async function createCollaborationWorkflowAction(input: {
  objective: string;
  scenarioOverride?: string;
  executionModeOverride?: "sequential" | "parallel_bounded";
}): Promise<ActionResult<{ workflowId: string; title: string }>> {
  try {
    const owner = await requireOwnerForAction();
    const parsed = CreateWorkflowSchema.safeParse({
      objective: input.objective,
      scenarioOverride: input.scenarioOverride || undefined,
      executionModeOverride: input.executionModeOverride,
    });
    if (!parsed.success) {
      return {
        ok: false,
        error: parsed.error.issues[0]?.message ?? "Tujuan kolaborasi tidak valid.",
      };
    }

    const res = await createCollaborationWorkflow({
      profile: owner.profile,
      objective: parsed.data.objective,
      scenarioOverride: parsed.data.scenarioOverride,
      executionModeOverride: parsed.data.executionModeOverride,
    });
    if (!res.ok) return { ok: false, error: res.error };

    revalidatePath("/assistant");
    revalidatePath("/activity");
    return {
      ok: true,
      data: { workflowId: res.workflow.id, title: res.workflow.title },
    };
  } catch (error) {
    return {
      ok: false,
      error:
        error instanceof Error ? error.message : "Gagal membuat rencana kolaborasi.",
    };
  }
}

export async function approveCollaborationWorkflowAction(input: {
  workflowId: string;
  approved: boolean;
}): Promise<ActionResult<{ status: string }>> {
  try {
    const owner = await requireOwnerForAction();
    const res = await approveCollaborationWorkflow({
      ownerId: owner.userId,
      workflowId: input.workflowId,
      approved: input.approved,
    });
    if (!res.ok) return { ok: false, error: res.error };

    revalidatePath("/assistant");
    return { ok: true, data: { status: res.status } };
  } catch (error) {
    return {
      ok: false,
      error:
        error instanceof Error ? error.message : "Gagal memperbarui persetujuan tim.",
    };
  }
}

export async function executeCollaborationWorkflowAction(
  workflowId: string
): Promise<ActionResult<{ status: string; aiCallsUsed: number }>> {
  try {
    const owner = await requireOwnerForAction();
    const res = await executeCollaborationWorkflow({
      profile: owner.profile,
      workflowId,
      trigger: "manual",
    });
    if (!res.ok) return { ok: false, error: res.error };

    revalidatePath("/assistant");
    revalidatePath("/activity");
    revalidatePath("/notifications");
    return {
      ok: true,
      data: { status: res.status, aiCallsUsed: res.aiCallsUsed },
    };
  } catch (error) {
    return {
      ok: false,
      error:
        error instanceof Error ? error.message : "Gagal menjalankan kolaborasi tim.",
    };
  }
}

export async function updateCollaborationStatusAction(input: {
  workflowId: string;
  status: "paused" | "cancelled" | "draft";
}): Promise<ActionResult> {
  try {
    const owner = await requireOwnerForAction();
    const res = await updateCollaborationWorkflowStatus({
      ownerId: owner.userId,
      workflowId: input.workflowId,
      status: input.status,
    });
    if (!res.ok) return { ok: false, error: res.error };

    revalidatePath("/assistant");
    return { ok: true, data: undefined };
  } catch (error) {
    return {
      ok: false,
      error:
        error instanceof Error ? error.message : "Gagal mengubah status workflow.",
    };
  }
}
