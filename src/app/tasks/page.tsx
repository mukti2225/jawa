import { Suspense } from "react";
import { PageContainer } from "@/components/layout/page-container";
import { LoadingState } from "@/components/shared/loading-state";
import { DailyTasksView } from "@/components/tasks/daily-tasks-view";
import { requireOwnerForPage } from "@/lib/auth/owner";
import {
  formatJakartaTimestamp,
  getDailyTasksPageData,
} from "@/lib/workspace/queries";

function toJakartaInputValue(date: Date | null): string {
  if (!date) return "";
  const fmt = new Intl.DateTimeFormat("sv-SE", {
    timeZone: "Asia/Jakarta",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
  });
  return fmt.format(date).replace(" ", "T");
}

async function DailyTasksContent({
  searchParams,
}: {
  searchParams: Promise<{ date?: string }>;
}) {
  const params = await searchParams;
  const owner = await requireOwnerForPage();
  const data = await getDailyTasksPageData(owner.profile, params.date);

  const mapTask = (t: (typeof data.tasksForDate)[number]) => ({
    id: t.id,
    title: t.title,
    description: t.description,
    scheduledDate: t.scheduledDate ?? data.targetDateKey,
    status: t.status,
    completed: t.completed,
    isPriority: t.isPriority,
    projectId: t.projectId,
    projectName: t.projectName,
    dueAtInput: toJakartaInputValue(t.dueAt),
    dueAtLabel: t.dueAt
      ? formatJakartaTimestamp(t.dueAt, owner.profile.timezone)
      : null,
    reminderAtInput: toJakartaInputValue(t.reminderAt),
    reminderAtLabel: t.reminderAt
      ? formatJakartaTimestamp(t.reminderAt, owner.profile.timezone)
      : null,
    completedAtLabel: t.completedAt
      ? formatJakartaTimestamp(t.completedAt, owner.profile.timezone)
      : null,
  });

  return (
    <DailyTasksView
      todayDateKey={data.todayDateKey}
      targetDateKey={data.targetDateKey}
      tasks={data.tasksForDate.map(mapTask)}
      carryoverTasks={data.carryoverTasks.map(mapTask)}
      projects={data.projects}
    />
  );
}

export default function DailyTasksPage({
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
      <DailyTasksContent searchParams={searchParams} />
    </Suspense>
  );
}
