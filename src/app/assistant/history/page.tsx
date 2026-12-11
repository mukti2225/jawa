import { Suspense } from "react";
import { listConversations } from "@/core/ai/conversation-engine";
import { PageContainer } from "@/components/layout/page-container";
import { LoadingState } from "@/components/shared/loading-state";
import { ConversationHistoryView } from "@/components/assistant/history-view";
import { requireOwnerForPage } from "@/lib/auth/owner";
import { formatJakartaTimestamp } from "@/lib/workspace/queries";

async function HistoryContent() {
  const owner = await requireOwnerForPage();
  const rows = await listConversations(owner.userId, 60);

  return (
    <ConversationHistoryView
      conversations={rows.map((r) => ({
        id: r.id,
        title: r.title,
        updatedAtIso: r.updatedAt.toISOString(),
        updatedLabel: formatJakartaTimestamp(
          r.updatedAt,
          owner.profile.timezone
        ),
      }))}
    />
  );
}

export default function AssistantHistoryPage() {
  return (
    <Suspense
      fallback={
        <PageContainer size="narrow" className="space-y-6">
          <LoadingState variant="list" rows={5} />
        </PageContainer>
      }
    >
      <HistoryContent />
    </Suspense>
  );
}
