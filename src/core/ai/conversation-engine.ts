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
  ownerId: string,
  preferredConversationId?: string
): Promise<ConversationRow> {
  if (preferredConversationId) {
    const preferred = await db
      .select()
      .from(conversations)
      .where(
        and(
          eq(conversations.ownerId, ownerId),
          eq(conversations.id, preferredConversationId)
        )
      )
      .limit(1);
    if (preferred.length > 0) {
      return preferred[0];
    }
  }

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
      title: "Percakapan Baru",
    })
    .returning();

  return created;
}

export async function listConversations(
  ownerId: string,
  limitCount = 50
): Promise<ConversationRow[]> {
  return db
    .select()
    .from(conversations)
    .where(eq(conversations.ownerId, ownerId))
    .orderBy(desc(conversations.updatedAt))
    .limit(limitCount);
}

export async function createNewConversation(
  ownerId: string,
  title = "Percakapan Baru"
): Promise<ConversationRow> {
  const [created] = await db
    .insert(conversations)
    .values({
      ownerId,
      title,
    })
    .returning();

  return created;
}

export async function renameConversation(
  ownerId: string,
  conversationId: string,
  title: string
): Promise<boolean> {
  const updated = await db
    .update(conversations)
    .set({ title: title.trim().slice(0, 120), updatedAt: new Date() })
    .where(
      and(
        eq(conversations.ownerId, ownerId),
        eq(conversations.id, conversationId)
      )
    )
    .returning({ id: conversations.id });
  return updated.length > 0;
}

export async function deleteConversation(
  ownerId: string,
  conversationId: string
): Promise<boolean> {
  await db
    .delete(messages)
    .where(
      and(
        eq(messages.ownerId, ownerId),
        eq(messages.conversationId, conversationId)
      )
    );

  const deleted = await db
    .delete(conversations)
    .where(
      and(
        eq(conversations.ownerId, ownerId),
        eq(conversations.id, conversationId)
      )
    )
    .returning({ id: conversations.id });

  return deleted.length > 0;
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

  if (input.role === "owner") {
    const [conv] = await db
      .select({ title: conversations.title })
      .from(conversations)
      .where(eq(conversations.id, input.conversationId))
      .limit(1);
    const isDefaultTitle =
      conv?.title === "Percakapan Baru" || conv?.title === "Jawir Session";
    if (isDefaultTitle) {
      const autoTitle = input.content.trim().replace(/\s+/g, " ").slice(0, 56);
      await db
        .update(conversations)
        .set({
          title: autoTitle || conv.title,
          updatedAt: new Date(),
        })
        .where(eq(conversations.id, input.conversationId));
    } else {
      await db
        .update(conversations)
        .set({ updatedAt: new Date() })
        .where(eq(conversations.id, input.conversationId));
    }
  } else {
    await db
      .update(conversations)
      .set({ updatedAt: new Date() })
      .where(eq(conversations.id, input.conversationId));
  }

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
