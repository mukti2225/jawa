"use server";

import { revalidatePath } from "next/cache";
import { clearConversationMessages } from "@/core/ai/conversation-engine";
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
    return { ok: true, data: undefined };
  } catch (error) {
    return {
      ok: false,
      error:
        error instanceof Error ? error.message : "Unable to clear history.",
    };
  }
}
