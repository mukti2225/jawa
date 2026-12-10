import { Suspense } from "react";
import { and, count, eq } from "drizzle-orm";
import { db } from "@/db";
import { memories } from "@/db/schema";
import {
  getConversationMessages,
  getOrCreateActiveConversation,
} from "@/core/ai/conversation-engine";
import { getActiveAIProvider } from "@/core/ai/gemini-provider";
import { getAIConfig } from "@/core/ai/provider";
import { getDailyAiUsage } from "@/core/ai/usage";
import { PageContainer } from "@/components/layout/page-container";
import { LoadingState } from "@/components/shared/loading-state";
import { AssistantView } from "@/components/assistant/assistant-view";
import { requireOwnerForPage } from "@/lib/auth/owner";
import { formatJakartaTimestamp } from "@/lib/workspace/queries";

async function AssistantContent() {
  const owner = await requireOwnerForPage();
  const config = getAIConfig(owner.profile.aiDailyLimit);
  const provider = getActiveAIProvider(config.model);

  const [conversation, quota, sensitiveRow] = await Promise.all([
    getOrCreateActiveConversation(owner.userId),
    getDailyAiUsage(owner.userId, owner.profile.timezone, config.dailyLimit),
    db
      .select({ total: count() })
      .from(memories)
      .where(
        and(eq(memories.ownerId, owner.userId), eq(memories.isSensitive, true))
      ),
  ]);

  const messageRows = await getConversationMessages(
    owner.userId,
    conversation.id,
    40
  );

  return (
    <AssistantView
      conversationId={conversation.id}
      messages={messageRows.map((m) => ({
        id: m.id,
        role: m.role,
        content: m.content,
        provenance: m.provenance,
        toolCalls: m.toolCalls,
        pendingAction: m.pendingAction,
        timestamp: formatJakartaTimestamp(m.createdAt, owner.profile.timezone),
      }))}
      quota={{
        usedToday: quota.usedToday,
        dailyLimit: quota.dailyLimit,
        tokensToday: quota.tokensToday,
        exhausted: quota.exhausted,
      }}
      aiConfig={{
        model: config.model,
        maxSteps: config.maxSteps,
        configured: provider.isConfigured(),
      }}
      excludedSensitiveCount={sensitiveRow[0]?.total ?? 0}
    />
  );
}

export default function AssistantPage() {
  return (
    <Suspense
      fallback={
        <PageContainer size="narrow" className="space-y-8">
          <LoadingState variant="briefing" />
          <LoadingState variant="list" rows={3} />
        </PageContainer>
      }
    >
      <AssistantContent />
    </Suspense>
  );
}
