"use client";

import * as React from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  ArrowLeft,
  Bell,
  Calendar,
  Check,
  ChevronLeft,
  ChevronRight,
  Clock,
  Pencil,
  Plus,
  Star,
  Trash2,
} from "lucide-react";
import { PageContainer } from "@/components/layout/page-container";
import { formatJakartaDateLabel as formatFullJakartaDate } from "@/core/planner/daily-planner-pure";
import { PageHint } from "@/components/guide/page-hint";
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
import {
  computeDailyProgress,
  formatJakartaDateLabel,
  parseSmartTaskInput,
  shiftJakartaDateKey,
} from "@/core/tasks/daily-tasks-pure";
import {
  createTaskAction,
  deleteTaskAction,
  resolveUnfinishedTasksAction,
  toggleTaskAction,
  updateTaskAction,
} from "@/lib/workspace/actions";
import { cn } from "cn";

export interface DailyTaskViewItem {
  id: string;
  title: string;
  description: string | null;
  scheduledDate: string;
  status: string;
  completed: boolean;
  isPriority: boolean;
  projectId: string | null;
  projectName: string | null;
  dueAtInput: string;
  dueAtLabel: string | null;
  reminderAtInput: string;
  reminderAtLabel: string | null;
  completedAtLabel: string | null;
}

interface DailyTasksViewProps {
  todayDateKey: string;
  targetDateKey: string;
  tasks: DailyTaskViewItem[];
  carryoverTasks: DailyTaskViewItem[];
  projects: Array<{ id: string; name: string }>;
}

function jakartaLocalInputToIso(val: string): string | null {
  const trimmed = val.trim();
  if (!trimmed) return null;
  const iso = new Date(`${trimmed}:00+07:00`);
  return Number.isNaN(iso.getTime()) ? null : iso.toISOString();
}

export function DailyTasksView({
  todayDateKey,
  targetDateKey,
  tasks,
  carryoverTasks,
  projects,
}: DailyTasksViewProps) {
  const router = useRouter();
  const [priorityFilter, setPriorityFilter] = React.useState<"all" | "priority">(
    "all"
  );
  const [quickTitle, setQuickTitle] = React.useState("");
  const [busyId, setBusyId] = React.useState<string | null>(null);
  const [saving, setSaving] = React.useState(false);
  const [errorMsg, setErrorMsg] = React.useState<string | null>(null);

  // Edit / Create Sheet state
  const [editorOpen, setEditorOpen] = React.useState(false);
  const [editingTask, setEditingTask] = React.useState<DailyTaskViewItem | null>(
    null
  );
  const [formTitle, setFormTitle] = React.useState("");
  const [formDesc, setFormDesc] = React.useState("");
  const [formDate, setFormDate] = React.useState(targetDateKey);
  const [formDueAt, setFormDueAt] = React.useState("");
  const [formReminderAt, setFormReminderAt] = React.useState("");
  const [formPriority, setFormPriority] = React.useState(false);
  const [formProjectId, setFormProjectId] = React.useState("");

  // Delete confirmation dialog
  const [deleteTarget, setDeleteTarget] =
    React.useState<DailyTaskViewItem | null>(null);

  const progress = React.useMemo(() => computeDailyProgress(tasks), [tasks]);

  const filteredTasks = React.useMemo(() => {
    if (priorityFilter === "priority") {
      return tasks.filter((t) => t.isPriority);
    }
    return tasks;
  }, [tasks, priorityFilter]);

  const openTasks = filteredTasks.filter(
    (t) => !t.completed && t.status !== "cancelled"
  );
  const completedTasks = filteredTasks.filter(
    (t) => t.completed && t.status !== "cancelled"
  );
  const cancelledTasks = filteredTasks.filter((t) => t.status === "cancelled");

  const navigateToDate = (nextKey: string) => {
    router.push(`/tasks?date=${encodeURIComponent(nextKey)}`);
  };

  const openCreateEditor = () => {
    setEditingTask(null);
    setFormTitle("");
    setFormDesc("");
    setFormDate(targetDateKey);
    setFormDueAt("");
    setFormReminderAt("");
    setFormPriority(false);
    setFormProjectId("");
    setEditorOpen(true);
  };

  const openEditEditor = (task: DailyTaskViewItem) => {
    setEditingTask(task);
    setFormTitle(task.title);
    setFormDesc(task.description ?? "");
    setFormDate(task.scheduledDate || targetDateKey);
    setFormDueAt(task.dueAtInput);
    setFormReminderAt(task.reminderAtInput);
    setFormPriority(task.isPriority);
    setFormProjectId(task.projectId ?? "");
    setEditorOpen(true);
  };

  const handleQuickAdd = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const trimmed = quickTitle.trim();
    if (!trimmed || saving) return;
    setErrorMsg(null);
    setSaving(true);

    const parsed = parseSmartTaskInput(trimmed);
    const first = parsed.items[0];
    const res = await createTaskAction({
      title: first ? first.title : trimmed,
      scheduledDate:
        targetDateKey !== todayDateKey
          ? targetDateKey
          : (first?.scheduledDate ?? targetDateKey),
      dueAt: first?.dueAtIso ?? null,
      reminderAt: first?.reminderAtIso ?? null,
      isPriority: first?.isPriority ?? false,
    });
    setSaving(false);

    if (!res.ok) {
      setErrorMsg(res.error);
      return;
    }
    setQuickTitle("");
    router.refresh();
  };

  const handleSaveEditor = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    if (!formTitle.trim() || saving) return;
    setSaving(true);
    setErrorMsg(null);

    if (editingTask) {
      const res = await updateTaskAction({
        taskId: editingTask.id,
        title: formTitle.trim(),
        description: formDesc.trim() || null,
        scheduledDate: formDate,
        dueAt: jakartaLocalInputToIso(formDueAt),
        reminderAt: jakartaLocalInputToIso(formReminderAt),
        isPriority: formPriority,
        projectId: formProjectId || null,
      });
      setSaving(false);
      if (!res.ok) {
        setErrorMsg(res.error);
        return;
      }
    } else {
      const res = await createTaskAction({
        title: formTitle.trim(),
        description: formDesc.trim() || null,
        scheduledDate: formDate,
        dueAt: jakartaLocalInputToIso(formDueAt),
        reminderAt: jakartaLocalInputToIso(formReminderAt),
        isPriority: formPriority,
        projectId: formProjectId || null,
      });
      setSaving(false);
      if (!res.ok) {
        setErrorMsg(res.error);
        return;
      }
    }

    setEditorOpen(false);
    router.refresh();
  };

  const handleToggle = async (taskId: string) => {
    setBusyId(taskId);
    const res = await toggleTaskAction({ taskId });
    setBusyId(null);
    if (!res.ok) setErrorMsg(res.error);
    else router.refresh();
  };

  const handleDeleteConfirm = async () => {
    if (!deleteTarget) return;
    setBusyId(deleteTarget.id);
    const res = await deleteTaskAction({ taskId: deleteTarget.id });
    setBusyId(null);
    setDeleteTarget(null);
    if (!res.ok) setErrorMsg(res.error);
    else router.refresh();
  };

  const handleResolveCarryover = async (
    taskIds: string[],
    operation: "move_today" | "complete" | "cancel"
  ) => {
    setSaving(true);
    const res = await resolveUnfinishedTasksAction({ taskIds, operation });
    setSaving(false);
    if (!res.ok) setErrorMsg(res.error);
    else router.refresh();
  };

  return (
    <PageContainer size="wide" className="space-y-4 px-4 pb-28 md:space-y-6 md:px-6 md:pb-12">
      {/* Header */}
      <header className="flex items-center justify-between pt-1">
        <div className="flex items-center gap-2.5">
          <Link
            href="/"
            aria-label="Kembali ke Beranda"
            className="inline-flex size-10 items-center justify-center rounded-full border border-border bg-surface text-foreground transition-colors hover:bg-surface-subtle"
          >
            <ArrowLeft className="size-4" aria-hidden="true" />
          </Link>
          <div>
            <h1 className="text-lg font-semibold tracking-tight text-foreground">
              Tugas Harian
            </h1>
            <p className="text-xs text-muted-foreground">
              {formatJakartaDateLabel(targetDateKey, todayDateKey)} ·{" "}
              {formatFullJakartaDate(targetDateKey)}
            </p>
          </div>
        </div>

        <Button
          type="button"
          onClick={openCreateEditor}
          className="h-10 gap-1.5 rounded-full bg-primary px-4 text-xs font-medium text-primary-foreground"
        >
          <Plus className="size-4" aria-hidden="true" />
          <span>Tambah</span>
        </Button>
      </header>
      <PageHint feature="tasks" />

      {/* Date Navigator + Progress Ring */}
      <section className="rounded-xl border border-border bg-surface p-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-1.5">
            <Button
              type="button"
              size="icon"
              variant="outline"
              aria-label="Hari sebelumnya"
              onClick={() =>
                navigateToDate(shiftJakartaDateKey(targetDateKey, -1))
              }
              className="size-9 rounded-lg"
            >
              <ChevronLeft className="size-4" />
            </Button>
            <input
              type="date"
              value={targetDateKey}
              onChange={(e) => {
                if (e.target.value) navigateToDate(e.target.value);
              }}
              aria-label="Pilih tanggal tugas"
              className="h-9 rounded-lg border border-border bg-surface-subtle px-2.5 text-xs font-medium text-foreground"
            />
            <Button
              type="button"
              size="icon"
              variant="outline"
              aria-label="Hari berikutnya"
              onClick={() =>
                navigateToDate(shiftJakartaDateKey(targetDateKey, 1))
              }
              className="size-9 rounded-lg"
            >
              <ChevronRight className="size-4" />
            </Button>
            {targetDateKey !== todayDateKey && (
              <Button
                type="button"
                size="sm"
                variant="ghost"
                onClick={() => navigateToDate(todayDateKey)}
                className="h-9 text-xs text-primary"
              >
                Hari Ini
              </Button>
            )}
          </div>

          <div className="flex items-center gap-2.5">
            <div className="text-right">
              <p className="text-xs font-medium text-foreground tabular-nums">
                {progress.completed}/{progress.total} selesai
              </p>
              <p className="text-[11px] text-muted-foreground tabular-nums">
                {progress.pending} tersisa
              </p>
            </div>
            <div className="relative flex size-10 shrink-0 items-center justify-center">
              <svg
                className="size-10 -rotate-90"
                viewBox="0 0 36 36"
                aria-hidden="true"
              >
                <circle
                  cx="18"
                  cy="18"
                  r="15"
                  fill="none"
                  className="stroke-muted"
                  strokeWidth="3"
                />
                <circle
                  cx="18"
                  cy="18"
                  r="15"
                  fill="none"
                  className="stroke-primary transition-all duration-300"
                  strokeWidth="3"
                  strokeDasharray="94.2"
                  strokeDashoffset={94.2 - (94.2 * progress.percent) / 100}
                  strokeLinecap="round"
                />
              </svg>
              <span className="absolute font-mono text-[10px] font-semibold text-foreground tabular-nums">
                {progress.percent}%
              </span>
            </div>
          </div>
        </div>

        <form onSubmit={handleQuickAdd} className="mt-3 flex items-center gap-2">
          <Input
            value={quickTitle}
            onChange={(e) => setQuickTitle(e.target.value)}
            placeholder="Tambah tugas cepat (contoh: Revisi kalender jam 10 pagi)"
            disabled={saving}
            className="h-10 flex-1 bg-surface-subtle text-sm"
          />
          <Button
            type="submit"
            size="icon"
            disabled={saving || !quickTitle.trim()}
            aria-label="Simpan tugas"
            className="size-10 shrink-0 rounded-lg bg-primary text-primary-foreground"
          >
            <Plus className="size-4" />
          </Button>
        </form>

        <div className="mt-3 flex items-center gap-2">
          <button
            type="button"
            onClick={() => setPriorityFilter("all")}
            className={cn(
              "inline-flex min-h-10 items-center rounded-full px-4 text-sm font-medium transition-colors",
              priorityFilter === "all"
                ? "bg-primary text-primary-foreground"
                : "bg-surface-subtle text-muted-foreground hover:text-foreground"
            )}
          >
            Semua ({tasks.length})
          </button>
          <button
            type="button"
            onClick={() => setPriorityFilter("priority")}
            className={cn(
              "inline-flex min-h-10 items-center rounded-full px-4 text-sm font-medium transition-colors",
              priorityFilter === "priority"
                ? "bg-primary text-primary-foreground"
                : "bg-surface-subtle text-muted-foreground hover:text-foreground"
            )}
          >
            Prioritas ({tasks.filter((t) => t.isPriority).length})
          </button>
        </div>

        {errorMsg && (
          <p className="mt-2 text-xs text-destructive">{errorMsg}</p>
        )}
      </section>

      {/* Unfinished Carryover Tasks */}
      {carryoverTasks.length > 0 && (
        <section
          aria-label="Tugas tertunda"
          className="rounded-xl border border-border bg-surface p-4"
        >
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 className="text-sm font-semibold text-foreground">
                Tugas Tertunda ({carryoverTasks.length})
              </h2>
              <p className="text-xs text-muted-foreground">
                Tugas belum selesai dari hari sebelumnya.
              </p>
            </div>
            <Button
              type="button"
              size="sm"
              variant="outline"
              disabled={saving}
              onClick={() =>
                handleResolveCarryover(
                  carryoverTasks.map((t) => t.id),
                  "move_today"
                )
              }
              className="h-8 text-xs"
            >
              Pindahkan Semua ke Hari Ini
            </Button>
          </div>

          <ul className="mt-3 divide-y divide-border border-t border-border">
            {carryoverTasks.slice(0, 5).map((task) => (
              <li
                key={task.id}
                className="flex flex-col gap-2 py-3"
              >
                <div className="min-w-0">
                  <p className="line-clamp-2 text-sm font-medium text-foreground">
                    {task.title}
                  </p>
                  <p className="text-xs text-muted-foreground">
                    Jadwal awal: {formatFullJakartaDate(task.scheduledDate)}
                  </p>
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    disabled={saving}
                    onClick={() =>
                      handleResolveCarryover([task.id], "move_today")
                    }
                    className="h-10 px-3 text-xs"
                  >
                    Hari Ini
                  </Button>
                  <Button
                    type="button"
                    size="sm"
                    variant="secondary"
                    disabled={saving}
                    onClick={() => handleResolveCarryover([task.id], "complete")}
                    className="h-10 px-3 text-xs text-success"
                  >
                    Selesai
                  </Button>
                  <Button
                    type="button"
                    size="sm"
                    variant="secondary"
                    disabled={saving}
                    onClick={() => handleResolveCarryover([task.id], "cancel")}
                    className="h-10 px-3 text-xs text-muted-foreground"
                  >
                    Batalkan
                  </Button>
                </div>
              </li>
            ))}
          </ul>
        </section>
      )}

      {/* Open Tasks List */}
      <section className="space-y-2">
        <h2 className="text-sm font-semibold text-foreground">
          Belum Selesai ({openTasks.length})
        </h2>
        {openTasks.length === 0 ? (
          <div className="rounded-xl border border-border bg-surface p-6 text-center">
            <p className="text-sm font-medium text-foreground">
              Tidak ada tugas yang tertunda
            </p>
            <p className="mt-1 text-xs text-muted-foreground">
              Tambahkan tugas baru untuk{" "}
              {formatJakartaDateLabel(targetDateKey, todayDateKey).toLowerCase()}.
            </p>
          </div>
        ) : (
          <ul className="divide-y divide-border rounded-xl border border-border bg-surface">
            {openTasks.map((task) => (
              <li
                key={task.id}
                className="flex items-start justify-between gap-3 p-3.5"
              >
                <button
                  type="button"
                  disabled={busyId === task.id}
                  onClick={() => handleToggle(task.id)}
                  aria-label={`Tandai selesai ${task.title}`}
                  className="mt-0.5 flex size-5 shrink-0 items-center justify-center rounded border border-border bg-background transition-colors hover:border-primary"
                />
                <div className="min-w-0 flex-1">
                  <div className="flex items-center gap-1.5">
                    <span className="text-sm font-medium text-foreground">
                      {task.title}
                    </span>
                    {task.isPriority && (
                      <Star
                        className="size-3.5 shrink-0 fill-primary text-primary"
                        aria-label="Prioritas"
                      />
                    )}
                  </div>
                  {task.description && (
                    <p className="mt-0.5 line-clamp-2 text-xs text-muted-foreground">
                      {task.description}
                    </p>
                  )}
                  <div className="mt-1.5 flex flex-wrap items-center gap-2 text-[11px] text-muted-foreground">
                    {task.projectName && (
                      <span className="rounded bg-surface-subtle px-1.5 py-0.5">
                        {task.projectName}
                      </span>
                    )}
                    {task.dueAtLabel && (
                      <span className="inline-flex items-center gap-1">
                        <Clock className="size-3" />
                        Deadline: {task.dueAtLabel}
                      </span>
                    )}
                    {task.reminderAtLabel && (
                      <span className="inline-flex items-center gap-1 text-primary">
                        <Bell className="size-3" />
                        Pengingat: {task.reminderAtLabel}
                      </span>
                    )}
                  </div>
                </div>
                <div className="flex shrink-0 items-center gap-1">
                  <Button
                    type="button"
                    size="icon"
                    variant="ghost"
                    aria-label={`Edit ${task.title}`}
                    onClick={() => openEditEditor(task)}
                    className="size-8 text-muted-foreground hover:text-foreground"
                  >
                    <Pencil className="size-3.5" />
                  </Button>
                  <Button
                    type="button"
                    size="icon"
                    variant="ghost"
                    aria-label={`Hapus ${task.title}`}
                    onClick={() => setDeleteTarget(task)}
                    className="size-8 text-muted-foreground hover:text-destructive"
                  >
                    <Trash2 className="size-3.5" />
                  </Button>
                </div>
              </li>
            ))}
          </ul>
        )}
      </section>

      {/* Completed Tasks List */}
      {completedTasks.length > 0 && (
        <section className="space-y-2">
          <h2 className="text-sm font-semibold text-foreground">
            Selesai ({completedTasks.length})
          </h2>
          <ul className="divide-y divide-border rounded-xl border border-border bg-surface">
            {completedTasks.map((task) => (
              <li
                key={task.id}
                className="flex items-start justify-between gap-3 p-3.5"
              >
                <button
                  type="button"
                  disabled={busyId === task.id}
                  onClick={() => handleToggle(task.id)}
                  aria-label={`Buka kembali ${task.title}`}
                  className="mt-0.5 flex size-5 shrink-0 items-center justify-center rounded border border-primary bg-primary text-primary-foreground"
                >
                  <Check className="size-3" />
                </button>
                <div className="min-w-0 flex-1">
                  <span className="text-sm text-muted-foreground line-through">
                    {task.title}
                  </span>
                  {task.completedAtLabel && (
                    <p className="mt-0.5 text-[11px] text-muted-foreground">
                      Selesai: {task.completedAtLabel}
                    </p>
                  )}
                </div>
                <Button
                  type="button"
                  size="icon"
                  variant="ghost"
                  aria-label={`Hapus ${task.title}`}
                  onClick={() => setDeleteTarget(task)}
                  className="size-8 text-muted-foreground hover:text-destructive"
                >
                  <Trash2 className="size-3.5" />
                </Button>
              </li>
            ))}
          </ul>
        </section>
      )}

      {cancelledTasks.length > 0 && (
        <p className="text-xs text-muted-foreground">
          {cancelledTasks.length} tugas dibatalkan pada tanggal ini (tidak
          dihitung dalam progres).
        </p>
      )}

      {/* Sheet: Create / Edit Task */}
      <Sheet open={editorOpen} onOpenChange={setEditorOpen}>
        <SheetContent
          side="bottom"
          className="max-h-[90dvh] overflow-y-auto rounded-t-2xl px-4 pb-8 pt-6 sm:mx-auto sm:max-w-lg"
        >
          <SheetHeader className="text-left">
            <SheetTitle>
              {editingTask ? "Edit Tugas" : "Tambah Tugas Baru"}
            </SheetTitle>
            <SheetDescription>
              Atur tanggal pengerjaan, deadline, pengingat, dan prioritas.
            </SheetDescription>
          </SheetHeader>

          <form onSubmit={handleSaveEditor} className="mt-4 space-y-3.5">
            <div>
              <label className="mb-1 block text-xs font-medium text-foreground">
                Judul Tugas
              </label>
              <Input
                required
                value={formTitle}
                onChange={(e) => setFormTitle(e.target.value)}
                placeholder="Contoh: Revisi kalender meeting"
              />
            </div>

            <div>
              <label className="mb-1 block text-xs font-medium text-foreground">
                Deskripsi (Opsional)
              </label>
              <textarea
                rows={2}
                value={formDesc}
                onChange={(e) => setFormDesc(e.target.value)}
                placeholder="Catatan tambahan..."
                className="w-full rounded-lg border border-border bg-background px-3 py-2 text-sm text-foreground focus:outline-none focus:ring-2 focus:ring-primary/30"
              />
            </div>

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div>
                <label className="mb-1 flex items-center gap-1 text-xs font-medium text-foreground">
                  <Calendar className="size-3.5" /> Tanggal Pengerjaan
                </label>
                <Input
                  type="date"
                  value={formDate}
                  onChange={(e) => setFormDate(e.target.value)}
                />
              </div>

              <div>
                <label className="mb-1 block text-xs font-medium text-foreground">
                  Proyek (Opsional)
                </label>
                <select
                  value={formProjectId}
                  onChange={(e) => setFormProjectId(e.target.value)}
                  className="h-10 w-full rounded-lg border border-border bg-background px-2.5 text-sm text-foreground"
                >
                  <option value="">Tanpa proyek (Tugas pribadi)</option>
                  {projects.map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.name}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div>
                <label className="mb-1 flex items-center gap-1 text-xs font-medium text-foreground">
                  <Clock className="size-3.5" /> Deadline (WIB)
                </label>
                <Input
                  type="datetime-local"
                  value={formDueAt}
                  onChange={(e) => setFormDueAt(e.target.value)}
                />
              </div>

              <div>
                <label className="mb-1 flex items-center gap-1 text-xs font-medium text-foreground">
                  <Bell className="size-3.5" /> Pengingat (WIB)
                </label>
                <Input
                  type="datetime-local"
                  value={formReminderAt}
                  onChange={(e) => setFormReminderAt(e.target.value)}
                />
              </div>
            </div>

            <label className="flex items-center gap-2 pt-1 text-xs font-medium text-foreground">
              <input
                type="checkbox"
                checked={formPriority}
                onChange={(e) => setFormPriority(e.target.checked)}
                className="size-4 rounded border-border accent-primary"
              />
              Tandai sebagai tugas prioritas
            </label>

            <div className="flex justify-end gap-2 pt-2">
              <Button
                type="button"
                variant="outline"
                onClick={() => setEditorOpen(false)}
              >
                Batal
              </Button>
              <Button
                type="submit"
                disabled={saving || !formTitle.trim()}
                className="bg-primary text-primary-foreground"
              >
                {saving ? "Menyimpan..." : "Simpan Tugas"}
              </Button>
            </div>
          </form>
        </SheetContent>
      </Sheet>

      {/* Dialog: Delete Confirmation */}
      <Dialog
        open={Boolean(deleteTarget)}
        onOpenChange={(open) => {
          if (!open) setDeleteTarget(null);
        }}
      >
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Hapus Tugas?</DialogTitle>
            <DialogDescription>
              Tugas &ldquo;{deleteTarget?.title}&rdquo; akan dihapus permanen
              dan progres harian akan diperbarui.
            </DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <Button
              type="button"
              variant="outline"
              onClick={() => setDeleteTarget(null)}
            >
              Batal
            </Button>
            <Button
              type="button"
              variant="destructive"
              onClick={handleDeleteConfirm}
            >
              Hapus
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </PageContainer>
  );
}
