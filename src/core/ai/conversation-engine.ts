import { and, asc, desc, eq } from "drizzle-orm";
import { db } from "@/db";
import {
  conversations,
  messages,
  type ConversationRow,
  type MessageRow,
  type PendingActionData,
} from "@/db/schema";

export async function getOrCreateActiveConversation(
  ownerId: string
): Promise<ConversationRow> {
  const existing = await db
    .select()
    .from(conversations)
    .where(eq(conversations.ownerId, ownerId))
    .orderBy(desc(conversations.updatedAt))
    .limit(1);

  if (existing.length > 0) {
    return existing[0];
  }

  const [created] = await db
    .insert(conversations)
    .values({
      ownerId,
      title: "Jarvis Session",
    })
    .returning();

  return created;
}

export async function getConversationMessages(
  ownerId: string,
  conversationId: string,
  limitCount = 40
): Promise<MessageRow[]> {
  return db
    .select()
    .from(messages)
    .where(
      and(
        eq(messages.ownerId, ownerId),
        eq(messages.conversationId, conversationId)
      )
    )
    .orderBy(asc(messages.createdAt))
    .limit(limitCount);
}

export async function appendMessage(input: {
  ownerId: string;
  conversationId: string;
  role: "owner" | "jarvis";
  content: string;
  provenance?: string;
  toolCalls?: string[] | null;
  pendingAction?: PendingActionData | null;
}): Promise<MessageRow> {
  const [inserted] = await db
    .insert(messages)
    .values({
      ownerId: input.ownerId,
      conversationId: input.conversationId,
      role: input.role,
      content: input.content,
      provenance: input.provenance ?? "suggestion",
      toolCalls: input.toolCalls ?? null,
      pendingAction: input.pendingAction ?? null,
    })
    .returning();

  await db
    .update(conversations)
    .set({ updatedAt: new Date() })
    .where(eq(conversations.id, input.conversationId));

  return inserted;
}

export async function clearConversationMessages(
  ownerId: string,
  conversationId: string
): Promise<void> {
  await db
    .delete(messages)
    .where(
      and(
        eq(messages.ownerId, ownerId),
        eq(messages.conversationId, conversationId)
      )
    );
}
