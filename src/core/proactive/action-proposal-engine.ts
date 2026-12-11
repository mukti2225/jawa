import { and, eq } from "drizzle-orm";
import { db } from "@/db";
import {
  actionProposals,
  activityLogs,
  memories,
  projects,
  tasks,
  type ActionProposalRow,
} from "@/db/schema";
import { isValidUuid, normalizeRequiredText } from "@/lib/workspace/validation";
import { computeParamsHash } from "./hash.ts";
import type { ActionProposalType } from "./types.ts";

export async function createActionProposal(input: {
  ownerId: string;
  recommendationId: string | null;
  actionType: ActionProposalType;
  title: string;
  previewSummary: string;
  params: Record<string, unknown>;
  idempotencyKey: string;
}): Promise<ActionProposalRow> {
  const paramsHash = computeParamsHash(input.params);
  const now = new Date();

  const [existing] = await db
    .select()
    .from(actionProposals)
    .where(
      and(
        eq(actionProposals.ownerId, input.ownerId),
        eq(actionProposals.idempotencyKey, input.idempotencyKey)
      )
    )
    .limit(1);

  if (existing) {
    return existing;
  }

  const [inserted] = await db
    .insert(actionProposals)
    .values({
      ownerId: input.ownerId,
      recommendationId: input.recommendationId,
      actionType: input.actionType,
      title: input.title,
      previewSummary: input.previewSummary,
      params: input.params,
      paramsHash,
      status: "pending",
      idempotencyKey: input.idempotencyKey,
      createdAt: now,
      updatedAt: now,
    })
    .returning();

  return inserted;
}

/**
 * Confirmation-gated action executor.
 * - Requires owner authorization
 * - Binds confirmation to exact paramsHash
 * - Prevents duplicate execution
 * - Verifies resulting state in Neon
 */
export async function resolveActionProposal(input: {
  ownerId: string;
  proposalId: string;
  decision: "confirmed" | "dismissed";
  expectedParamsHash: string;
}): Promise<
  | { ok: true; status: "executed" | "dismissed"; summary: string }
  | { ok: false; error: string }
> {
  if (!isValidUuid(input.proposalId)) {
    return { ok: false, error: "Invalid proposal ID." };
  }

  const [proposal] = await db
    .select()
    .from(actionProposals)
    .where(
      and(
        eq(actionProposals.id, input.proposalId),
        eq(actionProposals.ownerId, input.ownerId)
      )
    )
    .limit(1);

  if (!proposal) {
    return { ok: false, error: "Action proposal not found." };
  }

  if (proposal.status !== "pending") {
    return {
      ok: false,
      error: `Proposal already ${proposal.status}; duplicate execution blocked.`,
    };
  }

  if (proposal.paramsHash !== input.expectedParamsHash) {
    return {
      ok: false,
      error: "Action parameters changed; confirmation hash mismatch.",
    };
  }

  const now = new Date();

  if (input.decision === "dismissed") {
    await db
      .update(actionProposals)
      .set({ status: "dismissed", updatedAt: now })
      .where(
        and(
          eq(actionProposals.id, proposal.id),
          eq(actionProposals.ownerId, input.ownerId)
        )
      );

    await db.insert(activityLogs).values({
      ownerId: input.ownerId,
      title: `Dismissed proposed action: ${proposal.title}`,
      detail: proposal.previewSummary,
      category: "update",
      engine: "Action Proposal Engine",
      status: "ok",
      aiCallsUsed: 0,
    });

    return { ok: true, status: "dismissed", summary: "Proposal dismissed." };
  }

  // Confirmed execution
  try {
    let summary = "";
    const params = proposal.params;

    if (proposal.actionType === "create_task") {
      const title = normalizeRequiredText(
        typeof params.title === "string" ? params.title : "",
        "Task title",
        160
      );
      const projectId =
        typeof params.projectId === "string" && isValidUuid(params.projectId)
          ? params.projectId
          : null;
      const isPriority = Boolean(params.isPriority);

      const [created] = await db
        .insert(tasks)
        .values({
          ownerId: input.ownerId,
          projectId,
          title,
          isPriority,
          completed: false,
        })
        .returning({ id: tasks.id, title: tasks.title });

      if (!created) throw new Error("Task creation verification failed.");
      summary = `Created task "${created.title}".`;
    } else if (proposal.actionType === "update_task_priority") {
      const taskId = typeof params.taskId === "string" ? params.taskId : "";
      if (!isValidUuid(taskId)) throw new Error("Invalid taskId.");
      const [updated] = await db
        .update(tasks)
        .set({ isPriority: true, updatedAt: now })
        .where(and(eq(tasks.id, taskId), eq(tasks.ownerId, input.ownerId)))
        .returning({ id: tasks.id, title: tasks.title });

      if (!updated) throw new Error("Target task not found for owner.");
      summary = `Marked task "${updated.title}" as priority.`;
    } else if (proposal.actionType === "organize_memory") {
      const memoryId =
        typeof params.memoryId === "string" ? params.memoryId : "";
      if (!isValidUuid(memoryId)) throw new Error("Invalid memoryId.");
      const tag =
        typeof params.tag === "string" && params.tag.trim()
          ? params.tag.trim().toLowerCase()
          : "reviewed";

      const [mem] = await db
        .select()
        .from(memories)
        .where(
          and(eq(memories.id, memoryId), eq(memories.ownerId, input.ownerId))
        )
        .limit(1);
      if (!mem) throw new Error("Target memory not found.");

      const nextTags = Array.from(new Set([...mem.tags, tag]));
      await db
        .update(memories)
        .set({ tags: nextTags, updatedAt: now })
        .where(
          and(eq(memories.id, memoryId), eq(memories.ownerId, input.ownerId))
        );
      summary = `Added tag "${tag}" to memory "${mem.title}".`;
    } else if (proposal.actionType === "review_project") {
      const projectId =
        typeof params.projectId === "string" ? params.projectId : "";
      if (isValidUuid(projectId)) {
        const [proj] = await db
          .update(projects)
          .set({ updatedAt: now })
          .where(
            and(eq(projects.id, projectId), eq(projects.ownerId, input.ownerId))
          )
          .returning({ name: projects.name });
        summary = proj
          ? `Reviewed project "${proj.name}" and refreshed timestamp.`
          : `Recorded project review.`;
      } else {
        summary = `Recorded project review.`;
      }
    } else {
      // review_calendar_window | open_external_resource
      summary = `Confirmed review: ${proposal.title}`;
    }

    await db
      .update(actionProposals)
      .set({
        status: "executed",
        confirmedAt: now,
        executedAt: now,
        executionResult: summary,
        updatedAt: now,
      })
      .where(
        and(
          eq(actionProposals.id, proposal.id),
          eq(actionProposals.ownerId, input.ownerId)
        )
      );

    await db.insert(activityLogs).values({
      ownerId: input.ownerId,
      title: `Executed confirmed action: ${proposal.title}`,
      detail: summary,
      category: "update",
      engine: "Action Proposal Engine",
      status: "ok",
      aiCallsUsed: 0,
    });

    return { ok: true, status: "executed", summary };
  } catch (error) {
    const msg =
      error instanceof Error ? error.message : "Action execution failed.";
    await db
      .update(actionProposals)
      .set({
        status: "failed",
        confirmedAt: now,
        executionResult: msg,
        updatedAt: now,
      })
      .where(
        and(
          eq(actionProposals.id, proposal.id),
          eq(actionProposals.ownerId, input.ownerId)
        )
      );
    return { ok: false, error: msg };
  }
}
