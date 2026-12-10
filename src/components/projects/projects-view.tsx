"use client";

import * as React from "react";
import { Check, FolderKanban, Plus, Trash2, X } from "lucide-react";
import { PageContainer } from "@/components/layout/page-container";
import { PageHeader } from "@/components/shared/page-header";
import { SectionHeader } from "@/components/shared/section-header";
import { EmptyState } from "@/components/shared/empty-state";
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  createProjectAction,
  createTaskAction,
  deleteProjectAction,
  deleteTaskAction,
  toggleTaskAction,
  updateProjectStatusAction,
} from "@/lib/workspace/actions";
import { cn } from "cn";

export interface ProjectTaskView {
  id: string;
  title: string;
  dueLabel: string;
  threshold: "Overdue" | "Today" | "H-1" | "Upcoming" | null;
  completed: boolean;
  isPriority: boolean;
}

export interface ProjectViewItem {
  id: string;
  name: string;
  summary: string;
  status: string;
  lastActivity: string;
  tasks: ProjectTaskView[];
}

type ProjectFilter = "all" | "Active" | "Monitoring" | "Paused";

export function ProjectsView({ projects }: { projects: ProjectViewItem[] }) {
  const [filter, setFilter] = React.useState<ProjectFilter>("all");
  const [composerOpen, setComposerOpen] = React.useState(false);

  const [newProjectName, setNewProjectName] = React.useState("");
  const [newProjectSummary, setNewProjectSummary] = React.useState("");
  const [creatingProject, setCreatingProject] = React.useState(false);

  const [taskInputs, setTaskInputs] = React.useState<Record<string, string>>(
    {}
  );
  const [taskDueInputs, setTaskDueInputs] = React.useState<
    Record<string, string>
  >({});
  const [busyId, setBusyId] = React.useState<string | null>(null);
  const [feedback, setFeedback] = React.useState<{
    type: "ok" | "error";
    message: string;
  } | null>(null);

  const visibleProjects = React.useMemo(() => {
    if (filter === "all") return projects;
    return projects.filter((project) => project.status === filter);
  }, [projects, filter]);

  const totalOpenTasks = projects.reduce(
    (sum, project) => sum + project.tasks.filter((t) => !t.completed).length,
    0
  );

  const handleCreateProject = async (
    event: React.FormEvent<HTMLFormElement>
  ) => {
    event.preventDefault();
    if (!newProjectName.trim()) return;

    setCreatingProject(true);
    setFeedback(null);
    const result = await createProjectAction({
      name: newProjectName,
      summary: newProjectSummary,
      status: "Active",
    });
    setCreatingProject(false);

    if (!result.ok) {
      setFeedback({ type: "error", message: result.error });
      return;
    }

    setNewProjectName("");
    setNewProjectSummary("");
    setComposerOpen(false);
    setFeedback({ type: "ok", message: "Project created." });
  };

  const handleAddTask = async (
    event: React.FormEvent<HTMLFormElement>,
    projectId: string
  ) => {
    event.preventDefault();
    const title = (taskInputs[projectId] ?? "").trim();
    if (!title) return;

    setBusyId(`add-${projectId}`);
    setFeedback(null);
    const result = await createTaskAction({
      title,
      projectId,
      dueAt: taskDueInputs[projectId] || null,
    });
    setBusyId(null);

    if (!result.ok) {
      setFeedback({ type: "error", message: result.error });
      return;
    }

    setTaskInputs((prev) => ({ ...prev, [projectId]: "" }));
    setTaskDueInputs((prev) => ({ ...prev, [projectId]: "" }));
  };

  const handleToggleTask = async (taskId: string) => {
    setBusyId(taskId);
    setFeedback(null);
    const result = await toggleTaskAction({ taskId });
    setBusyId(null);
    if (!result.ok) {
      setFeedback({ type: "error", message: result.error });
    }
  };

  const handleDeleteTask = async (taskId: string) => {
    setBusyId(taskId);
    setFeedback(null);
    const result = await deleteTaskAction({ taskId });
    setBusyId(null);
    if (!result.ok) {
      setFeedback({ type: "error", message: result.error });
    }
  };

  const handleStatusChange = async (projectId: string, status: string) => {
    setBusyId(`status-${projectId}`);
    setFeedback(null);
    const result = await updateProjectStatusAction({ projectId, status });
    setBusyId(null);
    if (!result.ok) {
      setFeedback({ type: "error", message: result.error });
    }
  };

  const handleDeleteProject = async (projectId: string) => {
    setBusyId(`del-${projectId}`);
    setFeedback(null);
    const result = await deleteProjectAction({ projectId });
    setBusyId(null);
    if (!result.ok) {
      setFeedback({ type: "error", message: result.error });
    } else {
      setFeedback({ type: "ok", message: "Project deleted." });
    }
  };

  return (
    <PageContainer className="space-y-8">
      <PageHeader
        meta={`${projects.length} projects · ${totalOpenTasks} open tasks`}
        badge="Neon Connected"
        title="Projects"
        description="Track personal workstreams, tasks, and deterministic deadline thresholds."
        actions={
          <Button
            type="button"
            variant={composerOpen ? "outline" : "default"}
            onClick={() => setComposerOpen((prev) => !prev)}
            className="min-h-11 gap-2 px-4"
          >
            {composerOpen ? (
              <>
                <X className="size-4" />
                Close
              </>
            ) : (
              <>
                <Plus className="size-4" />
                New project
              </>
            )}
          </Button>
        }
      />

      {feedback && (
        <div
          role={feedback.type === "error" ? "alert" : "status"}
          className={cn(
            "rounded-lg border px-3.5 py-2.5 font-mono text-xs",
            feedback.type === "error"
              ? "border-destructive/40 bg-destructive/10 text-destructive"
              : "border-lavender/40 bg-lavender-soft text-foreground"
          )}
        >
          {feedback.message}
        </div>
      )}

      {composerOpen && (
        <form
          onSubmit={handleCreateProject}
          className="space-y-3 rounded-xl border border-border bg-surface p-4 sm:p-5"
        >
          <p className="font-mono text-[11px] text-muted-foreground">
            New project · Persisted to Neon PostgreSQL
          </p>
          <Input
            value={newProjectName}
            onChange={(e) => setNewProjectName(e.target.value)}
            placeholder="Project name"
            aria-label="Project name"
            className="min-h-11 bg-background"
          />
          <Input
            value={newProjectSummary}
            onChange={(e) => setNewProjectSummary(e.target.value)}
            placeholder="Brief summary (optional)"
            aria-label="Project summary"
            className="min-h-11 bg-background"
          />
          <div className="flex justify-end gap-2">
            <Button
              type="button"
              variant="ghost"
              onClick={() => setComposerOpen(false)}
              className="min-h-11"
            >
              Cancel
            </Button>
            <Button
              type="submit"
              disabled={creatingProject || !newProjectName.trim()}
              className="min-h-11 px-4"
            >
              {creatingProject ? "Creating..." : "Create project"}
            </Button>
          </div>
        </form>
      )}

      <div className="overflow-x-auto pb-1">
        <Tabs
          value={filter}
          onValueChange={(value) => setFilter(value as ProjectFilter)}
        >
          <TabsList className="h-auto flex-nowrap gap-1 bg-surface-subtle p-1">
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
            <TabsTrigger
              value="Paused"
              className="min-h-10 px-3 text-xs sm:text-sm"
            >
              Paused
            </TabsTrigger>
          </TabsList>
        </Tabs>
      </div>

      {visibleProjects.length === 0 ? (
        <EmptyState
          icon={FolderKanban}
          title={
            projects.length === 0
              ? "No projects yet"
              : "No projects in this view"
          }
          description={
            projects.length === 0
              ? "Create your first personal project to organize tasks and deadlines."
              : "Switch back to All to inspect your projects."
          }
          action={
            projects.length === 0 ? (
              <Button
                type="button"
                onClick={() => setComposerOpen(true)}
                className="min-h-11 gap-2"
              >
                <Plus className="size-4" />
                Create first project
              </Button>
            ) : (
              <Button
                type="button"
                variant="outline"
                onClick={() => setFilter("all")}
                className="min-h-11"
              >
                Show all projects
              </Button>
            )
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
                  <div className="flex flex-col gap-3 border-b border-border px-4 py-4 sm:flex-row sm:items-start sm:justify-between sm:px-5">
                    <div className="min-w-0 space-y-1">
                      <h3
                        id={`proj-${project.id}`}
                        className="text-base font-medium text-foreground"
                      >
                        {project.name}
                      </h3>
                      {project.summary && (
                        <p className="text-sm text-muted-foreground">
                          {project.summary}
                        </p>
                      )}
                    </div>

                    <div className="flex shrink-0 items-center gap-2">
                      <select
                        value={project.status}
                        disabled={busyId === `status-${project.id}`}
                        onChange={(e) =>
                          handleStatusChange(project.id, e.target.value)
                        }
                        aria-label={`Status for ${project.name}`}
                        className="min-h-11 rounded-lg border border-input bg-background px-2.5 font-mono text-xs text-foreground"
                      >
                        <option value="Active">Active</option>
                        <option value="Monitoring">Monitoring</option>
                        <option value="Paused">Paused</option>
                      </select>

                      <Button
                        type="button"
                        variant="ghost"
                        size="icon"
                        disabled={busyId === `del-${project.id}`}
                        onClick={() => handleDeleteProject(project.id)}
                        aria-label={`Delete project ${project.name}`}
                        className="min-h-11 min-w-11 text-muted-foreground hover:text-destructive"
                      >
                        <Trash2 className="size-4" />
                      </Button>
                    </div>
                  </div>

                  {/* Task list */}
                  <div className="divide-y divide-border">
                    {project.tasks.length === 0 ? (
                      <p className="px-4 py-4 text-xs text-muted-foreground sm:px-5">
                        No tasks in this project yet.
                      </p>
                    ) : (
                      project.tasks.map((task) => (
                        <div
                          key={task.id}
                          className="flex min-h-14 items-center justify-between gap-2 px-4 py-2.5 sm:px-5"
                        >
                          <button
                            type="button"
                            disabled={busyId === task.id}
                            onClick={() => handleToggleTask(task.id)}
                            aria-pressed={task.completed}
                            className="flex min-h-11 min-w-0 flex-1 items-center gap-3 text-left"
                          >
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
                                "truncate text-sm",
                                task.completed
                                  ? "text-muted-foreground line-through"
                                  : "text-foreground"
                              )}
                            >
                              {task.title}
                            </span>
                          </button>

                          <div className="flex shrink-0 items-center gap-1.5">
                            {task.threshold && !task.completed && (
                              <span
                                className={cn(
                                  "rounded-md border px-2 py-0.5 font-mono text-[11px]",
                                  task.threshold === "Overdue" ||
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
                            <Button
                              type="button"
                              variant="ghost"
                              size="icon"
                              disabled={busyId === task.id}
                              onClick={() => handleDeleteTask(task.id)}
                              aria-label={`Delete task ${task.title}`}
                              className="min-h-11 min-w-11 text-muted-foreground hover:text-destructive"
                            >
                              <Trash2 className="size-3.5" />
                            </Button>
                          </div>
                        </div>
                      ))
                    )}
                  </div>

                  {/* Inline add task form */}
                  <form
                    onSubmit={(e) => handleAddTask(e, project.id)}
                    className="flex flex-col gap-2 border-t border-border bg-surface-subtle/50 p-3 sm:flex-row sm:px-5"
                  >
                    <Input
                      value={taskInputs[project.id] ?? ""}
                      onChange={(e) =>
                        setTaskInputs((prev) => ({
                          ...prev,
                          [project.id]: e.target.value,
                        }))
                      }
                      placeholder="Add a task..."
                      aria-label={`New task for ${project.name}`}
                      className="min-h-11 flex-1 bg-background"
                    />
                    <div className="flex gap-2">
                      <Input
                        type="date"
                        value={taskDueInputs[project.id] ?? ""}
                        onChange={(e) =>
                          setTaskDueInputs((prev) => ({
                            ...prev,
                            [project.id]: e.target.value,
                          }))
                        }
                        aria-label={`Due date for ${project.name}`}
                        className="min-h-11 w-full bg-background sm:w-40"
                      />
                      <Button
                        type="submit"
                        disabled={
                          busyId === `add-${project.id}` ||
                          !(taskInputs[project.id] ?? "").trim()
                        }
                        className="min-h-11 shrink-0 gap-1.5 px-3.5"
                      >
                        <Plus className="size-4" />
                        <span>Add</span>
                      </Button>
                    </div>
                  </form>
                </div>
              </section>
            );
          })}
        </div>
      )}
    </PageContainer>
  );
}
