import { Suspense } from "react";
import { PageContainer } from "@/components/layout/page-container";
import { LoadingState } from "@/components/shared/loading-state";
import { BriefingsView } from "@/components/briefings/briefings-view";
import { getLatestBriefings } from "@/core/intelligence/engine";
import { requireOwnerForPage } from "@/lib/auth/owner";
import { formatJakartaTimestamp } from "@/lib/workspace/queries";

async function BriefingsContent() {
  const owner = await requireOwnerForPage();
  const rows = await getLatestBriefings(owner.userId, 50);

  return (
    <BriefingsView
      timezone={owner.profile.timezone}
      briefings={rows.map((b) => ({
        id: b.id,
        briefingType: b.briefingType,
        reportingPeriod: b.reportingPeriod,
        headline: b.headline,
        deterministicSummary: b.deterministicSummary,
        aiSummary: b.aiSummary,
        mode: b.mode,
        status: b.status,
        aiCallsUsed: b.aiUsageMeta?.aiCallsUsed ?? 0,
        generatedAt: formatJakartaTimestamp(
          b.generatedAt,
          owner.profile.timezone
        ),
        sourceReferences: Array.isArray(b.sourceReferences)
          ? b.sourceReferences
          : [],
        dataFreshness: Array.isArray(b.dataFreshness) ? b.dataFreshness : [],
      }))}
    />
  );
}

export default function BriefingsPage() {
  return (
    <Suspense
      fallback={
        <PageContainer size="wide" className="space-y-8">
          <LoadingState variant="briefing" />
          <LoadingState variant="list" rows={4} />
        </PageContainer>
      }
    >
      <BriefingsContent />
    </Suspense>
  );
}
