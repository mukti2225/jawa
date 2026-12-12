import { Suspense } from "react";
import { notFound } from "next/navigation";
import { PageContainer } from "@/components/layout/page-container";
import { LoadingState } from "@/components/shared/loading-state";
import { ProjectWorkspaceView } from "@/components/projects/project-workspace-view";
import { requireOwnerForPage } from "@/lib/auth/owner";
import { getJakartaDateKey } from "@/core/tasks/daily-tasks-pure";
import {
  formatJakartaTimestamp,
  getDueThreshold,
  getProjectWorkspaceData,
} from "@/lib/workspace/queries";
import { isValidUuid } from "@/lib/workspace/validation";

async function ProjectWorkspaceContent({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  if (!isValidUuid(id)) {
    notFound();
  }

  const owner = await requireOwnerForPage();
  const data = await getProjectWorkspaceData(owner.userId, id);
  if (!data) {
    notFound();
  }

  return (
    <ProjectWorkspaceView
      todayDateKey={getJakartaDateKey()}
      project={{
        id: data.project.id,
        name: data.project.name,
        summary: data.project.summary,
        status: data.project.status,
        updatedAtLabel: formatJakartaTimestamp(
          data.project.updatedAt,
          owner.profile.timezone
        ),
      }}
      progress={data.progress}
      tasks={data.tasks.map((t) => ({
        id: t.id,
        title: t.title,
        description: t.description,
        scheduledDate: t.scheduledDate,
        completed: t.completed,
        status: t.status,
        isPriority: t.isPriority,
        dueLabel: t.dueAt ? getDueThreshold(t.dueAt).label : null,
        googleCalendarEventId: t.googleCalendarEventId,
        googleCalendarHtmlLink: t.googleCalendarHtmlLink,
      }))}
      memories={data.memories.map((m) => ({
        id: m.id,
        title: m.title,
        content: m.content,
        tags: m.tags,
        updatedAtLabel: formatJakartaTimestamp(
          m.updatedAt,
          owner.profile.timezone
        ),
      }))}
      relatedAgenda={data.relatedAgenda.map((ev) => ({
        id: ev.id,
        title: ev.title,
        summary: ev.summary,
        url: ev.url,
        occurredAtLabel: formatJakartaTimestamp(
          ev.occurredAt,
          owner.profile.timezone
        ),
      }))}
      recentActivities={data.recentActivities.map((log) => ({
        id: log.id,
        title: log.title,
        detail: log.detail,
        timestampLabel: formatJakartaTimestamp(
          log.createdAt,
          owner.profile.timezone
        ),
      }))}
    />
  );
}

export default function ProjectWorkspacePage({
  params,
}: {
  params: Promise<{ id: string }>;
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
      <ProjectWorkspaceContent params={params} />
    </Suspense>
  );
}
