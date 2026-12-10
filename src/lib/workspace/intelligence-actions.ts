"use server";

import { revalidatePath } from "next/cache";
import { and, eq } from "drizzle-orm";
import { db } from "@/db";
import {
  activityLogs,
  intelligenceInsights,
  intelligenceRules,
} from "@/db/schema";
import {
  ensureDefaultRules,
  runIntelligenceCycle,
  type IntelligenceCycleSummary,
} from "@/core/rules/engine";
import { requireOwnerForAction } from "@/lib/auth/owner";
import { isValidUuid, type ActionResult } from "@/lib/workspace/validation";

export async function runIntelligenceCheckAction(): Promise<
  ActionResult<IntelligenceCycleSummary>
> {
  try {
    const owner = await requireOwnerForAction();
    const summary = await runIntelligenceCycle({
      ownerId: owner.userId,
      timezone: owner.profile.timezone,
      aiDailyLimit: owner.profile.aiDailyLimit,
      trigger: "manual",
    });

    revalidatePath("/");
    revalidatePath("/activity");
    revalidatePath("/settings");
    return { ok: true, data: summary };
  } catch (error) {
    return {
      ok: false,
      error:
        error instanceof Error
          ? error.message
          : "Unable to run intelligence check.",
    };
  }
}

export async function updateInsightStatusAction(input: {
  insightId: string;
  status: "read" | "dismissed" | "snoozed";
  snoozeHours?: number;
}): Promise<ActionResult> {
  try {
    const owner = await requireOwnerForAction();
    if (!isValidUuid(input.insightId)) {
      return { ok: false, error: "Invalid insight ID." };
    }
    if (!["read", "dismissed", "snoozed"].includes(input.status)) {
      return { ok: false, error: "Invalid insight status." };
    }

    const now = new Date();
    const snoozedUntil =
      input.status === "snoozed"
        ? new Date(
            now.getTime() +
              Math.min(Math.max(input.snoozeHours ?? 4, 1), 72) * 3600 * 1000
          )
        : null;

    const [updated] = await db
      .update(intelligenceInsights)
      .set({
        status: input.status,
        snoozedUntil,
        updatedAt: now,
      })
      .where(
        and(
          eq(intelligenceInsights.id, input.insightId),
          eq(intelligenceInsights.ownerId, owner.userId)
        )
      )
      .returning({ id: intelligenceInsights.id, title: intelligenceInsights.title });

    if (!updated) {
      return { ok: false, error: "Insight not found." };
    }

    await db.insert(activityLogs).values({
      ownerId: owner.userId,
      title: `Marked insight ${input.status}`,
      detail: updated.title,
      category: "update",
      engine: "Rule Engine",
      status: "ok",
      aiCallsUsed: 0,
    });

    revalidatePath("/");
    revalidatePath("/activity");
    return { ok: true, data: undefined };
  } catch (error) {
    return {
      ok: false,
      error:
        error instanceof Error ? error.message : "Unable to update insight.",
    };
  }
}

export async function updateRuleConfigAction(input: {
  ruleId: string;
  enabled: boolean;
  threshold?: number;
}): Promise<ActionResult> {
  try {
    const owner = await requireOwnerForAction();
    await ensureDefaultRules(owner.userId);

    const [existing] = await db
      .select()
      .from(intelligenceRules)
      .where(
        and(
          eq(intelligenceRules.ownerId, owner.userId),
          eq(intelligenceRules.ruleId, input.ruleId)
        )
      )
      .limit(1);

    if (!existing) {
      return { ok: false, error: "Rule not found." };
    }

    const nextConfig = { ...(existing.config ?? {}) };
    if (
      input.threshold !== undefined &&
      Number.isFinite(input.threshold) &&
      input.threshold >= 1 &&
      input.threshold <= 365
    ) {
      nextConfig.threshold = Math.round(input.threshold);
    }

    await db
      .update(intelligenceRules)
      .set({
        enabled: Boolean(input.enabled),
        config: nextConfig,
        updatedAt: new Date(),
      })
      .where(eq(intelligenceRules.id, existing.id));

    await db.insert(activityLogs).values({
      ownerId: owner.userId,
      title: `${input.enabled ? "Enabled" : "Disabled"} rule "${existing.name}"`,
      detail:
        nextConfig.threshold !== undefined
          ? `Threshold: ${nextConfig.threshold} ${nextConfig.thresholdUnit ?? ""}`
          : existing.ruleId,
      category: "update",
      engine: "Rule Engine",
      status: "ok",
      aiCallsUsed: 0,
    });

    revalidatePath("/settings");
    revalidatePath("/");
    revalidatePath("/activity");
    return { ok: true, data: undefined };
  } catch (error) {
    return {
      ok: false,
      error:
        error instanceof Error ? error.message : "Unable to update rule.",
    };
  }
}
