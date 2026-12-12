import { and, eq } from "drizzle-orm";
import { db } from "@/db";
import {
  activityLogs,
  memories,
  messages,
  projects,
  tasks,
  type PendingActionData,
} from "@/db/schema";
import {
  isValidUuid,
  normalizeRequiredText,
  parseOptionalDate,
  parseTags,
} from "@/lib/workspace/validation";

export const ALLOWED_READ_TOOLS = [
  "listProjects",
  "listTasks",
  "searchMemories",
  "listGitHubRepositories",
  "getGitHubActivity",
  "get_unread_email_count",
  "get_recent_email_metadata",
  "get_important_emails",
  "search_email_metadata",
  "get_recent_drive_files",
  "search_drive_files",
] as const;

export const ALLOWED_MUTATION_PROPOSAL_TOOLS = [
  "proposeCreateTask",
  "proposeCompleteTask",
  "proposeCreateMemory",
  "proposeCalendarEvent",
  "proposeUpdateCalendarEvent",
  "proposeDeleteCalendarEvent",
  "proposeCreateReminder",
] as const;

export type AllowedToolName =
  | (typeof ALLOWED_READ_TOOLS)[number]
  | (typeof ALLOWED_MUTATION_PROPOSAL_TOOLS)[number];

export function isToolAllowed(name: string): name is AllowedToolName {
  return (
    (ALLOWED_READ_TOOLS as readonly string[]).includes(name) ||
    (ALLOWED_MUTATION_PROPOSAL_TOOLS as readonly string[]).includes(name)
  );
}

/**
 * Permission Engine: verifies owner ownership and executes a pending action
 * ONLY after explicit owner confirmation.
 */
export async function resolvePendingAction(input: {
  ownerId: string;
  messageId: string;
  decision: "confirmed" | "dismissed";
}): Promise<{ ok: true; status: "confirmed" | "dismissed"; summary: string } | { ok: false; error: string }> {
  if (!isValidUuid(input.messageId)) {
    return { ok: false, error: "Invalid message ID." };
  }

  const [msg] = await db
    .select()
    .from(messages)
    .where(
      and(eq(messages.id, input.messageId), eq(messages.ownerId, input.ownerId))
    )
    .limit(1);

  if (!msg || !msg.pendingAction) {
    return { ok: false, error: "Pending action not found." };
  }

  const action = msg.pendingAction;
  if (action.status !== "pending") {
    return { ok: false, error: `Action already ${action.status}.` };
  }

  if (input.decision === "dismissed") {
    const updated: PendingActionData = { ...action, status: "dismissed" };
    await db
      .update(messages)
      .set({ pendingAction: updated })
      .where(
        and(eq(messages.id, input.messageId), eq(messages.ownerId, input.ownerId))
      );

    await db.insert(activityLogs).values({
      ownerId: input.ownerId,
      title: `Dismissed Jawir suggestion`,
      detail: action.actionLabel,
      category: "update",
      engine: "Permission Engine",
      status: "ok",
      aiCallsUsed: 0,
    });

    return { ok: true, status: "dismissed", summary: "Suggestion dismissed." };
  }

  // Execute the confirmed mutation safely
  let summary = "";
  let resourceUrl: string | null = null;

  if (action.toolName === "proposeCreateTask") {
    const title = normalizeRequiredText(
      action.payload.title,
      "Task title",
      200
    );
    const dueAt = parseOptionalDate(action.payload.dueAt);
    const isPriority = Boolean(action.payload.isPriority);

    let projectId: string | null = null;
    if (isValidUuid(action.payload.projectId)) {
      const [proj] = await db
        .select({ id: projects.id })
        .from(projects)
        .where(
          and(
            eq(projects.id, action.payload.projectId),
            eq(projects.ownerId, input.ownerId)
          )
        )
        .limit(1);
      if (proj) projectId = proj.id;
    }

    await db.insert(tasks).values({
      ownerId: input.ownerId,
      projectId,
      title,
      isPriority,
      dueAt,
    });

    summary = `Created task "${title}".`;
  } else if (action.toolName === "proposeCompleteTask") {
    const taskId = action.payload.taskId;
    if (!isValidUuid(taskId)) {
      return { ok: false, error: "Invalid task ID in pending action." };
    }

    const [updatedTask] = await db
      .update(tasks)
      .set({ completed: true, updatedAt: new Date() })
      .where(and(eq(tasks.id, taskId), eq(tasks.ownerId, input.ownerId)))
      .returning({ title: tasks.title });

    if (!updatedTask) {
      return { ok: false, error: "Target task no longer exists." };
    }

    summary = `Completed task "${updatedTask.title}".`;
  } else if (action.toolName === "proposeCreateMemory") {
    const title = normalizeRequiredText(
      action.payload.title,
      "Memory title",
      160
    );
    const content = normalizeRequiredText(
      action.payload.content,
      "Memory content",
      4000
    );
    const tags = parseTags(action.payload.tags);
    const category =
      typeof action.payload.category === "string" && action.payload.category.trim()
        ? action.payload.category.trim().slice(0, 40)
        : "general_knowledge";
    const projectId =
      typeof action.payload.projectId === "string" &&
      /^[0-9a-f-]{36}$/i.test(action.payload.projectId)
        ? action.payload.projectId
        : null;

    await db.insert(memories).values({
      ownerId: input.ownerId,
      projectId,
      title,
      content,
      tags,
      memoryType: category,
      source: "Jawir Suggestion",
      provenance: "Disetujui dari percakapan JAWIR",
      verificationStatus: "confirmed",
      isSensitive: false,
    });

    const { invalidateOwnerContextCache } = await import("@/core/ai/context-engine");
    invalidateOwnerContextCache(input.ownerId);

    summary = `Saved memory "${title}".`;
  } else if (
    action.toolName === "proposeCalendarEvent" ||
    action.toolName === "proposeUpdateCalendarEvent" ||
    action.toolName === "proposeDeleteCalendarEvent" ||
    action.toolName === "proposeCreateReminder"
  ) {
    const { executeApprovedUniversalAction } = await import("@/core/actions/engine");
    const actionMap: Record<string, string> = {
      proposeCalendarEvent: "calendar.create_event",
      proposeUpdateCalendarEvent: "calendar.update_event",
      proposeDeleteCalendarEvent: "calendar.delete_event",
      proposeCreateReminder: "internal.create_reminder",
    };
    const actionId = actionMap[action.toolName];
    const res = await executeApprovedUniversalAction({
      ownerId: input.ownerId,
      actionId,
      params: action.payload,
      expectedParamsHash:
        typeof action.payload.__paramsHash === "string"
          ? action.payload.__paramsHash
          : undefined,
      idempotencyKey: action.id,
    });
    if (res.state !== "succeeded") {
      return { ok: false, error: res.summary };
    }
    summary = res.resourceUrl
      ? `${res.summary} (${res.resourceUrl})`
      : res.summary;
    resourceUrl = res.resourceUrl ?? null;
  } else {
    return { ok: false, error: "Unsupported tool action." };
  }

  const confirmedAction: PendingActionData = {
    ...action,
    status: "confirmed",
    payload: {
      ...action.payload,
      __executionSummary: summary,
      ...(resourceUrl ? { __resourceUrl: resourceUrl } : {}),
    },
  };
  await db
    .update(messages)
    .set({ pendingAction: confirmedAction })
    .where(
      and(eq(messages.id, input.messageId), eq(messages.ownerId, input.ownerId))
    );

  await db.insert(activityLogs).values({
    ownerId: input.ownerId,
    title: `Confirmed Jawir action`,
    detail: summary,
    category: "update",
    engine: "Permission Engine",
    status: "ok",
    aiCallsUsed: 0,
  });

  return { ok: true, status: "confirmed", summary };
}
