"use client";

import * as React from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  ArrowLeft,
  Bookmark,
  Calendar,
  Check,
  ExternalLink,
  Pencil,
  Plus,
  Sparkles,
  Trash2,
} from "lucide-react";
import { PageContainer } from "@/components/layout/page-container";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
} from "@/components/ui/sheet";
import type { DailyProgressMetrics } from "@/core/tasks/daily-tasks-pure";
import {
  createMemoryAction,
  createTaskAction,
  deleteMemoryAction,
  deleteProjectAction,
  scheduleTaskToCalendarAction,
  toggleTaskAction,
  updateProjectAction,
} from "@/lib/workspace/actions";
import { cn } from "cn";

type WorkspaceTab = "summary" | "tasks" | "memories" | "agenda" | "activity";

interface ProjectWorkspaceViewProps {
  todayDateKey: string;
  project: {
    id: string;
    name: string;
    summary: string;
    status: string;
    updatedAtLabel: string;
  };
  progress: DailyProgressMetrics;
  tasks: Array<{
    id: string;
    title: string;
    description: string | null;
    scheduledDate: string | null;
    completed: boolean;
    status: string;
    isPriority: boolean;
    dueLabel: string | null;
    googleCalendarEventId: string | null;
    googleCalendarHtmlLink: string | null;
  }>;
  memories: Array<{
    id: string;
    title: string;
    content: string;
    tags: string[];
    updatedAtLabel: string;
  }>;
  relatedAgenda: Array<{
    id: string;
    title: string;
    summary: string;
    url: string | null;
    occurredAtLabel: string;
  }>;
  recentActivities: Array<{
    id: string;
    title: string;
    detail: string;
    timestampLabel: string;
  }>;
}

const TABS: Array<{ id: WorkspaceTab; label: string }> = [
  { id: "summary", label: "Ringkasan" },
  { id: "tasks", label: "Tugas" },
  { id: "memories", label: "Ingatan" },
  { id: "agenda", label: "Agenda" },
  { id: "activity", label: "Aktivitas" },
];

export function ProjectWorkspaceView({
  todayDateKey,
  project,
  progress,
  tasks,
  memories,
  relatedAgenda,
  recentActivities,
}: ProjectWorkspaceViewProps) {
  const router = useRouter();
  const [activeTab, setActiveTab] = React.useState<WorkspaceTab>("summary");
  const [busy, setBusy] = React.useState(false);
  const [feedback, setFeedback] = React.useState<{
    type: "ok" | "error";
    message: string;
  } | null>(null);

  // Add Task
  const [newTaskTitle, setNewTaskTitle] = React.useState("");
  const [newTaskDate, setNewTaskDate] = React.useState(todayDateKey);

  // Add Memory
  const [memTitle, setMemTitle] = React.useState("");
  const [memContent, setMemContent] = React.useState("");

  // Edit Project Sheet
  const [editProjectOpen, setEditProjectOpen] = React.useState(false);
  const [projName, setProjName] = React.useState(project.name);
  const [projSummary, setProjSummary] = React.useState(project.summary);
  const [projStatus, setProjStatus] = React.useState(project.status);
  const [deleteConfirmOpen, setDeleteConfirmOpen] = React.useState(false);

  // Schedule Task to Google Calendar Sheet
  const [scheduleTask, setScheduleTask] = React.useState<{
    id: string;
    title: string;
    date: string;
  } | null>(null);
  const [schedDate, setSchedDate] = React.useState(todayDateKey);
  const [schedStart, setSchedStart] = React.useState("10:00");
  const [schedEnd, setSchedEnd] = React.useState("11:00");
  const [schedReminder, setSchedReminder] = React.useState("30");

  const nextDeadlineTask = tasks.find((t) => !t.completed && t.dueLabel);

  const handleAddTask = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    if (!newTaskTitle.trim() || busy) return;
    setBusy(true);
    setFeedback(null);
    const res = await createTaskAction({
      title: newTaskTitle.trim(),
      projectId: project.id,
      scheduledDate: newTaskDate,
    });
    setBusy(false);
    if (!res.ok) {
      setFeedback({ type: "error", message: res.error });
      return;
    }
    setNewTaskTitle("");
    setFeedback({
      type: "ok",
      message: "Tugas proyek ditambahkan dan tersinkron ke Daily To-Do.",
    });
    router.refresh();
  };

  const handleToggleTask = async (taskId: string) => {
    setBusy(true);
    const res = await toggleTaskAction({ taskId });
    setBusy(false);
    if (!res.ok) setFeedback({ type: "error", message: res.error });
    else router.refresh();
  };

  const handleAddMemory = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    if (!memTitle.trim() || !memContent.trim() || busy) return;
    setBusy(true);
    setFeedback(null);
    const res = await createMemoryAction({
      title: memTitle.trim(),
      content: memContent.trim(),
      projectId: project.id,
      source: "Manual",
    });
    setBusy(false);
    if (!res.ok) {
      setFeedback({ type: "error", message: res.error });
      return;
    }
    setMemTitle("");
    setMemContent("");
    setFeedback({ type: "ok", message: "Ingatan proyek disimpan." });
    router.refresh();
  };

  const handleDeleteMemory = async (memoryId: string) => {
    setBusy(true);
    const res = await deleteMemoryAction({ memoryId });
    setBusy(false);
    if (!res.ok) setFeedback({ type: "error", message: res.error });
    else router.refresh();
  };

  const handleSaveProject = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    if (!projName.trim() || busy) return;
    setBusy(true);
    const res = await updateProjectAction({
      projectId: project.id,
      name: projName.trim(),
      summary: projSummary.trim(),
      status: projStatus,
    });
    setBusy(false);
    if (!res.ok) {
      setFeedback({ type: "error", message: res.error });
      return;
    }
    setEditProjectOpen(false);
    setFeedback({ type: "ok", message: "Proyek diperbarui." });
    router.refresh();
  };

  const handleDeleteProject = async () => {
    setBusy(true);
    const res = await deleteProjectAction({ projectId: project.id });
    setBusy(false);
    if (!res.ok) {
      setFeedback({ type: "error", message: res.error });
      setDeleteConfirmOpen(false);
      return;
    }
    router.push("/projects");
    router.refresh();
  };

  const handleScheduleConfirm = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    if (!scheduleTask || busy) return;
    setBusy(true);
    setFeedback(null);
    const res = await scheduleTaskToCalendarAction({
      taskId: scheduleTask.id,
      date: schedDate,
      startTime: schedStart,
      endTime: schedEnd,
      reminderMinutes:
        schedReminder === "none" ? null : Number.parseInt(schedReminder, 10),
    });
    setBusy(false);
    if (!res.ok) {
      setFeedback({ type: "error", message: res.error });
      return;
    }
    setScheduleTask(null);
    setFeedback({
      type: "ok",
      message: "Tugas berhasil dijadwalkan ke Google Calendar.",
    });
    router.refresh();
  };

  return (
    <PageContainer
      size="wide"
      className="space-y-4 px-4 pb-28 md:space-y-6 md:px-6 md:pb-12"
    >
      {/* Header */}
      <header className="flex items-center justify-between gap-2 pt-1">
        <div className="flex min-w-0 items-center gap-2.5">
          <Link
            href="/projects"
            aria-label="Kembali ke Proyek"
            className="inline-flex size-10 shrink-0 items-center justify-center rounded-full border border-border bg-surface text-foreground hover:bg-surface-subtle"
          >
            <ArrowLeft className="size-4" />
          </Link>
          <div className="min-w-0">
            <h1 className="truncate text-lg font-semibold tracking-tight text-foreground">
              {project.name}
            </h1>
            <p className="text-xs text-muted-foreground">
              {project.status} · {progress.completed}/{progress.total} tugas (
              {progress.percent}%)
            </p>
          </div>
        </div>

        <div className="flex shrink-0 items-center gap-1.5">
          <Link
            href={`/assistant?projectId=${encodeURIComponent(project.id)}`}
            className="inline-flex h-9 items-center gap-1.5 rounded-full bg-primary px-3 text-xs font-medium text-primary-foreground"
          >
            <Sparkles className="size-3.5" />
            <span className="hidden sm:inline">Tanya JAWIR</span>
          </Link>
          <Button
            type="button"
            size="icon"
            variant="outline"
            aria-label="Edit proyek"
            onClick={() => setEditProjectOpen(true)}
            className="size-9 rounded-full"
          >
            <Pencil className="size-4" />
          </Button>
        </div>
      </header>

      {/* Segmented Tabs */}
      <div className="flex gap-1.5 overflow-x-auto pb-1">
        {TABS.map((tab) => (
          <button
            key={tab.id}
            type="button"
            onClick={() => setActiveTab(tab.id)}
            className={cn(
              "shrink-0 rounded-full px-3.5 py-1.5 text-xs font-medium transition-colors",
              activeTab === tab.id
                ? "bg-primary text-primary-foreground"
                : "border border-border bg-surface text-muted-foreground hover:text-foreground"
            )}
          >
            {tab.label}
          </button>
        ))}
      </div>

      {feedback && (
        <p
          className={cn(
            "rounded-xl border px-3.5 py-2.5 text-xs",
            feedback.type === "error"
              ? "border-destructive/40 bg-destructive/5 text-destructive"
              : "border-border bg-surface text-foreground"
          )}
        >
          {feedback.message}
        </p>
      )}

      {/* Tab: Ringkasan */}
      {activeTab === "summary" && (
        <section className="space-y-4">
          <div className="rounded-xl border border-border bg-surface p-4 space-y-3">
            <div className="flex items-center justify-between">
              <span className="text-xs font-medium text-muted-foreground">
                Progres Checklist Tugas
              </span>
              <span className="font-mono text-sm font-semibold text-primary tabular-nums">
                {progress.percent}%
              </span>
            </div>
            <div className="h-2 w-full overflow-hidden rounded-full bg-muted">
              <div
                className="h-full rounded-full bg-primary transition-all"
                style={{ width: `${progress.percent}%` }}
              />
            </div>
            <p className="text-[11px] text-muted-foreground">
              Menampilkan rasio penyelesaian checklist ({progress.completed} dari{" "}
              {progress.total} tugas aktif), bukan perkiraan keberhasilan tujuan
              keseluruhan.
            </p>
            {project.summary && (
              <p className="border-t border-border pt-3 text-sm text-foreground">
                {project.summary}
              </p>
            )}
          </div>

          <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
            <div className="rounded-xl border border-border bg-surface p-3.5">
              <p className="text-xs text-muted-foreground">Tugas Tersisa</p>
              <p className="mt-1 font-mono text-lg font-semibold text-foreground tabular-nums">
                {progress.pending}
              </p>
            </div>
            <div className="rounded-xl border border-border bg-surface p-3.5">
              <p className="text-xs text-muted-foreground">Ingatan Proyek</p>
              <p className="mt-1 font-mono text-lg font-semibold text-foreground tabular-nums">
                {memories.length}
              </p>
            </div>
            <div className="col-span-2 rounded-xl border border-border bg-surface p-3.5 sm:col-span-1">
              <p className="text-xs text-muted-foreground">Deadline Terdekat</p>
              <p className="mt-1 truncate text-xs font-medium text-foreground">
                {nextDeadlineTask
                  ? `${nextDeadlineTask.title} (${nextDeadlineTask.dueLabel})`
                  : "Belum ada"}
              </p>
            </div>
          </div>
        </section>
      )}

      {/* Tab: Tugas */}
      {activeTab === "tasks" && (
        <section className="space-y-3">
          <form
            onSubmit={handleAddTask}
            className="flex flex-wrap items-center gap-2 rounded-xl border border-border bg-surface p-3"
          >
            <Input
              value={newTaskTitle}
              onChange={(e) => setNewTaskTitle(e.target.value)}
              placeholder="Tambah tugas proyek..."
              className="h-9 flex-1 bg-surface-subtle text-sm"
            />
            <Input
              type="date"
              value={newTaskDate}
              onChange={(e) => setNewTaskDate(e.target.value)}
              className="h-9 w-36 bg-surface-subtle text-xs"
            />
            <Button
              type="submit"
              size="sm"
              disabled={busy || !newTaskTitle.trim()}
              className="h-9 bg-primary px-3 text-xs text-primary-foreground"
            >
              <Plus className="size-4" />
            </Button>
          </form>

          {tasks.length === 0 ? (
            <p className="rounded-xl border border-border bg-surface p-6 text-center text-xs text-muted-foreground">
              Belum ada tugas pada proyek ini.
            </p>
          ) : (
            <ul className="divide-y divide-border rounded-xl border border-border bg-surface">
              {tasks.map((task) => (
                <li
                  key={task.id}
                  className="flex items-center justify-between gap-2 p-3.5"
                >
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => handleToggleTask(task.id)}
                    className="flex min-w-0 flex-1 items-center gap-2.5 text-left"
                  >
                    <span
                      className={cn(
                        "flex size-5 shrink-0 items-center justify-center rounded border",
                        task.completed
                          ? "border-primary bg-primary text-primary-foreground"
                          : "border-border bg-background"
                      )}
                    >
                      {task.completed && <Check className="size-3" />}
                    </span>
                    <div className="min-w-0">
                      <p
                        className={cn(
                          "truncate text-sm",
                          task.completed
                            ? "text-muted-foreground line-through"
                            : "font-medium text-foreground"
                        )}
                      >
                        {task.title}
                      </p>
                      <p className="text-[11px] text-muted-foreground">
                        {task.scheduledDate ?? "Tanpa tanggal"}
                        {task.dueLabel ? ` · ${task.dueLabel}` : ""}
                      </p>
                    </div>
                  </button>

                  {task.googleCalendarHtmlLink ? (
                    <a
                      href={task.googleCalendarHtmlLink}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex shrink-0 items-center gap-1 rounded-full bg-success-container px-2.5 py-1 text-[11px] font-medium text-success"
                    >
                      <Calendar className="size-3" />
                      <span>Terjadwal</span>
                      <ExternalLink className="size-2.5" />
                    </a>
                  ) : (
                    !task.completed && (
                      <Button
                        type="button"
                        size="sm"
                        variant="outline"
                        onClick={() => {
                          setScheduleTask({
                            id: task.id,
                            title: task.title,
                            date: task.scheduledDate || todayDateKey,
                          });
                          setSchedDate(task.scheduledDate || todayDateKey);
                        }}
                        className="h-8 shrink-0 gap-1 rounded-full px-2.5 text-[11px]"
                      >
                        <Calendar className="size-3" />
                        <span>Jadwalkan</span>
                      </Button>
                    )
                  )}
                </li>
              ))}
            </ul>
          )}
        </section>
      )}

      {/* Tab: Ingatan Proyek */}
      {activeTab === "memories" && (
        <section className="space-y-3">
          <form
            onSubmit={handleAddMemory}
            className="space-y-2 rounded-xl border border-border bg-surface p-3.5"
          >
            <Input
              value={memTitle}
              onChange={(e) => setMemTitle(e.target.value)}
              placeholder="Judul ingatan proyek (mis. Brand Guideline)"
              className="h-9 bg-surface-subtle text-sm"
            />
            <textarea
              rows={2}
              value={memContent}
              onChange={(e) => setMemContent(e.target.value)}
              placeholder="Isi konteks, keputusan, atau brief proyek..."
              className="w-full rounded-lg border border-border bg-surface-subtle px-3 py-2 text-xs text-foreground"
            />
            <div className="flex justify-end">
              <Button
                type="submit"
                size="sm"
                disabled={busy || !memTitle.trim() || !memContent.trim()}
                className="h-8 bg-primary px-3 text-xs text-primary-foreground"
              >
                Simpan Ingatan Proyek
              </Button>
            </div>
          </form>

          {memories.length === 0 ? (
            <p className="rounded-xl border border-border bg-surface p-6 text-center text-xs text-muted-foreground">
              Belum ada ingatan khusus untuk proyek ini.
            </p>
          ) : (
            <ul className="space-y-2">
              {memories.map((mem) => (
                <li
                  key={mem.id}
                  className="rounded-xl border border-border bg-surface p-3.5"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="flex items-center gap-1.5">
                      <Bookmark className="size-3.5 text-primary" />
                      <p className="text-sm font-semibold text-foreground">
                        {mem.title}
                      </p>
                    </div>
                    <Button
                      type="button"
                      size="icon"
                      variant="ghost"
                      disabled={busy}
                      onClick={() => handleDeleteMemory(mem.id)}
                      aria-label={`Hapus ${mem.title}`}
                      className="size-7 text-muted-foreground hover:text-destructive"
                    >
                      <Trash2 className="size-3.5" />
                    </Button>
                  </div>
                  <p className="mt-1 text-xs leading-relaxed text-muted-foreground">
                    {mem.content}
                  </p>
                </li>
              ))}
            </ul>
          )}
        </section>
      )}

      {/* Tab: Agenda */}
      {activeTab === "agenda" && (
        <section className="space-y-3">
          <div className="flex justify-end">
            <Link
              href="/agenda?new=1"
              className="inline-flex h-9 items-center gap-1.5 rounded-full bg-primary px-3.5 text-xs font-medium text-primary-foreground"
            >
              <Plus className="size-3.5" />
              <span>Tambah Agenda</span>
            </Link>
          </div>
          {relatedAgenda.length === 0 ? (
            <p className="rounded-xl border border-border bg-surface p-6 text-center text-xs text-muted-foreground">
              Belum ada agenda Google Calendar yang terhubung dengan proyek ini.
            </p>
          ) : (
            <ul className="divide-y divide-border rounded-xl border border-border bg-surface">
              {relatedAgenda.map((ev) => (
                <li
                  key={ev.id}
                  className="flex items-center justify-between gap-2 p-3.5"
                >
                  <div className="min-w-0">
                    <p className="truncate text-sm font-medium text-foreground">
                      {ev.title}
                    </p>
                    <p className="text-xs text-muted-foreground">
                      {ev.occurredAtLabel}
                    </p>
                  </div>
                  {ev.url && (
                    <a
                      href={ev.url}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="shrink-0 text-xs font-medium text-primary hover:underline"
                    >
                      Buka
                    </a>
                  )}
                </li>
              ))}
            </ul>
          )}
        </section>
      )}

      {/* Tab: Aktivitas */}
      {activeTab === "activity" && (
        <section>
          {recentActivities.length === 0 ? (
            <p className="rounded-xl border border-border bg-surface p-6 text-center text-xs text-muted-foreground">
              Belum ada aktivitas tercatat untuk proyek ini.
            </p>
          ) : (
            <ul className="divide-y divide-border rounded-xl border border-border bg-surface">
              {recentActivities.map((act) => (
                <li key={act.id} className="p-3.5">
                  <p className="text-xs font-medium text-foreground">
                    {act.title}
                  </p>
                  <p className="mt-0.5 text-[11px] text-muted-foreground">
                    {act.timestampLabel}
                  </p>
                </li>
              ))}
            </ul>
          )}
        </section>
      )}

      {/* Edit Project Sheet */}
      <Sheet open={editProjectOpen} onOpenChange={setEditProjectOpen}>
        <SheetContent
          side="bottom"
          className="max-h-[85dvh] overflow-y-auto rounded-t-2xl px-4 pb-8 pt-6 sm:mx-auto sm:max-w-lg"
        >
          <SheetHeader className="text-left">
            <SheetTitle>Edit Proyek</SheetTitle>
            <SheetDescription>
              Perbarui nama, deskripsi, atau status proyek.
            </SheetDescription>
          </SheetHeader>
          <form onSubmit={handleSaveProject} className="mt-4 space-y-3">
            <div>
              <label className="mb-1 block text-xs font-medium">Nama</label>
              <Input
                required
                value={projName}
                onChange={(e) => setProjName(e.target.value)}
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium">
                Deskripsi
              </label>
              <textarea
                rows={3}
                value={projSummary}
                onChange={(e) => setProjSummary(e.target.value)}
                className="w-full rounded-lg border border-border bg-background px-3 py-2 text-sm"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium">Status</label>
              <select
                value={projStatus}
                onChange={(e) => setProjStatus(e.target.value)}
                className="h-10 w-full rounded-lg border border-border bg-background px-2.5 text-sm"
              >
                <option value="Active">Active</option>
                <option value="Monitoring">Monitoring</option>
                <option value="Paused">Paused</option>
                <option value="Completed">Completed</option>
                <option value="Archived">Archived</option>
              </select>
            </div>
            <div className="flex items-center justify-between pt-2">
              <Button
                type="button"
                variant="destructive"
                size="sm"
                onClick={() => setDeleteConfirmOpen(true)}
              >
                Hapus Proyek
              </Button>
              <Button
                type="submit"
                disabled={busy}
                className="bg-primary text-primary-foreground"
              >
                Simpan
              </Button>
            </div>
          </form>
        </SheetContent>
      </Sheet>

      {/* Schedule Task to Google Calendar Sheet */}
      <Sheet
        open={Boolean(scheduleTask)}
        onOpenChange={(open) => {
          if (!open) setScheduleTask(null);
        }}
      >
        <SheetContent
          side="bottom"
          className="max-h-[85dvh] overflow-y-auto rounded-t-2xl px-4 pb-8 pt-6 sm:mx-auto sm:max-w-lg"
        >
          <SheetHeader className="text-left">
            <SheetTitle>Jadwalkan ke Google Calendar</SheetTitle>
            <SheetDescription>{scheduleTask?.title}</SheetDescription>
          </SheetHeader>
          <form onSubmit={handleScheduleConfirm} className="mt-4 space-y-3">
            <div>
              <label className="mb-1 block text-xs font-medium">Tanggal</label>
              <Input
                type="date"
                required
                value={schedDate}
                onChange={(e) => setSchedDate(e.target.value)}
              />
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="mb-1 block text-xs font-medium">
                  Mulai (WIB)
                </label>
                <Input
                  type="time"
                  required
                  value={schedStart}
                  onChange={(e) => setSchedStart(e.target.value)}
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-medium">
                  Selesai (WIB)
                </label>
                <Input
                  type="time"
                  required
                  value={schedEnd}
                  onChange={(e) => setSchedEnd(e.target.value)}
                />
              </div>
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium">
                Pengingat Google Calendar
              </label>
              <select
                value={schedReminder}
                onChange={(e) => setSchedReminder(e.target.value)}
                className="h-10 w-full rounded-lg border border-border bg-background px-2.5 text-sm"
              >
                <option value="none">Tanpa pengingat</option>
                <option value="15">15 menit sebelumnya</option>
                <option value="30">30 menit sebelumnya</option>
                <option value="60">1 jam sebelumnya</option>
              </select>
            </div>
            <div className="flex justify-end gap-2 pt-2">
              <Button
                type="button"
                variant="outline"
                onClick={() => setScheduleTask(null)}
              >
                Batal
              </Button>
              <Button
                type="submit"
                disabled={busy}
                className="bg-primary text-primary-foreground"
              >
                {busy ? "Menjadwalkan..." : "Simpan ke Kalender"}
              </Button>
            </div>
          </form>
        </SheetContent>
      </Sheet>

      {/* Delete Project Confirmation */}
      <Dialog open={deleteConfirmOpen} onOpenChange={setDeleteConfirmOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Hapus Proyek?</DialogTitle>
            <DialogDescription>
              Proyek &ldquo;{project.name}&rdquo; beserta tugas di dalamnya akan
              dihapus permanen.
            </DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <Button
              type="button"
              variant="outline"
              onClick={() => setDeleteConfirmOpen(false)}
            >
              Batal
            </Button>
            <Button
              type="button"
              variant="destructive"
              disabled={busy}
              onClick={handleDeleteProject}
            >
              Hapus
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </PageContainer>
  );
}
