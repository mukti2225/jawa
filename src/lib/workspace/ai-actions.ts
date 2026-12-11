"use server";

import { revalidatePath } from "next/cache";
import { db } from "@/db";
import { activityLogs } from "@/db/schema";
import {
  invalidateOwnerContextCache,
  setOwnerSessionStyleHint,
} from "@/core/ai/context-engine";
import {
  interpretResponseFeedback,
  type ResponseFeedbackKind,
} from "@/core/ai/intelligence-pure";
import {
  clearConversationMessages,
  createNewConversation,
  deleteConversation,
  renameConversation,
} from "@/core/ai/conversation-engine";
import { resolvePendingAction } from "@/core/ai/permission-engine";
import { routeAssistantCommand } from "@/core/ai/router";
import { requireOwnerForAction } from "@/lib/auth/owner";
import {
  isValidUuid,
  normalizeRequiredText,
  type ActionResult,
} from "@/lib/workspace/validation";

export async function sendAssistantCommandAction(input: {
  prompt: string;
}): Promise<ActionResult<{ usedAi: boolean }>> {
  try {
    const owner = await requireOwnerForAction();
    const prompt = normalizeRequiredText(input.prompt, "Command", 1000);
    const result = await routeAssistantCommand({
      profile: owner.profile,
      prompt,
    });

    revalidatePath("/assistant");
    revalidatePath("/activity");
    revalidatePath("/settings");
    revalidatePath("/");

    return { ok: true, data: { usedAi: result.usedAi } };
  } catch (error) {
    return {
      ok: false,
      error:
        error instanceof Error ? error.message : "Unable to process command.",
    };
  }
}

export async function resolveAssistantAction(input: {
  messageId: string;
  decision: "confirmed" | "dismissed";
}): Promise<ActionResult<{ status: "confirmed" | "dismissed"; summary: string }>> {
  try {
    const owner = await requireOwnerForAction();
    const result = await resolvePendingAction({
      ownerId: owner.userId,
      messageId: input.messageId,
      decision: input.decision,
    });

    if (!result.ok) {
      return result;
    }

    revalidatePath("/assistant");
    revalidatePath("/");
    revalidatePath("/projects");
    revalidatePath("/memory");
    revalidatePath("/activity");

    return {
      ok: true,
      data: { status: result.status, summary: result.summary },
    };
  } catch (error) {
    return {
      ok: false,
      error:
        error instanceof Error ? error.message : "Unable to resolve action.",
    };
  }
}

export async function clearAssistantHistoryAction(input: {
  conversationId: string;
}): Promise<ActionResult> {
  try {
    const owner = await requireOwnerForAction();
    if (!isValidUuid(input.conversationId)) {
      return { ok: false, error: "Invalid conversation ID." };
    }
    await clearConversationMessages(owner.userId, input.conversationId);
    revalidatePath("/assistant");
    revalidatePath("/assistant/history");
    return { ok: true, data: undefined };
  } catch (error) {
    return {
      ok: false,
      error:
        error instanceof Error ? error.message : "Unable to clear history.",
    };
  }
}

export async function createNewConversationAction(): Promise<
  ActionResult<{ conversationId: string }>
> {
  try {
    const owner = await requireOwnerForAction();
    const conv = await createNewConversation(owner.userId);
    revalidatePath("/assistant");
    revalidatePath("/assistant/history");
    return { ok: true, data: { conversationId: conv.id } };
  } catch (error) {
    return {
      ok: false,
      error:
        error instanceof Error
          ? error.message
          : "Gagal membuat percakapan baru.",
    };
  }
}

export async function renameConversationAction(input: {
  conversationId: string;
  title: string;
}): Promise<ActionResult> {
  try {
    const owner = await requireOwnerForAction();
    if (!isValidUuid(input.conversationId)) {
      return { ok: false, error: "ID percakapan tidak valid." };
    }
    const title = normalizeRequiredText(input.title, "Judul percakapan", 120);
    await renameConversation(owner.userId, input.conversationId, title);
    revalidatePath("/assistant");
    revalidatePath("/assistant/history");
    return { ok: true, data: undefined };
  } catch (error) {
    return {
      ok: false,
      error:
        error instanceof Error
          ? error.message
          : "Gagal mengubah judul percakapan.",
    };
  }
}

export async function deleteConversationAction(input: {
  conversationId: string;
}): Promise<ActionResult> {
  try {
    const owner = await requireOwnerForAction();
    if (!isValidUuid(input.conversationId)) {
      return { ok: false, error: "ID percakapan tidak valid." };
    }
    await deleteConversation(owner.userId, input.conversationId);
    revalidatePath("/assistant");
    revalidatePath("/assistant/history");
    return { ok: true, data: undefined };
  } catch (error) {
    return {
      ok: false,
      error:
        error instanceof Error
          ? error.message
          : "Gagal menghapus percakapan.",
    };
  }
}

export async function submitResponseFeedbackAction(input: {
  messageId: string;
  kind: ResponseFeedbackKind;
}): Promise<ActionResult<{ message: string }>> {
  try {
    const owner = await requireOwnerForAction();
    if (!isValidUuid(input.messageId)) {
      return { ok: false, error: "ID pesan tidak valid." };
    }
    const interpreted = interpretResponseFeedback(input.kind);
    setOwnerSessionStyleHint(owner.userId, interpreted.temporaryStyleAdjustment);
    if (interpreted.shouldInvalidateContextCache) {
      invalidateOwnerContextCache(owner.userId);
    }

    await db.insert(activityLogs).values({
      ownerId: owner.userId,
      title: `Feedback respons JAWIR (${input.kind})`,
      detail: interpreted.temporaryStyleAdjustment,
      category: "intelligence",
      engine: "Feedback Learning",
      status: "ok",
      aiCallsUsed: 0,
    });

    return { ok: true, data: { message: interpreted.userConfirmationMessage } };
  } catch (error) {
    return {
      ok: false,
      error:
        error instanceof Error
          ? error.message
          : "Gagal menyimpan masukan respons.",
    };
  }
}
