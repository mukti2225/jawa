import { Suspense } from "react";
import { PageContainer } from "@/components/layout/page-container";
import { LoadingState } from "@/components/shared/loading-state";
import { ProjectsView } from "@/components/projects/projects-view";
import { requireOwnerForPage } from "@/lib/auth/owner";
import {
  formatJakartaTimestamp,
  getDueThreshold,
  getProjectsWithTasks,
} from "@/lib/workspace/queries";

async function ProjectsContent() {
  const owner = await requireOwnerForPage();
  const projectRows = await getProjectsWithTasks(owner.userId);

  return (
    <ProjectsView
      projects={projectRows.map((project) => ({
        id: project.id,
        name: project.name,
        summary: project.summary,
        status: project.status,
        lastActivity: formatJakartaTimestamp(
          project.updatedAt,
          owner.profile.timezone
        ),
        tasks: project.tasks.map((task) => {
          const due = getDueThreshold(task.dueAt);
          return {
            id: task.id,
            title: task.title,
            dueLabel: due.label,
            threshold: due.threshold,
            completed: task.completed,
            isPriority: task.isPriority,
          };
        }),
      }))}
    />
  );
}

export default function ProjectsPage() {
  return (
    <Suspense
      fallback={
        <PageContainer className="space-y-8">
          <LoadingState variant="panel" rows={2} />
        </PageContainer>
      }
    >
      <ProjectsContent />
    </Suspense>
  );
}
