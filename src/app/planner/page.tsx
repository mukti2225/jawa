import { Suspense } from "react";
import { PageContainer } from "@/components/layout/page-container";
import { LoadingState } from "@/components/shared/loading-state";
import { PlannerView } from "@/components/planner/planner-view";
import { generateOwnerDailyPlan } from "@/core/planner/service";
import {
  getJakartaDateKey,
  shiftJakartaDateKey,
} from "@/core/tasks/daily-tasks-pure";
import { requireOwnerForPage } from "@/lib/auth/owner";

async function PlannerContent({
  searchParams,
}: {
  searchParams: Promise<{ date?: string }>;
}) {
  const params = await searchParams;
  const owner = await requireOwnerForPage();
  const todayDateKey = getJakartaDateKey();
  const tomorrowDateKey = shiftJakartaDateKey(todayDateKey, 1);
  const targetDateKey =
    params.date && /^\d{4}-\d{2}-\d{2}$/.test(params.date)
      ? params.date
      : todayDateKey;

  const initialData = await generateOwnerDailyPlan({
    ownerId: owner.userId,
    targetDateKey,
  });

  return (
    <PlannerView
      initialData={initialData}
      todayDateKey={todayDateKey}
      tomorrowDateKey={tomorrowDateKey}
    />
  );
}

export default function PlannerPage({
  searchParams,
}: {
  searchParams: Promise<{ date?: string }>;
}) {
  return (
    <Suspense
      fallback={
        <PageContainer size="wide" className="space-y-6">
          <LoadingState variant="briefing" />
          <LoadingState variant="list" rows={4} />
        </PageContainer>
      }
    >
      <PlannerContent searchParams={searchParams} />
    </Suspense>
  );
}
