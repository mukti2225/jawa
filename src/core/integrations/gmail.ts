import { and, count, desc, eq, ilike, or } from "drizzle-orm";
import { db } from "@/db";
import {
  activityLogs,
  externalEvents,
  gmailMessages,
  integrations,
  type GmailMessageRow,
} from "@/db/schema";
import { getValidGoogleAccessToken } from "@/core/integrations/google-oauth";

interface GmailHeader {
  name?: string;
  value?: string;
}

interface GmailApiMessage {
  id: string;
  threadId?: string;
  labelIds?: string[];
  snippet?: string;
  internalDate?: string;
  payload?: {
    headers?: GmailHeader[];
  };
}

function getHeader(headers: GmailHeader[] | undefined, target: string): string {
  if (!headers) return "";
  const match = headers.find(
    (h) => h.name?.toLowerCase() === target.toLowerCase()
  );
  return match?.value?.trim() ?? "";
}

async function gmailGet<T>(accessToken: string, path: string): Promise<T> {
  const res = await fetch(`https://gmail.googleapis.com/gmail/v1/users/me${path}`, {
    headers: { Authorization: `Bearer ${accessToken}` },
    cache: "no-store",
    signal: AbortSignal.timeout(10000),
  });

  if (!res.ok) {
    if (res.status === 429 || res.status === 403) {
      throw new Error("Gmail API rate limit or permission error.");
    }
    throw new Error(`Gmail API error (HTTP ${res.status}).`);
  }

  return (await res.json()) as T;
}

/**
 * Deterministic read-only Gmail metadata sync (0 AI calls).
 * Fetches bounded recent messages using format=metadata (no attachments or full bodies).
 */
export async function syncGmailMetadata(ownerId: string): Promise<{
  checkedMessages: number;
  upsertedMessages: number;
  unreadCount: number;
}> {
  try {
    const { accessToken, accountEmail } = await getValidGoogleAccessToken(
      ownerId,
      "gmail"
    );

    const listRes = await gmailGet<{
      messages?: { id: string; threadId: string }[];
    }>(accessToken, "/messages?maxResults=20&q=in:inbox");

    const refs = listRes.messages ?? [];
    const details = await Promise.all(
      refs.slice(0, 20).map((ref) =>
        gmailGet<GmailApiMessage>(
          accessToken,
          `/messages/${encodeURIComponent(ref.id)}?format=metadata&metadataHeaders=From&metadataHeaders=Subject&metadataHeaders=Date`
        )
      )
    );

    let upsertedMessages = 0;
    const eventCandidates: (typeof externalEvents.$inferInsert)[] = [];

    for (const msg of details) {
      const headers = msg.payload?.headers;
      const sender = getHeader(headers, "From").slice(0, 200) || "Unknown sender";
      const subject = getHeader(headers, "Subject").slice(0, 240) || "(No subject)";
      const labels = msg.labelIds ?? [];
      const isUnread = labels.includes("UNREAD");
      const isImportant = labels.includes("IMPORTANT");
      const isStarred = labels.includes("STARRED");
      const receivedAt = msg.internalDate
        ? new Date(Number.parseInt(msg.internalDate, 10))
        : new Date();
      const webUrl = `https://mail.google.com/mail/u/0/#inbox/${encodeURIComponent(msg.id)}`;
      const snippet = (msg.snippet ?? "").slice(0, 280);

      await db
        .insert(gmailMessages)
        .values({
          ownerId,
          messageId: msg.id,
          threadId: msg.threadId ?? msg.id,
          sender,
          subject,
          snippet,
          labels,
          isUnread,
          isImportant,
          isStarred,
          webUrl,
          receivedAt,
        })
        .onConflictDoUpdate({
          target: [gmailMessages.ownerId, gmailMessages.messageId],
          set: {
            sender,
            subject,
            snippet,
            labels,
            isUnread,
            isImportant,
            isStarred,
            updatedAt: new Date(),
          },
        });
      upsertedMessages += 1;

      if (isImportant || isStarred || isUnread) {
        eventCandidates.push({
          ownerId,
          provider: "gmail",
          externalId: `gmail:${msg.id}`,
          eventType: isImportant || isStarred ? "important_email" : "unread_email",
          repoFullName: accountEmail || "gmail",
          title: subject,
          summary: `From: ${sender}`,
          url: webUrl,
          payload: { labels, isUnread, isImportant, isStarred },
          occurredAt: receivedAt,
        });
      }
    }

    if (eventCandidates.length > 0) {
      await db
        .insert(externalEvents)
        .values(eventCandidates)
        .onConflictDoNothing({
          target: [
            externalEvents.ownerId,
            externalEvents.provider,
            externalEvents.externalId,
          ],
        });
    }

    const unreadCount = await getUnreadGmailCount(ownerId);

    await db
      .update(integrations)
      .set({
        status: "connected",
        lastSyncAt: new Date(),
        lastError: null,
        updatedAt: new Date(),
      })
      .where(
        and(eq(integrations.ownerId, ownerId), eq(integrations.provider, "gmail"))
      );

    await db.insert(activityLogs).values({
      ownerId,
      title: "Synced Gmail metadata",
      detail: `Checked ${details.length} inbox messages · ${unreadCount} unread.`,
      category: "update",
      engine: "Gmail Sync",
      status: "ok",
      aiCallsUsed: 0,
    });

    return {
      checkedMessages: details.length,
      upsertedMessages,
      unreadCount,
    };
  } catch (error) {
    const message =
      error instanceof Error ? error.message : "Gmail sync failed.";
    await db
      .update(integrations)
      .set({
        status: "error",
        lastError: message.slice(0, 240),
        updatedAt: new Date(),
      })
      .where(
        and(eq(integrations.ownerId, ownerId), eq(integrations.provider, "gmail"))
      );
    throw error;
  }
}

export async function getUnreadGmailCount(ownerId: string): Promise<number> {
  const [row] = await db
    .select({ total: count() })
    .from(gmailMessages)
    .where(
      and(eq(gmailMessages.ownerId, ownerId), eq(gmailMessages.isUnread, true))
    );
  return row?.total ?? 0;
}

export async function getRecentGmailMessages(
  ownerId: string,
  limitCount = 15
): Promise<GmailMessageRow[]> {
  return db
    .select()
    .from(gmailMessages)
    .where(eq(gmailMessages.ownerId, ownerId))
    .orderBy(desc(gmailMessages.receivedAt))
    .limit(limitCount);
}

export async function getImportantGmailMessages(
  ownerId: string,
  limitCount = 10
): Promise<GmailMessageRow[]> {
  return db
    .select()
    .from(gmailMessages)
    .where(
      and(
        eq(gmailMessages.ownerId, ownerId),
        or(
          eq(gmailMessages.isImportant, true),
          eq(gmailMessages.isStarred, true)
        )
      )
    )
    .orderBy(desc(gmailMessages.receivedAt))
    .limit(limitCount);
}

export async function searchGmailMetadata(
  ownerId: string,
  query: string,
  limitCount = 10
): Promise<GmailMessageRow[]> {
  const pattern = `%${query.trim()}%`;
  return db
    .select()
    .from(gmailMessages)
    .where(
      and(
        eq(gmailMessages.ownerId, ownerId),
        or(
          ilike(gmailMessages.subject, pattern),
          ilike(gmailMessages.sender, pattern),
          ilike(gmailMessages.snippet, pattern)
        )
      )
    )
    .orderBy(desc(gmailMessages.receivedAt))
    .limit(limitCount);
}

export async function getGmailMessageDetail(
  ownerId: string,
  messageId: string
): Promise<GmailMessageRow | null> {
  const [row] = await db
    .select()
    .from(gmailMessages)
    .where(
      and(
        eq(gmailMessages.ownerId, ownerId),
        eq(gmailMessages.messageId, messageId)
      )
    )
    .limit(1);
  return row ?? null;
}
