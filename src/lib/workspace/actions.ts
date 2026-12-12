"use server";

import { revalidatePath } from "next/cache";
import { and, eq, inArray } from "drizzle-orm";
import { db } from "@/db";
import {
  activityLogs,
  memories,
  profiles,
  projects,
  tasks,
} from "@/db/schema";
import { requireOwnerForAction } from "@/lib/auth/owner";
import { invalidateOwnerContextCache } from "@/core/ai/context-engine";
import { secureDeleteMemory } from "@/core/knowledge/lifecycle";
import {
  ACCESS_SCOPES,
  MEMORY_TYPES,
  type KnowledgeAccessScope,
  type MemoryType,
} from "@/core/knowledge/types";
import { getJakartaDateKey } from "@/core/tasks/daily-tasks-pure";
import {
  isValidUuid,
  MEMORY_SOURCES,
  normalizeOptionalText,
  normalizeRequiredText,
  parseOptionalDate,
  parseTags,
  PROJECT_STATUSES,
  THEME_PREFERENCES,
  type ActionResult,
  type MemorySource,
  type ProjectStatus,
  type ThemePreference,
} from "@/lib/workspace/validation";

async function recordActivity(
  ownerId: string,
  entry: {
    title: string;
    detail?: string;
    category?: "automation" | "update" | "alert" | "error";
    engine?: string;
    status?: "ok" | "warning" | "failed";
  }
) {
  await db.insert(activityLogs).values({
    ownerId,
    title: entry.title,
    detail: entry.detail ?? "",
    category: entry.category ?? "update",
    engine: entry.engine ?? "Manual",
    status: entry.status ?? "ok",
    aiCallsUsed: 0,
  });
}

function revalidateWorkspace() {
  revalidatePath("/");
  revalidatePath("/tasks");
  revalidatePath("/agenda");
  revalidatePath("/projects");
  revalidatePath("/projects/[id]", "page");
  revalidatePath("/memory");
  revalidatePath("/activity");
  revalidatePath("/settings");
}

function toErrorMessage(error: unknown, fallback: string): string {
  if (error instanceof Error && error.message) {
    return error.message;
  }
  return fallback;
}

export async function createProjectAction(input: {
  name: string;
  summary?: string;
  status?: string;
}): Promise<ActionResult<{ id: string }>> {
  try {
    const owner = await requireOwnerForAction();
    const name = normalizeRequiredText(input.name, "Project name", 120);
    const summary = normalizeOptionalText(input.summary, "Summary", 500);
    const status: ProjectStatus = PROJECT_STATUSES.includes(
      input.status as ProjectStatus
    )
      ? (input.status as ProjectStatus)
      : "Active";

    const [created] = await db
      .insert(projects)
      .values({
        ownerId: owner.userId,
        name,
        summary,
        status,
      })
      .returning({ id: projects.id });

    await recordActivity(owner.userId, {
      title: `Created project "${name}"`,
      detail: summary || `Status set to ${status}.`,
      category: "update",
      engine: "Manual",
    });

    revalidateWorkspace();
    invalidateOwnerContextCache(owner.userId);
    return { ok: true, data: { id: created.id } };
  } catch (error) {
    return {
      ok: false,
      error: toErrorMessage(error, "Unable to create project."),
    };
  }
}

export async function updateProjectStatusAction(input: {
  projectId: string;
  status: string;
}): Promise<ActionResult> {
  try {
    const owner = await requireOwnerForAction();
    if (!isValidUuid(input.projectId)) {
      return { ok: false, error: "Invalid project ID." };
    }
    if (!PROJECT_STATUSES.includes(input.status as ProjectStatus)) {
      return { ok: false, error: "Invalid project status." };
    }

    const [updated] = await db
      .update(projects)
      .set({ status: input.status, updatedAt: new Date() })
      .where(
        and(eq(projects.id, input.projectId), eq(projects.ownerId, owner.userId))
      )
      .returning({ id: projects.id, name: projects.name });

    if (!updated) {
      return { ok: false, error: "Project not found." };
    }

    await recordActivity(owner.userId, {
      title: `Updated "${updated.name}" status`,
      detail: `Project moved to ${input.status}.`,
    });

    revalidateWorkspace();
    invalidateOwnerContextCache(owner.userId);
    return { ok: true, data: undefined };
  } catch (error) {
    return {
      ok: false,
      error: toErrorMessage(error, "Unable to update project."),
    };
  }
}

export async function updateProjectAction(input: {
  projectId: string;
  name: string;
  summary?: string;
  status: string;
}): Promise<ActionResult> {
  try {
    const owner = await requireOwnerForAction();
    if (!isValidUuid(input.projectId)) {
      return { ok: false, error: "ID proyek tidak valid." };
    }
    const name = normalizeRequiredText(input.name, "Nama proyek", 120);
    const summary = normalizeOptionalText(input.summary, "Deskripsi", 400);
    if (!PROJECT_STATUSES.includes(input.status as ProjectStatus)) {
      return { ok: false, error: "Status proyek tidak valid." };
    }

    const [updated] = await db
      .update(projects)
      .set({ name, summary, status: input.status, updatedAt: new Date() })
      .where(
        and(eq(projects.id, input.projectId), eq(projects.ownerId, owner.userId))
      )
      .returning({ id: projects.id, name: projects.name });

    if (!updated) {
      return { ok: false, error: "Proyek tidak ditemukan." };
    }

    await recordActivity(owner.userId, {
      title: `Updated project "${updated.name}"`,
      detail: `Status: ${input.status}.`,
    });

    revalidateWorkspace();
    invalidateOwnerContextCache(owner.userId);
    return { ok: true, data: undefined };
  } catch (error) {
    return {
      ok: false,
      error: toErrorMessage(error, "Gagal memperbarui proyek."),
    };
  }
}

export async function deleteProjectAction(input: {
  projectId: string;
}): Promise<ActionResult> {
  try {
    const owner = await requireOwnerForAction();
    if (!isValidUuid(input.projectId)) {
      return { ok: false, error: "Invalid project ID." };
    }

    const [deleted] = await db
      .delete(projects)
      .where(
        and(eq(projects.id, input.projectId), eq(projects.ownerId, owner.userId))
      )
      .returning({ id: projects.id, name: projects.name });

    if (!deleted) {
      return { ok: false, error: "Project not found." };
    }

    await recordActivity(owner.userId, {
      title: `Deleted project "${deleted.name}"`,
      detail: "Removed project and its linked tasks.",
    });

    revalidateWorkspace();
    invalidateOwnerContextCache(owner.userId);
    return { ok: true, data: undefined };
  } catch (error) {
    return {
      ok: false,
      error: toErrorMessage(error, "Unable to delete project."),
    };
  }
}

export async function createTaskAction(input: {
  title: string;
  description?: string | null;
  projectId?: string | null;
  scheduledDate?: string | null;
  dueAt?: string | null;
  reminderAt?: string | null;
  isPriority?: boolean;
}): Promise<ActionResult<{ id: string }>> {
  try {
    const owner = await requireOwnerForAction();
    const title = normalizeRequiredText(input.title, "Task title", 200);
    const description = normalizeOptionalText(
      input.description,
      "Description",
      1000
    );
    const dueAt = parseOptionalDate(input.dueAt);
    const reminderAt = parseOptionalDate(input.reminderAt);
    const scheduledDate =
      typeof input.scheduledDate === "string" &&
      /^\d{4}-\d{2}-\d{2}$/.test(input.scheduledDate.trim())
        ? input.scheduledDate.trim()
        : dueAt
          ? getJakartaDateKey(dueAt)
          : getJakartaDateKey();

    let verifiedProjectId: string | null = null;
    if (input.projectId) {
      if (!isValidUuid(input.projectId)) {
        return { ok: false, error: "Invalid project selection." };
      }
      const [ownedProject] = await db
        .select({ id: projects.id })
        .from(projects)
        .where(
          and(
            eq(projects.id, input.projectId),
            eq(projects.ownerId, owner.userId)
          )
        )
        .limit(1);
      if (!ownedProject) {
        return { ok: false, error: "Selected project was not found." };
      }
      verifiedProjectId = ownedProject.id;
    }

    const [created] = await db
      .insert(tasks)
      .values({
        ownerId: owner.userId,
        projectId: verifiedProjectId,
        title,
        description: description || null,
        scheduledDate,
        status: "todo",
        completed: false,
        isPriority: Boolean(input.isPriority),
        dueAt,
        reminderAt,
      })
      .returning({ id: tasks.id });

    await recordActivity(owner.userId, {
      title: `Added task "${title}"`,
      detail: verifiedProjectId
        ? "Linked to project."
        : `Scheduled for ${scheduledDate}.`,
    });

    revalidateWorkspace();
    invalidateOwnerContextCache(owner.userId);
    return { ok: true, data: { id: created.id } };
  } catch (error) {
    return {
      ok: false,
      error: toErrorMessage(error, "Unable to create task."),
    };
  }
}

export async function createBatchTasksAction(input: {
  items: Array<{
    title: string;
    scheduledDate?: string | null;
    dueAt?: string | null;
    reminderAt?: string | null;
    isPriority?: boolean;
  }>;
}): Promise<ActionResult<{ count: number }>> {
  try {
    const owner = await requireOwnerForAction();
    if (!Array.isArray(input.items) || input.items.length === 0) {
      return { ok: false, error: "Daftar tugas tidak boleh kosong." };
    }
    const bounded = input.items.slice(0, 10);
    const values = bounded.map((item) => {
      const title = normalizeRequiredText(item.title, "Task title", 200);
      const dueAt = parseOptionalDate(item.dueAt);
      const reminderAt = parseOptionalDate(item.reminderAt);
      const scheduledDate =
        typeof item.scheduledDate === "string" &&
        /^\d{4}-\d{2}-\d{2}$/.test(item.scheduledDate.trim())
          ? item.scheduledDate.trim()
          : dueAt
            ? getJakartaDateKey(dueAt)
            : getJakartaDateKey();
      return {
        ownerId: owner.userId,
        title,
        scheduledDate,
        status: "todo" as const,
        completed: false,
        isPriority: Boolean(item.isPriority),
        dueAt,
        reminderAt,
      };
    });

    await db.insert(tasks).values(values);
    await recordActivity(owner.userId, {
      title: `Added ${values.length} daily tasks`,
      detail: "Created via Smart Quick Input.",
    });

    revalidateWorkspace();
    return { ok: true, data: { count: values.length } };
  } catch (error) {
    return {
      ok: false,
      error: toErrorMessage(error, "Gagal menyimpan daftar tugas."),
    };
  }
}

export async function toggleTaskAction(input: {
  taskId: string;
}): Promise<ActionResult<{ completed: boolean }>> {
  try {
    const owner = await requireOwnerForAction();
    if (!isValidUuid(input.taskId)) {
      return { ok: false, error: "Invalid task ID." };
    }

    const [existing] = await db
      .select({ id: tasks.id, title: tasks.title, completed: tasks.completed })
      .from(tasks)
      .where(and(eq(tasks.id, input.taskId), eq(tasks.ownerId, owner.userId)))
      .limit(1);

    if (!existing) {
      return { ok: false, error: "Task not found." };
    }

    const nextCompleted = !existing.completed;
    const now = new Date();
    await db
      .update(tasks)
      .set({
        completed: nextCompleted,
        status: nextCompleted ? "done" : "todo",
        completedAt: nextCompleted ? now : null,
        updatedAt: now,
      })
      .where(and(eq(tasks.id, input.taskId), eq(tasks.ownerId, owner.userId)));

    await recordActivity(owner.userId, {
      title: nextCompleted
        ? `Completed task "${existing.title}"`
        : `Reopened task "${existing.title}"`,
    });

    revalidateWorkspace();
    return { ok: true, data: { completed: nextCompleted } };
  } catch (error) {
    return {
      ok: false,
      error: toErrorMessage(error, "Unable to update task."),
    };
  }
}

export async function updateTaskAction(input: {
  taskId: string;
  title?: string;
  description?: string | null;
  scheduledDate?: string | null;
  dueAt?: string | null;
  reminderAt?: string | null;
  isPriority?: boolean;
  status?: "todo" | "done" | "cancelled";
  projectId?: string | null;
}): Promise<ActionResult> {
  try {
    const owner = await requireOwnerForAction();
    if (!isValidUuid(input.taskId)) {
      return { ok: false, error: "ID tugas tidak valid." };
    }

    const now = new Date();
    const patch: Partial<typeof tasks.$inferInsert> = { updatedAt: now };

    if (typeof input.title === "string") {
      patch.title = normalizeRequiredText(input.title, "Judul tugas", 200);
    }
    if (input.description !== undefined) {
      patch.description =
        normalizeOptionalText(input.description, "Description", 1000) || null;
    }
    if (input.scheduledDate !== undefined) {
      patch.scheduledDate =
        typeof input.scheduledDate === "string" &&
        /^\d{4}-\d{2}-\d{2}$/.test(input.scheduledDate.trim())
          ? input.scheduledDate.trim()
          : null;
    }
    if (input.dueAt !== undefined) {
      patch.dueAt = parseOptionalDate(input.dueAt);
    }
    if (input.reminderAt !== undefined) {
      patch.reminderAt = parseOptionalDate(input.reminderAt);
    }
    if (typeof input.isPriority === "boolean") {
      patch.isPriority = input.isPriority;
    }
    if (input.status !== undefined) {
      patch.status = input.status;
      patch.completed = input.status === "done";
      patch.completedAt = input.status === "done" ? now : null;
    }
    if (input.projectId !== undefined) {
      if (!input.projectId) {
        patch.projectId = null;
      } else if (isValidUuid(input.projectId)) {
        const [ownedProject] = await db
          .select({ id: projects.id })
          .from(projects)
          .where(
            and(
              eq(projects.id, input.projectId),
              eq(projects.ownerId, owner.userId)
            )
          )
          .limit(1);
        if (!ownedProject) {
          return { ok: false, error: "Proyek tidak ditemukan." };
        }
        patch.projectId = ownedProject.id;
      } else {
        return { ok: false, error: "ID proyek tidak valid." };
      }
    }

    const [updated] = await db
      .update(tasks)
      .set(patch)
      .where(and(eq(tasks.id, input.taskId), eq(tasks.ownerId, owner.userId)))
      .returning({ id: tasks.id, title: tasks.title });

    if (!updated) {
      return { ok: false, error: "Tugas tidak ditemukan." };
    }

    await recordActivity(owner.userId, {
      title: `Updated task "${updated.title}"`,
    });

    revalidateWorkspace();
    invalidateOwnerContextCache(owner.userId);
    return { ok: true, data: undefined };
  } catch (error) {
    return {
      ok: false,
      error: toErrorMessage(error, "Gagal memperbarui tugas."),
    };
  }
}

export async function resolveUnfinishedTasksAction(input: {
  taskIds: string[];
  operation: "move_today" | "move_date" | "complete" | "cancel";
  targetDate?: string;
}): Promise<ActionResult<{ updatedCount: number }>> {
  try {
    const owner = await requireOwnerForAction();
    const validIds = input.taskIds.filter((id) => isValidUuid(id));
    if (validIds.length === 0) {
      return { ok: false, error: "Pilih minimal satu tugas." };
    }

    const now = new Date();
    const patch: Partial<typeof tasks.$inferInsert> = { updatedAt: now };

    if (input.operation === "move_today") {
      patch.scheduledDate = getJakartaDateKey(now);
    } else if (input.operation === "move_date") {
      if (
        !input.targetDate ||
        !/^\d{4}-\d{2}-\d{2}$/.test(input.targetDate.trim())
      ) {
        return { ok: false, error: "Tanggal tujuan tidak valid." };
      }
      patch.scheduledDate = input.targetDate.trim();
    } else if (input.operation === "complete") {
      patch.completed = true;
      patch.status = "done";
      patch.completedAt = now;
    } else if (input.operation === "cancel") {
      patch.completed = false;
      patch.status = "cancelled";
      patch.completedAt = null;
    }

    const updated = await db
      .update(tasks)
      .set(patch)
      .where(and(eq(tasks.ownerId, owner.userId), inArray(tasks.id, validIds)))
      .returning({ id: tasks.id });

    await recordActivity(owner.userId, {
      title: `Resolved ${updated.length} unfinished task(s)`,
      detail: `Operation: ${input.operation}`,
    });

    revalidateWorkspace();
    return { ok: true, data: { updatedCount: updated.length } };
  } catch (error) {
    return {
      ok: false,
      error: toErrorMessage(error, "Gagal memproses tugas tertunda."),
    };
  }
}

export async function scheduleTaskToCalendarAction(input: {
  taskId: string;
  date: string;
  startTime: string;
  endTime: string;
  reminderMinutes: number | null;
  calendarId?: string;
}): Promise<ActionResult<{ eventId: string; htmlLink: string | null }>> {
  try {
    const owner = await requireOwnerForAction();
    if (!isValidUuid(input.taskId)) {
      return { ok: false, error: "ID tugas tidak valid." };
    }

    const [task] = await db
      .select()
      .from(tasks)
      .where(and(eq(tasks.id, input.taskId), eq(tasks.ownerId, owner.userId)))
      .limit(1);

    if (!task) {
      return { ok: false, error: "Tugas tidak ditemukan." };
    }

    const { createManualAgendaAction } = await import(
      "@/lib/workspace/calendar-actions"
    );

    const calRes = await createManualAgendaAction({
      title: task.title,
      date: input.date,
      startTime: input.startTime,
      endTime: input.endTime,
      allDay: false,
      description: task.description ?? "",
      reminderMinutes: input.reminderMinutes,
      calendarId: input.calendarId || "primary",
      clientRequestId: `task-cal:${task.id}:${input.date}:${input.startTime}`,
    });

    if (!calRes.ok) {
      return { ok: false, error: calRes.error };
    }

    await db
      .update(tasks)
      .set({
        googleCalendarEventId: calRes.data.eventId,
        googleCalendarHtmlLink: calRes.data.htmlLink,
        scheduledDate: input.date,
        updatedAt: new Date(),
      })
      .where(and(eq(tasks.id, task.id), eq(tasks.ownerId, owner.userId)));

    await recordActivity(owner.userId, {
      title: `Scheduled task "${task.title}" to Google Calendar`,
      detail: `Event ID: ${calRes.data.eventId}`,
    });

    revalidateWorkspace();
    return { ok: true, data: calRes.data };
  } catch (error) {
    return {
      ok: false,
      error: toErrorMessage(error, "Gagal menjadwalkan tugas ke Google Calendar."),
    };
  }
}

export async function deleteTaskAction(input: {
  taskId: string;
}): Promise<ActionResult> {
  try {
    const owner = await requireOwnerForAction();
    if (!isValidUuid(input.taskId)) {
      return { ok: false, error: "Invalid task ID." };
    }

    const [deleted] = await db
      .delete(tasks)
      .where(and(eq(tasks.id, input.taskId), eq(tasks.ownerId, owner.userId)))
      .returning({ id: tasks.id, title: tasks.title });

    if (!deleted) {
      return { ok: false, error: "Task not found." };
    }

    await recordActivity(owner.userId, {
      title: `Deleted task "${deleted.title}"`,
    });

    revalidateWorkspace();
    invalidateOwnerContextCache(owner.userId);
    return { ok: true, data: undefined };
  } catch (error) {
    return {
      ok: false,
      error: toErrorMessage(error, "Unable to delete task."),
    };
  }
}

export async function createMemoryAction(input: {
  title: string;
  content: string;
  tags?: string[] | string;
  source?: string;
  projectId?: string | null;
  isSensitive?: boolean;
  memoryType?: string;
  aiProcessingAllowed?: boolean;
  accessScope?: string;
}): Promise<ActionResult<{ id: string }>> {
  try {
    const owner = await requireOwnerForAction();
    const title = normalizeRequiredText(input.title, "Note title", 160);
    const content = normalizeRequiredText(input.content, "Note content", 4000);
    const tags = parseTags(input.tags);
    const source: MemorySource = MEMORY_SOURCES.includes(
      input.source as MemorySource
    )
      ? (input.source as MemorySource)
      : "Manual";
    const memoryType: MemoryType = MEMORY_TYPES.includes(
      input.memoryType as MemoryType
    )
      ? (input.memoryType as MemoryType)
      : "semantic";
    const isSensitive = Boolean(input.isSensitive);
    const accessScope: KnowledgeAccessScope = isSensitive
      ? "owner"
      : ACCESS_SCOPES.includes(input.accessScope as KnowledgeAccessScope)
        ? (input.accessScope as KnowledgeAccessScope)
        : "agents_allowed";
    const aiProcessingAllowed = isSensitive
      ? false
      : input.aiProcessingAllowed !== false;

    let verifiedProjectId: string | null = null;
    if (input.projectId) {
      if (!isValidUuid(input.projectId)) {
        return { ok: false, error: "Invalid project selection." };
      }
      const [ownedProject] = await db
        .select({ id: projects.id })
        .from(projects)
        .where(
          and(
            eq(projects.id, input.projectId),
            eq(projects.ownerId, owner.userId)
          )
        )
        .limit(1);
      if (ownedProject) {
        verifiedProjectId = ownedProject.id;
      }
    }

    const [created] = await db
      .insert(memories)
      .values({
        ownerId: owner.userId,
        projectId: verifiedProjectId,
        title,
        content,
        tags,
        source,
        isSensitive,
        memoryType,
        provenance: "Input manual pemilik",
        verificationStatus: "confirmed",
        accessScope,
        aiProcessingAllowed,
      })
      .returning({ id: memories.id });

    await recordActivity(owner.userId, {
      title: `Saved memory "${title}"`,
      detail: `Source: ${source}`,
    });

    revalidateWorkspace();
    invalidateOwnerContextCache(owner.userId);
    return { ok: true, data: { id: created.id } };
  } catch (error) {
    return {
      ok: false,
      error: toErrorMessage(error, "Unable to save memory."),
    };
  }
}

export async function toggleMemorySensitivityAction(input: {
  memoryId: string;
}): Promise<ActionResult<{ isSensitive: boolean }>> {
  try {
    const owner = await requireOwnerForAction();
    if (!isValidUuid(input.memoryId)) {
      return { ok: false, error: "Invalid memory ID." };
    }

    const [existing] = await db
      .select({
        id: memories.id,
        title: memories.title,
        isSensitive: memories.isSensitive,
      })
      .from(memories)
      .where(
        and(eq(memories.id, input.memoryId), eq(memories.ownerId, owner.userId))
      )
      .limit(1);

    if (!existing) {
      return { ok: false, error: "Memory not found." };
    }

    const nextSensitive = !existing.isSensitive;
    await db
      .update(memories)
      .set({
        isSensitive: nextSensitive,
        aiProcessingAllowed: !nextSensitive,
        accessScope: nextSensitive ? "owner" : "agents_allowed",
        updatedAt: new Date(),
      })
      .where(
        and(eq(memories.id, input.memoryId), eq(memories.ownerId, owner.userId))
      );

    await recordActivity(owner.userId, {
      title: nextSensitive
        ? `Marked "${existing.title}" sensitive`
        : `Unmarked "${existing.title}" as sensitive`,
      detail: nextSensitive
        ? "Excluded from external AI processing."
        : "Included in non-sensitive AI context.",
    });

    revalidateWorkspace();
    invalidateOwnerContextCache(owner.userId);
    return { ok: true, data: { isSensitive: nextSensitive } };
  } catch (error) {
    return {
      ok: false,
      error: toErrorMessage(error, "Unable to update memory sensitivity."),
    };
  }
}

export async function deleteMemoryAction(input: {
  memoryId: string;
}): Promise<ActionResult> {
  try {
    const owner = await requireOwnerForAction();
    if (!isValidUuid(input.memoryId)) {
      return { ok: false, error: "Invalid memory ID." };
    }

    const res = await secureDeleteMemory(owner.userId, input.memoryId);
    if (!res.ok) {
      return { ok: false, error: res.error ?? "Ingatan tidak ditemukan." };
    }

    revalidateWorkspace();
    invalidateOwnerContextCache(owner.userId);
    return { ok: true, data: undefined };
  } catch (error) {
    return {
      ok: false,
      error: toErrorMessage(error, "Unable to delete memory."),
    };
  }
}

export async function quickCaptureAction(input: {
  kind: "note" | "task" | "idea";
  text: string;
}): Promise<ActionResult<{ id: string; kind: "note" | "task" | "idea" }>> {
  try {
    const owner = await requireOwnerForAction();
    const text = normalizeRequiredText(input.text, "Capture text", 500);

    if (input.kind === "task") {
      const [created] = await db
        .insert(tasks)
        .values({
          ownerId: owner.userId,
          title: text,
          scheduledDate: getJakartaDateKey(),
          status: "todo",
          completed: false,
          isPriority: true,
        })
        .returning({ id: tasks.id });

      await recordActivity(owner.userId, {
        title: `Quick-captured task "${text}"`,
        detail: "Added via Quick Capture.",
      });

      revalidateWorkspace();
      return { ok: true, data: { id: created.id, kind: "task" } };
    }

    const title = text.length > 72 ? `${text.slice(0, 69)}...` : text;
    const [created] = await db
      .insert(memories)
      .values({
        ownerId: owner.userId,
        title,
        content: text,
        tags: [input.kind],
        source: "Quick Capture",
      })
      .returning({ id: memories.id });

    await recordActivity(owner.userId, {
      title: `Quick-captured ${input.kind}`,
      detail: title,
    });

    revalidateWorkspace();
    return { ok: true, data: { id: created.id, kind: input.kind } };
  } catch (error) {
    return {
      ok: false,
      error: toErrorMessage(error, "Unable to save quick capture."),
    };
  }
}

export async function updateProfileSettingsAction(input: {
  displayName: string;
  timezone: string;
  themePreference: string;
  aiDailyLimit: number;
  aiRequestsPerMinute?: number;
  aiTokensPerMinute?: number;
  aiMaxConcurrentRequests?: number;
}): Promise<ActionResult> {
  try {
    const owner = await requireOwnerForAction();
    const displayName = normalizeRequiredText(
      input.displayName,
      "Display name",
      80
    );
    const timezone = normalizeRequiredText(input.timezone, "Timezone", 64);

    // Validate IANA timezone
    try {
      Intl.DateTimeFormat("en-US", { timeZone: timezone });
    } catch {
      return { ok: false, error: "Zona waktu IANA tidak valid (cth. Asia/Jakarta)." };
    }

    const themePreference: ThemePreference = THEME_PREFERENCES.includes(
      input.themePreference as ThemePreference
    )
      ? (input.themePreference as ThemePreference)
      : "dark";

    const limit = Number.isFinite(input.aiDailyLimit)
      ? Math.min(Math.max(Math.round(input.aiDailyLimit), 0), 500)
      : 400;

    const rpm = Number.isFinite(input.aiRequestsPerMinute)
      ? Math.min(Math.max(Math.round(input.aiRequestsPerMinute!), 1), 15)
      : undefined;

    const tpm = Number.isFinite(input.aiTokensPerMinute)
      ? Math.min(Math.max(Math.round(input.aiTokensPerMinute!), 1000), 250000)
      : undefined;

    const maxConcurrent = Number.isFinite(input.aiMaxConcurrentRequests)
      ? Math.min(Math.max(Math.round(input.aiMaxConcurrentRequests!), 1), 4)
      : undefined;

    await db
      .update(profiles)
      .set({
        displayName,
        timezone,
        themePreference,
        aiDailyLimit: limit,
        ...(rpm !== undefined ? { aiRequestsPerMinute: rpm } : {}),
        ...(tpm !== undefined ? { aiTokensPerMinute: tpm } : {}),
        ...(maxConcurrent !== undefined
          ? { aiMaxConcurrentRequests: maxConcurrent }
          : {}),
        updatedAt: new Date(),
      })
      .where(eq(profiles.id, owner.userId));

    await recordActivity(owner.userId, {
      title: "Updated workspace settings",
      detail: `Timezone: ${timezone} · Daily AI cap: ${limit}`,
    });

    revalidateWorkspace();
    invalidateOwnerContextCache(owner.userId);
    return { ok: true, data: undefined };
  } catch (error) {
    return {
      ok: false,
      error: toErrorMessage(error, "Unable to update settings."),
    };
  }
}
