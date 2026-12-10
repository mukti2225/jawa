"use server";

import { revalidatePath } from "next/cache";
import { and, eq } from "drizzle-orm";
import { z } from "zod";
import { db } from "@/db";
import {
  activityLogs,
  goalRelationships,
  goals,
  recommendationFeedback,
  recommendationPreferences,
  recommendations,
} from "@/db/schema";
import { resolveActionProposal } from "@/core/proactive/action-proposal-engine";
import { evaluateAllGoals } from "@/core/proactive/goal-engine";
import {
  ensureRecommendationPreferences,
  generateProactiveRecommendations,
} from "@/core/proactive/recommendation-engine";
import { isRecommendationCategory } from "@/core/proactive/types";
import { requireOwnerForAction } from "@/lib/auth/owner";
import {
  isValidUuid,
  normalizeOptionalText,
  normalizeRequiredText,
  parseOptionalDate,
  type ActionResult,
} from "@/lib/workspace/validation";

const RespondRecommendationSchema = z.object({
  recommendationId: z.string().refine(isValidUuid, "Invalid recommendation ID."),
  action: z.enum(["accepted", "dismissed", "snoozed", "useful", "not_useful"]),
  snoozeHours: z.number().int().min(1).max(168).optional(),
  reason: z.string().max(240).optional(),
});

const ResolveProposalSchema = z.object({
  proposalId: z.string().refine(isValidUuid, "Invalid proposal ID."),
  decision: z.enum(["confirmed", "dismissed"]),
  expectedParamsHash: z.string().min(16),
});

const CreateGoalSchema = z.object({
  title: z.string().min(2).max(140),
  description: z.string().max(400).optional(),
  targetDate: z.string().optional(),
  projectId: z.string().optional(),
});

const UpdatePreferencesSchema = z.object({
  disabledCategories: z.array(z.string().refine(isRecommendationCategory)),
  proactiveAiEnabled: z.boolean(),
  proactiveAiDailyBudget: z.number().int().min(0).max(10),
  minPatternSampleSize: z.number().int().min(2).max(20),
  inactivityThresholdDays: z.number().int().min(1).max(60),
  maxHomeRecommendations: z.number().int().min(1).max(10),
});

export async function runProactiveAnalysisAction(input?: {
  allowAi?: boolean;
}): Promise<ActionResult<{ count: number; aiCallsUsed: number }>> {
  try {
    const owner = await requireOwnerForAction();
    const res = await generateProactiveRecommendations({
      profile: owner.profile,
      trigger: "manual",
      allowAi: input?.allowAi ?? true,
    });

    revalidatePath("/");
    revalidatePath("/recommendations");
    revalidatePath("/activity");
    revalidatePath("/settings");

    return {
      ok: true,
      data: {
        count: res.createdOrUpdated,
        aiCallsUsed: res.aiCallsUsed,
      },
    };
  } catch (error) {
    return {
      ok: false,
      error:
        error instanceof Error
          ? error.message
          : "Failed to run proactive analysis.",
    };
  }
}

export async function respondToRecommendationAction(input: {
  recommendationId: string;
  action: "accepted" | "dismissed" | "snoozed" | "useful" | "not_useful";
  snoozeHours?: number;
  reason?: string;
}): Promise<ActionResult> {
  try {
    const owner = await requireOwnerForAction();
    const parsed = RespondRecommendationSchema.safeParse(input);
    if (!parsed.success) {
      return {
        ok: false,
        error: parsed.error.issues[0]?.message ?? "Invalid feedback input.",
      };
    }

    const [rec] = await db
      .select()
      .from(recommendations)
      .where(
        and(
          eq(recommendations.id, parsed.data.recommendationId),
          eq(recommendations.ownerId, owner.userId)
        )
      )
      .limit(1);

    if (!rec) {
      return { ok: false, error: "Recommendation not found." };
    }

    const now = new Date();
    if (
      parsed.data.action === "accepted" ||
      parsed.data.action === "dismissed" ||
      parsed.data.action === "snoozed"
    ) {
      const snoozedUntil =
        parsed.data.action === "snoozed"
          ? new Date(
              now.getTime() + (parsed.data.snoozeHours ?? 24) * 3600_000
            )
          : null;

      await db
        .update(recommendations)
        .set({
          status: parsed.data.action,
          snoozedUntil,
          updatedAt: now,
        })
        .where(
          and(
            eq(recommendations.id, rec.id),
            eq(recommendations.ownerId, owner.userId)
          )
        );
    }

    await db.insert(recommendationFeedback).values({
      ownerId: owner.userId,
      recommendationId: rec.id,
      category: rec.category,
      feedbackType: parsed.data.action,
      reason: parsed.data.reason ?? "",
    });

    revalidatePath("/");
    revalidatePath("/recommendations");
    revalidatePath("/activity");

    return { ok: true, data: undefined };
  } catch (error) {
    return {
      ok: false,
      error:
        error instanceof Error
          ? error.message
          : "Failed to record recommendation feedback.",
    };
  }
}

export async function resolveActionProposalAction(input: {
  proposalId: string;
  decision: "confirmed" | "dismissed";
  expectedParamsHash: string;
}): Promise<ActionResult<{ status: "executed" | "dismissed"; summary: string }>> {
  try {
    const owner = await requireOwnerForAction();
    const parsed = ResolveProposalSchema.safeParse(input);
    if (!parsed.success) {
      return {
        ok: false,
        error: parsed.error.issues[0]?.message ?? "Invalid proposal request.",
      };
    }

    const res = await resolveActionProposal({
      ownerId: owner.userId,
      proposalId: parsed.data.proposalId,
      decision: parsed.data.decision,
      expectedParamsHash: parsed.data.expectedParamsHash,
    });

    if (!res.ok) {
      return { ok: false, error: res.error };
    }

    revalidatePath("/");
    revalidatePath("/recommendations");
    revalidatePath("/projects");
    revalidatePath("/memory");
    revalidatePath("/activity");

    return {
      ok: true,
      data: { status: res.status, summary: res.summary },
    };
  } catch (error) {
    return {
      ok: false,
      error:
        error instanceof Error
          ? error.message
          : "Failed to resolve action proposal.",
    };
  }
}

export async function createGoalAction(input: {
  title: string;
  description?: string;
  targetDate?: string;
  projectId?: string;
}): Promise<ActionResult<{ id: string }>> {
  try {
    const owner = await requireOwnerForAction();
    const parsed = CreateGoalSchema.safeParse(input);
    if (!parsed.success) {
      return {
        ok: false,
        error: parsed.error.issues[0]?.message ?? "Invalid goal input.",
      };
    }

    const title = normalizeRequiredText(parsed.data.title, "Goal title", 140);
    const description = normalizeOptionalText(
      parsed.data.description,
      "Goal description",
      400
    );
    const targetDate = parseOptionalDate(parsed.data.targetDate);

    const [created] = await db
      .insert(goals)
      .values({
        ownerId: owner.userId,
        title,
        description,
        targetDate,
        status: "active",
        progressPercent: 0,
      })
      .returning({ id: goals.id });

    if (
      parsed.data.projectId &&
      isValidUuid(parsed.data.projectId)
    ) {
      await db
        .insert(goalRelationships)
        .values({
          ownerId: owner.userId,
          goalId: created.id,
          targetType: "project",
          targetId: parsed.data.projectId,
        })
        .onConflictDoNothing();
    }

    await evaluateAllGoals(owner.userId);

    await db.insert(activityLogs).values({
      ownerId: owner.userId,
      title: `Created goal "${title}"`,
      detail: description || "Personal goal added.",
      category: "create",
      engine: "Goal Engine",
      status: "ok",
      aiCallsUsed: 0,
    });

    revalidatePath("/");
    revalidatePath("/recommendations");
    revalidatePath("/activity");

    return { ok: true, data: { id: created.id } };
  } catch (error) {
    return {
      ok: false,
      error: error instanceof Error ? error.message : "Failed to create goal.",
    };
  }
}

export async function updateGoalStatusAction(input: {
  goalId: string;
  status: "active" | "paused" | "completed" | "archived";
}): Promise<ActionResult> {
  try {
    const owner = await requireOwnerForAction();
    if (!isValidUuid(input.goalId)) {
      return { ok: false, error: "Invalid goal ID." };
    }

    await db
      .update(goals)
      .set({ status: input.status, updatedAt: new Date() })
      .where(and(eq(goals.id, input.goalId), eq(goals.ownerId, owner.userId)));

    revalidatePath("/");
    revalidatePath("/recommendations");
    return { ok: true, data: undefined };
  } catch (error) {
    return {
      ok: false,
      error: error instanceof Error ? error.message : "Failed to update goal.",
    };
  }
}

export async function updateRecommendationPreferencesAction(input: {
  disabledCategories: string[];
  proactiveAiEnabled: boolean;
  proactiveAiDailyBudget: number;
  minPatternSampleSize: number;
  inactivityThresholdDays: number;
  maxHomeRecommendations: number;
}): Promise<ActionResult> {
  try {
    const owner = await requireOwnerForAction();
    const parsed = UpdatePreferencesSchema.safeParse(input);
    if (!parsed.success) {
      return {
        ok: false,
        error: parsed.error.issues[0]?.message ?? "Invalid preferences.",
      };
    }

    await ensureRecommendationPreferences(owner.userId);

    await db
      .update(recommendationPreferences)
      .set({
        disabledCategories: parsed.data.disabledCategories,
        proactiveAiEnabled: parsed.data.proactiveAiEnabled,
        proactiveAiDailyBudget: parsed.data.proactiveAiDailyBudget,
        minPatternSampleSize: parsed.data.minPatternSampleSize,
        inactivityThresholdDays: parsed.data.inactivityThresholdDays,
        maxHomeRecommendations: parsed.data.maxHomeRecommendations,
        updatedAt: new Date(),
      })
      .where(eq(recommendationPreferences.ownerId, owner.userId));

    await db.insert(activityLogs).values({
      ownerId: owner.userId,
      title: "Updated proactive recommendation preferences",
      detail: `AI ${parsed.data.proactiveAiEnabled ? "enabled" : "off"} (budget ${parsed.data.proactiveAiDailyBudget}/day) · ${parsed.data.disabledCategories.length} disabled categories`,
      category: "update",
      engine: "Proactive Engine",
      status: "ok",
      aiCallsUsed: 0,
    });

    revalidatePath("/");
    revalidatePath("/recommendations");
    revalidatePath("/settings");
    revalidatePath("/activity");

    return { ok: true, data: undefined };
  } catch (error) {
    return {
      ok: false,
      error:
        error instanceof Error
          ? error.message
          : "Failed to save recommendation preferences.",
    };
  }
}
