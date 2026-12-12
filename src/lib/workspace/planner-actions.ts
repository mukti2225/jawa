"use server";

import { revalidatePath } from "next/cache";
import { requireOwnerForAction } from "@/lib/auth/owner";
import {
  applyApprovedPlanBlocks,
  generateOwnerDailyPlan,
  savePlannerPreferences,
  type ApplyPlanBatchResult,
  type ApprovedPlanBlockInput,
  type FullDailyPlanData,
} from "@/core/planner/service";
import type { PlannerPreferences } from "@/core/planner/daily-planner-pure";

export async function getDailyPlanAction(
  targetDateKey?: string
): Promise<{ ok: true; data: FullDailyPlanData } | { ok: false; error: string }> {
  try {
    const owner = await requireOwnerForAction();
    const data = await generateOwnerDailyPlan({
      ownerId: owner.userId,
      targetDateKey,
    });
    return { ok: true, data };
  } catch (err) {
    return {
      ok: false,
      error: err instanceof Error ? err.message : "Gagal memuat rencana harian.",
    };
  }
}

export async function applyDailyPlanAction(input: {
  blocks: ApprovedPlanBlockInput[];
}): Promise<{ ok: true; result: ApplyPlanBatchResult } | { ok: false; error: string }> {
  try {
    const owner = await requireOwnerForAction();
    if (!Array.isArray(input.blocks) || input.blocks.length === 0) {
      return {
        ok: false,
        error: "Pilih minimal satu blok tugas untuk diterapkan.",
      };
    }

    const result = await applyApprovedPlanBlocks({
      ownerId: owner.userId,
      blocks: input.blocks,
    });

    revalidatePath("/");
    revalidatePath("/planner");
    revalidatePath("/tasks");
    revalidatePath("/agenda");

    return { ok: true, result };
  } catch (err) {
    return {
      ok: false,
      error: err instanceof Error ? err.message : "Gagal menerapkan rencana harian.",
    };
  }
}

export async function savePlannerPreferencesAction(
  prefs: Partial<PlannerPreferences>
): Promise<{ ok: true; preferences: PlannerPreferences } | { ok: false; error: string }> {
  try {
    const owner = await requireOwnerForAction();
    const preferences = await savePlannerPreferences(owner.userId, prefs);
    revalidatePath("/planner");
    revalidatePath("/settings");
    return { ok: true, preferences };
  } catch (err) {
    return {
      ok: false,
      error: err instanceof Error ? err.message : "Gagal menyimpan preferensi planner.",
    };
  }
}
