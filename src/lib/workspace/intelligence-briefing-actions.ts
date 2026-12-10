"use server";

import { revalidatePath } from "next/cache";
import { and, eq } from "drizzle-orm";
import { z } from "zod";
import { db } from "@/db";
import {
  activityLogs,
  briefingSchedules,
  type BriefingRow,
  type BriefingScheduleRow,
} from "@/db/schema";
import {
  ensureDefaultBriefingSchedules,
  generateBriefing,
} from "@/core/intelligence/engine";
import {
  BRIEFING_SPEC_MAP,
  isBriefingType,
} from "@/core/intelligence/types";
import { requireOwnerForAction } from "@/lib/auth/owner";
import type { ActionResult } from "@/lib/workspace/validation";

const GenerateBriefingSchema = z.object({
  briefingType: z.string().refine(isBriefingType, "Invalid briefing type."),
  forceRegenerate: z.boolean().optional(),
});

const UpdateScheduleSchema = z.object({
  briefingType: z.string().refine(isBriefingType, "Invalid briefing type."),
  enabled: z.boolean(),
  aiEnabled: z.boolean(),
  localTime: z
    .string()
    .regex(/^([01]\d|2[0-3]):[0-5]\d$/, "Time must be HH:MM (24-hour)."),
  dailyAiBudget: z.number().int().min(0).max(20),
});

export async function generateBriefingAction(input: {
  briefingType: string;
  forceRegenerate?: boolean;
}): Promise<
  ActionResult<{
    briefing: BriefingRow;
    reusedCache: boolean;
    aiCallsUsed: number;
  }>
> {
  try {
    const owner = await requireOwnerForAction();
    const parsed = GenerateBriefingSchema.safeParse(input);
    if (!parsed.success) {
      return {
        ok: false,
        error: parsed.error.issues[0]?.message ?? "Invalid briefing request.",
      };
    }

    const result = await generateBriefing({
      profile: owner.profile,
      briefingType: parsed.data.briefingType,
      trigger: "manual",
      forceRegenerate: parsed.data.forceRegenerate ?? false,
    });

    revalidatePath("/");
    revalidatePath("/briefings");
    revalidatePath("/activity");
    revalidatePath("/settings");

    return {
      ok: true,
      data: result,
    };
  } catch (error) {
    return {
      ok: false,
      error:
        error instanceof Error
          ? error.message
          : "Failed to generate briefing.",
    };
  }
}

export async function updateBriefingScheduleAction(input: {
  briefingType: string;
  enabled: boolean;
  aiEnabled: boolean;
  localTime: string;
  dailyAiBudget: number;
}): Promise<ActionResult<BriefingScheduleRow>> {
  try {
    const owner = await requireOwnerForAction();
    const parsed = UpdateScheduleSchema.safeParse(input);
    if (!parsed.success) {
      return {
        ok: false,
        error: parsed.error.issues[0]?.message ?? "Invalid schedule settings.",
      };
    }

    await ensureDefaultBriefingSchedules(owner.userId);

    const [updated] = await db
      .update(briefingSchedules)
      .set({
        enabled: parsed.data.enabled,
        aiEnabled: parsed.data.aiEnabled,
        localTime: parsed.data.localTime,
        dailyAiBudget: parsed.data.dailyAiBudget,
        updatedAt: new Date(),
      })
      .where(
        and(
          eq(briefingSchedules.ownerId, owner.userId),
          eq(briefingSchedules.briefingType, parsed.data.briefingType)
        )
      )
      .returning();

    if (!updated) {
      return { ok: false, error: "Briefing schedule not found." };
    }

    const spec = BRIEFING_SPEC_MAP.get(parsed.data.briefingType);
    await db.insert(activityLogs).values({
      ownerId: owner.userId,
      title: `Updated ${spec?.label ?? parsed.data.briefingType} schedule`,
      detail: `${updated.enabled ? "Enabled" : "Paused"} at ${updated.localTime} ${owner.profile.timezone} · AI ${updated.aiEnabled ? "enabled" : "deterministic only"} (budget ${updated.dailyAiBudget}/day)`,
      category: "update",
      engine: "Daily Intelligence",
      status: "ok",
      aiCallsUsed: 0,
    });

    revalidatePath("/");
    revalidatePath("/briefings");
    revalidatePath("/settings");
    revalidatePath("/activity");

    return { ok: true, data: updated };
  } catch (error) {
    return {
      ok: false,
      error:
        error instanceof Error
          ? error.message
          : "Failed to update briefing schedule.",
    };
  }
}
