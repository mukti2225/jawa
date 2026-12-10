"use server";

import { revalidatePath } from "next/cache";
import { and, eq } from "drizzle-orm";
import { z } from "zod";
import { db } from "@/db";
import { activityLogs, agentDefinitions, type AgentRunRow } from "@/db/schema";
import {
  cancelAgentRun,
  resolveAgentApproval,
  startAgentRun,
} from "@/core/agent/orchestrator";
import {
  ensureAllAgentDefinitions,
  ensureDefaultAgentDefinition,
} from "@/core/agent/registry";
import { isAgentId, JAWIR_GENERAL_AGENT } from "@/core/agent/types";
import { requireOwnerForAction } from "@/lib/auth/owner";
import type { ActionResult } from "@/lib/workspace/validation";

const StartRunSchema = z.object({
  objective: z.string().min(4).max(300),
  manualAgentId: z.string().max(40).nullable().optional(),
});

const ResolveApprovalSchema = z.object({
  approvalId: z.string().uuid(),
  decision: z.enum(["approved", "rejected"]),
  expectedParamsHash: z.string().min(16),
});

const UpdateAgentSettingsSchema = z.object({
  enabled: z.boolean(),
  emergencyPaused: z.boolean(),
  dailyRunLimit: z.number().int().min(1).max(10),
  perRunAiLimit: z.number().int().min(0).max(6),
  maxSteps: z.number().int().min(1).max(5),
});

export async function startAgentRunAction(input: {
  objective: string;
  manualAgentId?: string | null;
}): Promise<ActionResult<AgentRunRow>> {
  try {
    const owner = await requireOwnerForAction();
    const parsed = StartRunSchema.safeParse(input);
    if (!parsed.success) {
      return {
        ok: false,
        error: parsed.error.issues[0]?.message ?? "Tujuan tidak valid.",
      };
    }

    const res = await startAgentRun({
      profile: owner.profile,
      objective: parsed.data.objective,
      manualAgentId: parsed.data.manualAgentId,
    });

    if (!res.ok) {
      return { ok: false, error: res.error };
    }

    revalidatePath("/assistant");
    revalidatePath("/activity");
    revalidatePath("/settings");
    return { ok: true, data: res.run };
  } catch (error) {
    return {
      ok: false,
      error:
        error instanceof Error ? error.message : "Failed to start agent run.",
    };
  }
}

export async function resolveAgentApprovalAction(input: {
  approvalId: string;
  decision: "approved" | "rejected";
  expectedParamsHash: string;
}): Promise<ActionResult<{ summary: string }>> {
  try {
    const owner = await requireOwnerForAction();
    const parsed = ResolveApprovalSchema.safeParse(input);
    if (!parsed.success) {
      return {
        ok: false,
        error: parsed.error.issues[0]?.message ?? "Invalid approval payload.",
      };
    }

    const res = await resolveAgentApproval({
      ownerId: owner.userId,
      approvalId: parsed.data.approvalId,
      decision: parsed.data.decision,
      expectedParamsHash: parsed.data.expectedParamsHash,
    });

    if (!res.ok) {
      return { ok: false, error: res.error };
    }

    revalidatePath("/assistant");
    revalidatePath("/projects");
    revalidatePath("/");
    revalidatePath("/activity");
    return { ok: true, data: { summary: res.summary } };
  } catch (error) {
    return {
      ok: false,
      error:
        error instanceof Error ? error.message : "Failed to resolve approval.",
    };
  }
}

export async function cancelAgentRunAction(
  runId: string
): Promise<ActionResult> {
  try {
    const owner = await requireOwnerForAction();
    const res = await cancelAgentRun({ ownerId: owner.userId, runId });
    if (!res.ok) return { ok: false, error: res.error };
    revalidatePath("/assistant");
    revalidatePath("/activity");
    return { ok: true, data: undefined };
  } catch (error) {
    return {
      ok: false,
      error:
        error instanceof Error ? error.message : "Failed to cancel agent run.",
    };
  }
}

export async function updateAgentSettingsAction(input: {
  enabled: boolean;
  emergencyPaused: boolean;
  dailyRunLimit: number;
  perRunAiLimit: number;
  maxSteps: number;
}): Promise<ActionResult> {
  try {
    const owner = await requireOwnerForAction();
    const parsed = UpdateAgentSettingsSchema.safeParse(input);
    if (!parsed.success) {
      return {
        ok: false,
        error: parsed.error.issues[0]?.message ?? "Invalid agent settings.",
      };
    }

    await ensureDefaultAgentDefinition(owner.userId);

    await db
      .update(agentDefinitions)
      .set({
        enabled: parsed.data.enabled,
        emergencyPaused: parsed.data.emergencyPaused,
        dailyRunLimit: parsed.data.dailyRunLimit,
        perRunAiLimit: parsed.data.perRunAiLimit,
        maxSteps: parsed.data.maxSteps,
        updatedAt: new Date(),
      })
      .where(
        and(
          eq(agentDefinitions.ownerId, owner.userId),
          eq(agentDefinitions.agentId, JAWIR_GENERAL_AGENT.agentId)
        )
      );

    await db.insert(activityLogs).values({
      ownerId: owner.userId,
      title: `Updated JAWIR General Agent settings`,
      detail: `Enabled: ${parsed.data.enabled} · Emergency pause: ${parsed.data.emergencyPaused} · Max ${parsed.data.dailyRunLimit} runs/day, ${parsed.data.maxSteps} steps`,
      category: "update",
      engine: "Agent Orchestrator",
      status: parsed.data.emergencyPaused ? "warning" : "ok",
      aiCallsUsed: 0,
    });

    revalidatePath("/assistant");
    revalidatePath("/settings");
    revalidatePath("/activity");
    return { ok: true, data: undefined };
  } catch (error) {
    return {
      ok: false,
      error:
        error instanceof Error
          ? error.message
          : "Gagal menyimpan pengaturan agen.",
    };
  }
}

export async function toggleSpecializedAgentAction(input: {
  agentId: string;
  enabled: boolean;
}): Promise<ActionResult> {
  try {
    const owner = await requireOwnerForAction();
    if (!isAgentId(input.agentId)) {
      return { ok: false, error: "ID agen tidak valid." };
    }
    await ensureAllAgentDefinitions(owner.userId);

    await db
      .update(agentDefinitions)
      .set({
        enabled: Boolean(input.enabled),
        updatedAt: new Date(),
      })
      .where(
        and(
          eq(agentDefinitions.ownerId, owner.userId),
          eq(agentDefinitions.agentId, input.agentId)
        )
      );

    await db.insert(activityLogs).values({
      ownerId: owner.userId,
      title: `${input.enabled ? "Mengaktifkan" : "Menonaktifkan"} agen ${input.agentId}`,
      detail: `Status aktif: ${input.enabled}`,
      category: "update",
      engine: "Agent Orchestrator",
      status: "ok",
      aiCallsUsed: 0,
    });

    revalidatePath("/assistant");
    revalidatePath("/settings");
    revalidatePath("/activity");
    return { ok: true, data: undefined };
  } catch (error) {
    return {
      ok: false,
      error:
        error instanceof Error ? error.message : "Gagal memperbarui status agen.",
    };
  }
}
