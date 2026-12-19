"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { getJakartaDateKey, shiftJakartaDateKey } from "@/core/tasks/daily-tasks-pure";
import { requireOwnerForAction } from "@/lib/auth/owner";
import {
  applyApprovedPlanBlocks,
  generateOwnerDailyPlan,
  savePlannerPreferences,
  type ApplyPlanBatchResult,
  type ApprovedPlanBlockInput,
  type FullDailyPlanData,
} from "@/core/planner/service";
import type { PlannerPreferences, AdaptiveAdjustmentRecommendation } from "@/core/planner/daily-planner-pure";

const AdaptivePreviewSchema = z.object({
  sourceDate: z.iso.date(),
  kind: z.enum(["advance_next_task", "reschedule_unfinished", "reduce_workload", "allocate_free_slot", "reprioritize"]),
});

const ApprovedBlocksSchema = z.object({
  blocks: z.array(z.object({
    taskId: z.uuid(),
    title: z.string().min(1).max(200),
    startAtUtc: z.iso.datetime(),
    endAtUtc: z.iso.datetime(),
    scheduleToCalendar: z.boolean(),
    targetDateKey: z.iso.date(),
    isPriority: z.boolean().optional(),
  }).refine((block) =>
    new Date(block.endAtUtc).getTime() > new Date(block.startAtUtc).getTime() &&
    getJakartaDateKey(new Date(block.startAtUtc)) === block.targetDateKey
  )).min(1).max(150),
});

export async function getAdaptivePlanPreviewAction(input: {
  sourceDate: string;
  kind: AdaptiveAdjustmentRecommendation["kind"];
}): Promise<{ ok: true; data: FullDailyPlanData } | { ok: false; error: string }> {
  try {
    const owner = await requireOwnerForAction();
    const parsed = AdaptivePreviewSchema.parse(input);
    const current = await generateOwnerDailyPlan({ ownerId: owner.userId, targetDateKey: parsed.sourceDate });
    const recommendation = current.adaptive.recommendations.find((item) => item.kind === parsed.kind);
    if (!recommendation) return { ok: false, error: "Saran sudah berubah. Segarkan rencana untuk melihat saran terbaru." };
    if (parsed.kind !== "reschedule_unfinished") return { ok: true, data: current };
    const data = await generateOwnerDailyPlan({
      ownerId: owner.userId,
      targetDateKey: shiftJakartaDateKey(parsed.sourceDate, 1),
      previewTaskIds: current.plan.unscheduledTasks.map((task) => task.taskId),
    });
    return { ok: true, data };
  } catch {
    return { ok: false, error: "Gagal menyiapkan penyesuaian. Segarkan rencana lalu coba lagi." };
  }
}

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
    const validated = ApprovedBlocksSchema.safeParse(input);
    if (!validated.success) {
      return {
        ok: false,
        error: "Periksa pilihan tugas, tanggal, dan rentang waktu sebelum menyetujui.",
      };
    }

    const result = await applyApprovedPlanBlocks({
      ownerId: owner.userId,
      blocks: validated.data.blocks,
    });

    revalidatePath("/");
    revalidatePath("/planner");
    revalidatePath("/tasks");
    revalidatePath("/agenda");
    revalidatePath("/productivity");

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
