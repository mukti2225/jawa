import { Suspense } from "react";
import { PageContainer } from "@/components/layout/page-container";
import { LoadingState } from "@/components/shared/loading-state";
import { ProductivityView } from "@/components/productivity/productivity-view";
import { getOwnerProductivityAnalytics } from "@/core/analytics/service";
import type { AnalyticsPeriod } from "@/core/analytics/productivity-pure";
import { requireOwnerForPage } from "@/lib/auth/owner";

const PERIODS: AnalyticsPeriod[] = ["today", "weekly", "monthly"];

async function ProductivityContent({
  searchParams,
}: {
  searchParams: Promise<{ period?: string; offset?: string }>;
}) {
  const params = await searchParams;
  const owner = await requireOwnerForPage();
  const period: AnalyticsPeriod = PERIODS.includes(params.period as AnalyticsPeriod)
    ? (params.period as AnalyticsPeriod)
    : "weekly";
  const offset: 0 | -1 = params.offset === "-1" ? -1 : 0;

  const analytics = await getOwnerProductivityAnalytics({
    ownerId: owner.userId,
    period,
    offset,
  });

  return <ProductivityView analytics={analytics} period={period} offset={offset} />;
}

export default function ProductivityPage({
  searchParams,
}: {
  searchParams: Promise<{ period?: string; offset?: string }>;
}) {
  return (
    <Suspense
      fallback={
        <PageContainer className="space-y-4">
          <LoadingState variant="briefing" />
          <LoadingState variant="list" rows={4} />
        </PageContainer>
      }
    >
      <ProductivityContent searchParams={searchParams} />
    </Suspense>
  );
}
