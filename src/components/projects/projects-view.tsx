"use client";

import * as React from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import {
  ArrowLeft,
  Check,
  ChevronRight,
  FolderKanban,
  Plus,
  Trash2,
  X,
} from "lucide-react";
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
type ProjectDetailTab = "overview" | "tasks" | "goals" | "documents" | "activity";

export function ProjectsView({ projects }: { projects: ProjectViewItem[] }) {
  const router = useRouter();
  const searchParams = useSearchParams();
  const selectedProjectId = searchParams.get("projectId");
  const [detailTab, setDetailTab] = React.useState<ProjectDetailTab>("tasks");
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
    setFeedback({ type: "ok", message: "Proyek berhasil dibuat." });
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
      setFeedback({ type: "ok", message: "Proyek dihapus." });
    }
  };

  const selectedProject = selectedProjectId
    ? projects.find((p) => p.id === selectedProjectId) ?? null
    : null;
  const displayProjects = selectedProject ? [selectedProject] : visibleProjects;

  return (
    <PageContainer className="space-y-8">
      <PageHeader
        meta={`${projects.length} proyek · ${totalOpenTasks} tugas terbuka`}
        badge="Aktif"
        title="Proyek"
        description="Pantau proyek personal, tugas, dan ambang tenggat deterministik."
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
                Tutup
              </>
            ) : (
              <>
                <Plus className="size-4" />
                Proyek Baru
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
            Proyek baru · Tersimpan di Neon PostgreSQL
          </p>
          <Input
            value={newProjectName}
            onChange={(e) => setNewProjectName(e.target.value)}
            placeholder="Nama proyek"
            aria-label="Nama proyek"
            className="min-h-11 bg-background"
          />
          <Input
            value={newProjectSummary}
            onChange={(e) => setNewProjectSummary(e.target.value)}
            placeholder="Ringkasan singkat (opsional)"
            aria-label="Ringkasan proyek"
            className="min-h-11 bg-background"
          />
          <div className="flex justify-end gap-2">
            <Button
              type="button"
              variant="ghost"
              onClick={() => setComposerOpen(false)}
              className="min-h-11"
            >
              Batalkan
            </Button>
            <Button
              type="submit"
              disabled={creatingProject || !newProjectName.trim()}
              className="min-h-11 px-4"
            >
              {creatingProject ? "Membuat..." : "Buat proyek"}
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
              Semua
            </TabsTrigger>
            <TabsTrigger
              value="Active"
              className="min-h-10 px-3 text-xs sm:text-sm"
            >
              Aktif
            </TabsTrigger>
            <TabsTrigger
              value="Monitoring"
              className="min-h-10 px-3 text-xs sm:text-sm"
            >
              Dipantau
            </TabsTrigger>
            <TabsTrigger
              value="Paused"
              className="min-h-10 px-3 text-xs sm:text-sm"
            >
              Dijeda
            </TabsTrigger>
          </TabsList>
        </Tabs>
      </div>

      {visibleProjects.length === 0 ? (
        <EmptyState
          icon={FolderKanban}
          title={
            projects.length === 0
              ? "Belum ada proyek"
              : "Tidak ada proyek di tampilan ini"
          }
          description={
            projects.length === 0
              ? "Buat proyek pertamamu untuk mengatur tugas dan tenggat waktu."
              : "Kembali ke Semua untuk melihat seluruh proyekmu."
          }
          action={
            projects.length === 0 ? (
              <Button
                type="button"
                onClick={() => setComposerOpen(true)}
                className="min-h-11 gap-2"
              >
                <Plus className="size-4" />
                Buat proyek pertama
              </Button>
            ) : (
              <Button
                type="button"
                variant="outline"
                onClick={() => setFilter("all")}
                className="min-h-11"
              >
                Tampilkan semua proyek
              </Button>
            )
          }
        />
      ) : !selectedProject ? (
        <div className="divide-y divide-border overflow-hidden rounded-xl border border-border bg-surface">
          {displayProjects.map((project) => {
            const doneCount = project.tasks.filter((t) => t.completed).length;
            const statusLabel =
              project.status === "Active"
                ? "Aktif"
                : project.status === "Monitoring"
                  ? "Dipantau"
                  : project.status === "Paused"
                    ? "Dijeda"
                    : project.status;
            const urgentCount = project.tasks.filter(
              (t) => !t.completed && (t.threshold === "Overdue" || t.threshold === "Today" || t.isPriority)
            ).length;

            return (
              <button
                key={project.id}
                type="button"
                onClick={() => {
                  setDetailTab("tasks");
                  router.push(`/projects?projectId=${project.id}`);
                }}
                className="flex min-h-14 w-full items-center justify-between gap-3 px-4 py-3.5 text-left transition-colors hover:bg-accent/60"
              >
                <div className="min-w-0 space-y-1">
                  <p className="truncate text-sm font-medium text-foreground">
                    {project.name}
                  </p>
                  <p className="flex flex-wrap items-center gap-2 font-mono text-[11px] text-muted-foreground">
                    <span>{statusLabel}</span>
                    <span>·</span>
                    <span>
                      {doneCount}/{project.tasks.length} tugas
                    </span>
                    {urgentCount > 0 && (
                      <>
                        <span>·</span>
                        <span className="text-destructive">
                          {urgentCount} perlu perhatian
                        </span>
                      </>
                    )}
                  </p>
                </div>
                <ChevronRight className="size-4 shrink-0 text-muted-foreground" />
              </button>
            );
          })}
        </div>
      ) : (
        <div className="space-y-6">
          <div className="flex items-center justify-between gap-2 border-b border-border pb-3">
            <Button
              type="button"
              variant="ghost"
              size="sm"
              onClick={() => router.push("/projects")}
              className="min-h-11 gap-2 px-2 text-sm font-medium"
            >
              <ArrowLeft className="size-4" />
              <span>Kembali ke Proyek</span>
            </Button>
          </div>

          <div
            className="flex gap-1.5 overflow-x-auto pb-1"
            role="tablist"
            aria-label="Detail proyek"
          >
            {(
              [
                ["overview", "Ringkasan"],
                ["tasks", "Tugas"],
                ["goals", "Target"],
                ["documents", "Dokumen"],
                ["activity", "Aktivitas"],
              ] as const
            ).map(([tabId, label]) => (
              <button
                key={tabId}
                type="button"
                role="tab"
                aria-selected={detailTab === tabId}
                onClick={() => setDetailTab(tabId)}
                className={cn(
                  "min-h-10 shrink-0 rounded-md border px-3 text-xs font-medium transition-colors",
                  detailTab === tabId
                    ? "border-primary bg-primary text-primary-foreground"
                    : "border-border bg-surface text-muted-foreground hover:text-foreground"
                )}
              >
                {label}
              </button>
            ))}
          </div>

          {detailTab === "goals" ? (
            <div className="rounded-xl border border-border bg-surface p-5 text-sm text-muted-foreground">
              <p className="mb-3">
                Target proyek terhubung dengan Target Saya di halaman Rekomendasi.
              </p>
              <Link
                href="/recommendations"
                className="inline-flex min-h-11 items-center rounded-lg border border-border px-3.5 text-xs font-medium text-foreground hover:bg-accent"
              >
                Buka Target Saya
              </Link>
            </div>
          ) : detailTab === "documents" ? (
            <div className="rounded-xl border border-border bg-surface p-5 text-sm text-muted-foreground">
              <p className="mb-3">
                Dokumen yang terkait dengan proyek ini tersedia di Pustaka Dokumen Ingatan.
              </p>
              <Link
                href="/memory"
                className="inline-flex min-h-11 items-center rounded-lg border border-border px-3.5 text-xs font-medium text-foreground hover:bg-accent"
              >
                Buka Dokumen di Ingatan
              </Link>
            </div>
          ) : detailTab === "activity" ? (
            <div className="rounded-xl border border-border bg-surface p-5 text-sm text-muted-foreground">
              <p className="mb-3">
                Riwayat aktivitas dan eksekusi agen untuk proyek ini tercatat di Riwayat Pekerjaan.
              </p>
              <Link
                href="/activity"
                className="inline-flex min-h-11 items-center rounded-lg border border-border px-3.5 text-xs font-medium text-foreground hover:bg-accent"
              >
                Buka Riwayat Pekerjaan
              </Link>
            </div>
          ) : (
            <div className="space-y-10">
          {[selectedProject].map((project) => {
            const doneCount = project.tasks.filter((t) => t.completed).length;

            return (
              <section key={project.id} aria-labelledby={`proj-${project.id}`}>
                <SectionHeader
                  title={
                    project.status === "Active"
                      ? "Aktif"
                      : project.status === "Monitoring"
                        ? "Dipantau"
                        : project.status === "Paused"
                          ? "Dijeda"
                          : project.status
                  }
                  count={`${doneCount}/${project.tasks.length} selesai`}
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
                        aria-label={`Status untuk ${project.name}`}
                        className="min-h-11 rounded-lg border border-input bg-background px-2.5 font-mono text-xs text-foreground"
                      >
                        <option value="Active">Aktif</option>
                        <option value="Monitoring">Dipantau</option>
                        <option value="Paused">Dijeda</option>
                      </select>

                      <Button
                        type="button"
                        variant="ghost"
                        size="icon"
                        disabled={busyId === `del-${project.id}`}
                        onClick={() => handleDeleteProject(project.id)}
                        aria-label={`Hapus proyek ${project.name}`}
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
                        Belum ada tugas di proyek ini.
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
                                {task.threshold === "Overdue"
                                  ? "Terlambat"
                                  : task.threshold === "Today"
                                    ? "Hari ini"
                                    : task.threshold === "H-1"
                                      ? "Besok"
                                      : "Mendatang"}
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
                              aria-label={`Hapus tugas ${task.title}`}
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
                      placeholder="Tambah tugas..."
                      aria-label={`Tugas baru untuk ${project.name}`}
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
                        aria-label={`Tanggal tenggat untuk ${project.name}`}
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
                        <span>Tambah</span>
                      </Button>
                    </div>
                  </form>
                </div>
              </section>
            );
          })}
            </div>
          )}
        </div>
      )}
    </PageContainer>
  );
}
