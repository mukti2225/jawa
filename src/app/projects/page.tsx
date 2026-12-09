"use client";

import * as React from "react";
import { Check, FolderKanban } from "lucide-react";
import { PageContainer } from "@/components/layout/page-container";
import { PageHeader } from "@/components/shared/page-header";
import { SectionHeader } from "@/components/shared/section-header";
import { EmptyState } from "@/components/shared/empty-state";
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Button } from "@/components/ui/button";
import { MOCK_PROJECTS, type ProjectItem } from "@/lib/mock-data";
import { cn } from "cn";

type ProjectFilter = "all" | "Active" | "Monitoring";

export default function ProjectsPage() {
  const [projects, setProjects] = React.useState<ProjectItem[]>(MOCK_PROJECTS);
  const [filter, setFilter] = React.useState<ProjectFilter>("all");

  const toggleTask = (projectId: string, taskId: string) => {
    setProjects((prev) =>
      prev.map((project) =>
        project.id === projectId
          ? {
              ...project,
              tasks: project.tasks.map((task) =>
                task.id === taskId
                  ? { ...task, completed: !task.completed }
                  : task
              ),
            }
          : project
      )
    );
  };

  const visibleProjects = React.useMemo(() => {
    if (filter === "all") return projects;
    return projects.filter((project) => project.status === filter);
  }, [projects, filter]);

  const totalOpenTasks = projects.reduce(
    (sum, project) => sum + project.tasks.filter((t) => !t.completed).length,
    0
  );

  return (
    <PageContainer className="space-y-8">
      <PageHeader
        meta={`${projects.length} projects · ${totalOpenTasks} open tasks`}
        badge="Mock Workspace"
        title="Projects"
        description="Track personal workstreams, tasks, and deterministic deadline thresholds without clutter."
      />

      <Tabs
        value={filter}
        onValueChange={(value) => setFilter(value as ProjectFilter)}
      >
        <TabsList className="h-auto gap-1 bg-surface-subtle p-1">
          <TabsTrigger value="all" className="min-h-10 px-3 text-xs sm:text-sm">
            All
          </TabsTrigger>
          <TabsTrigger
            value="Active"
            className="min-h-10 px-3 text-xs sm:text-sm"
          >
            Active
          </TabsTrigger>
          <TabsTrigger
            value="Monitoring"
            className="min-h-10 px-3 text-xs sm:text-sm"
          >
            Monitoring
          </TabsTrigger>
        </TabsList>
      </Tabs>

      {visibleProjects.length === 0 ? (
        <EmptyState
          icon={FolderKanban}
          title="No projects in this view"
          description="Switch back to All to inspect your active and monitored projects."
          action={
            <Button
              type="button"
              variant="outline"
              onClick={() => setFilter("all")}
              className="min-h-11"
            >
              Show all projects
            </Button>
          }
        />
      ) : (
        <div className="space-y-10">
          {visibleProjects.map((project) => {
            const doneCount = project.tasks.filter((t) => t.completed).length;

            return (
              <section key={project.id} aria-labelledby={`proj-${project.id}`}>
                <SectionHeader
                  title={project.status}
                  count={`${doneCount}/${project.tasks.length} done`}
                  action={
                    <span className="font-mono text-[11px] text-muted-foreground">
                      {project.lastActivity}
                    </span>
                  }
                />

                <div className="rounded-xl border border-border bg-surface">
                  <div className="border-b border-border px-4 py-4 sm:px-5">
                    <div className="flex flex-wrap items-baseline justify-between gap-2">
                      <h3
                        id={`proj-${project.id}`}
                        className="text-base font-medium text-foreground"
                      >
                        {project.name}
                      </h3>
                      <span className="font-mono text-[11px] text-muted-foreground">
                        {project.sourceNote}
                      </span>
                    </div>
                    <p className="mt-1 text-sm text-muted-foreground">
                      {project.summary}
                    </p>
                  </div>

                  <div className="divide-y divide-border">
                    {project.tasks.map((task) => (
                      <button
                        key={task.id}
                        type="button"
                        onClick={() => toggleTask(project.id, task.id)}
                        aria-pressed={task.completed}
                        className="flex min-h-14 w-full items-center justify-between gap-3 px-4 py-3 text-left transition-colors hover:bg-surface-subtle/60 sm:px-5"
                      >
                        <div className="flex min-w-0 items-center gap-3">
                          <span
                            className={cn(
                              "flex size-5 shrink-0 items-center justify-center rounded-md border transition-colors",
                              task.completed
                                ? "border-lavender bg-lavender text-primary-foreground"
                                : "border-input bg-transparent"
                            )}
                          >
                            {task.completed && <Check className="size-3.5" />}
                          </span>
                          <span
                            className={cn(
                              "text-sm",
                              task.completed
                                ? "text-muted-foreground line-through"
                                : "text-foreground"
                            )}
                          >
                            {task.title}
                          </span>
                        </div>

                        <div className="flex shrink-0 items-center gap-2">
                          {task.threshold && !task.completed && (
                            <span
                              className={cn(
                                "rounded-md border px-2 py-0.5 font-mono text-[11px]",
                                task.threshold === "H-1"
                                  ? "border-destructive/40 bg-destructive/10 text-destructive"
                                  : task.threshold === "Today"
                                    ? "border-lavender/40 bg-lavender-soft text-foreground"
                                    : "border-border bg-surface-subtle text-muted-foreground"
                              )}
                            >
                              {task.threshold}
                            </span>
                          )}
                          <span className="hidden font-mono text-xs text-muted-foreground sm:inline">
                            {task.dueLabel}
                          </span>
                        </div>
                      </button>
                    ))}
                  </div>
                </div>
              </section>
            );
          })}
        </div>
      )}
    </PageContainer>
  );
}
