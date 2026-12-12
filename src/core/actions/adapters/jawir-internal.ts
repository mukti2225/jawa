import { and, eq } from "drizzle-orm";
import { db } from "@/db";
import { memories, notifications, projects, tasks } from "@/db/schema";
import {
  UNIVERSAL_ACTION_REGISTRY,
  computeActionParamsHash,
} from "@/core/actions/registry";
import type {
  ActionAdapter,
  ActionAdapterContext,
  ActionCapabilityStatus,
} from "@/core/actions/adapter";
import type {
  ActionExecutionResult,
  ActionPreviewPayload,
} from "@/core/actions/types";
import {
  isValidUuid,
  normalizeRequiredText,
  parseOptionalDate,
  parseTags,
} from "@/lib/workspace/validation";

export class JawirInternalActionAdapter implements ActionAdapter {
  readonly provider = "jawir_internal" as const;

  async detectCapability(): Promise<ActionCapabilityStatus> {
    return {
      provider: this.provider,
      connected: true,
      readEnabled: true,
      writeEnabled: true,
      missingScopes: [],
      accountLabel: "Ruang Kerja JAWIR",
    };
  }

  async validatePermissions(
    _ownerId: string,
    actionId: string
  ): Promise<{ ok: true } | { ok: false; reason: string }> {
    const def = UNIVERSAL_ACTION_REGISTRY[actionId];
    if (!def || def.provider !== this.provider) {
      return { ok: false, reason: `Aksi internal tidak dikenal: ${actionId}` };
    }
    return { ok: true };
  }

  async prepareAction(
    _ctx: ActionAdapterContext,
    actionId: string,
    params: Record<string, unknown>
  ): Promise<ActionPreviewPayload> {
    const def = UNIVERSAL_ACTION_REGISTRY[actionId];
    const title =
      typeof params.title === "string"
        ? params.title
        : typeof params.name === "string"
          ? params.name
          : def.displayName;

    return {
      actionId,
      provider: this.provider,
      title,
      summary: `${def.displayName}: ${title}`,
      targetResource: `JAWIR Internal (${actionId.replace("internal.", "")})`,
      riskClassification: def.riskClassification,
      params,
      paramsHash: computeActionParamsHash(params),
      conflicts: [],
      warnings: [],
    };
  }

  async execute(
    ctx: ActionAdapterContext,
    actionId: string,
    params: Record<string, unknown>
  ): Promise<ActionExecutionResult> {
    const startedAt = Date.now();

    if (actionId === "internal.create_task") {
      const title = normalizeRequiredText(params.title, "Judul tugas", 200);
      const description =
        typeof params.description === "string"
          ? params.description.trim().slice(0, 1000) || null
          : null;
      const dueAt = parseOptionalDate(params.dueAt);
      const reminderAt = parseOptionalDate(params.reminderAt);
      const scheduledDate =
        typeof params.scheduledDate === "string" &&
        /^\d{4}-\d{2}-\d{2}$/.test(params.scheduledDate.trim())
          ? params.scheduledDate.trim()
          : new Intl.DateTimeFormat("sv-SE", {
              timeZone: "Asia/Jakarta",
            }).format(dueAt ?? new Date());
      const isPriority = Boolean(params.isPriority);
      let projectId: string | null = null;
      if (isValidUuid(params.projectId)) {
        const [proj] = await db
          .select({ id: projects.id })
          .from(projects)
          .where(and(eq(projects.id, params.projectId), eq(projects.ownerId, ctx.ownerId)))
          .limit(1);
        if (proj) projectId = proj.id;
      }

      const [inserted] = await db
        .insert(tasks)
        .values({
          ownerId: ctx.ownerId,
          projectId,
          title,
          description,
          scheduledDate,
          status: "todo",
          completed: false,
          isPriority,
          dueAt,
          reminderAt,
        })
        .returning({ id: tasks.id, title: tasks.title });

      return {
        actionId,
        provider: this.provider,
        state: "succeeded",
        summary: `Tugas "${inserted.title}" berhasil dibuat untuk ${scheduledDate}.`,
        verified: true,
        resourceId: inserted.id,
        resourceUrl: "/tasks",
        data: { task: inserted },
        durationMs: Date.now() - startedAt,
      };
    }

    if (actionId === "internal.update_task") {
      const taskId = String(params.taskId ?? "");
      if (!isValidUuid(taskId)) {
        throw new Error("ID tugas tidak valid.");
      }
      const now = new Date();
      const patch: Partial<typeof tasks.$inferInsert> = { updatedAt: now };
      if (typeof params.completed === "boolean") {
        patch.completed = params.completed;
        patch.status = params.completed ? "done" : "todo";
        patch.completedAt = params.completed ? now : null;
      }
      if (typeof params.isPriority === "boolean") patch.isPriority = params.isPriority;
      if (params.dueAt !== undefined) patch.dueAt = parseOptionalDate(params.dueAt);
      if (params.reminderAt !== undefined) {
        patch.reminderAt = parseOptionalDate(params.reminderAt);
      }
      if (
        typeof params.scheduledDate === "string" &&
        /^\d{4}-\d{2}-\d{2}$/.test(params.scheduledDate.trim())
      ) {
        patch.scheduledDate = params.scheduledDate.trim();
      }

      const [updated] = await db
        .update(tasks)
        .set(patch)
        .where(and(eq(tasks.id, taskId), eq(tasks.ownerId, ctx.ownerId)))
        .returning({ id: tasks.id, title: tasks.title, completed: tasks.completed });

      if (!updated) throw new Error("Tugas target tidak ditemukan.");

      return {
        actionId,
        provider: this.provider,
        state: "succeeded",
        summary: `Tugas "${updated.title}" berhasil diperbarui.`,
        verified: true,
        resourceId: updated.id,
        resourceUrl: "/tasks",
        data: { task: updated },
        durationMs: Date.now() - startedAt,
      };
    }

    if (actionId === "internal.create_project") {
      const name = normalizeRequiredText(params.name, "Nama proyek", 160);
      const summary = typeof params.summary === "string" ? params.summary.slice(0, 600) : "";
      const [inserted] = await db
        .insert(projects)
        .values({ ownerId: ctx.ownerId, name, summary, status: "active" })
        .returning({ id: projects.id, name: projects.name });

      return {
        actionId,
        provider: this.provider,
        state: "succeeded",
        summary: `Proyek "${inserted.name}" berhasil dibuat.`,
        verified: true,
        resourceId: inserted.id,
        resourceUrl: "/projects",
        data: { project: inserted },
        durationMs: Date.now() - startedAt,
      };
    }

    if (actionId === "internal.create_memory") {
      const title = normalizeRequiredText(params.title, "Judul ingatan", 160);
      const content = normalizeRequiredText(params.content, "Isi ingatan", 4000);
      const tags = parseTags(params.tags);
      const [inserted] = await db
        .insert(memories)
        .values({
          ownerId: ctx.ownerId,
          title,
          content,
          tags,
          source: "JAWIR Action Engine",
          isSensitive: false,
        })
        .returning({ id: memories.id, title: memories.title });

      return {
        actionId,
        provider: this.provider,
        state: "succeeded",
        summary: `Ingatan "${inserted.title}" berhasil disimpan.`,
        verified: true,
        resourceId: inserted.id,
        resourceUrl: "/memory",
        data: { memory: inserted },
        durationMs: Date.now() - startedAt,
      };
    }

    if (actionId === "internal.create_reminder") {
      const title = normalizeRequiredText(params.title, "Judul pengingat", 200);
      const message =
        typeof params.message === "string" && params.message.trim()
          ? params.message.trim().slice(0, 400)
          : title;

      const [inserted] = await db
        .insert(notifications)
        .values({
          ownerId: ctx.ownerId,
          category: "reminder",
          title,
          message,
          priority: "high",
          sourceType: "task",
          relatedUrl: "/notifications",
          deliveryStatus: "sent",
          deduplicationKey: `reminder:${ctx.idempotencyKey}`,
        })
        .returning({ id: notifications.id, title: notifications.title });

      return {
        actionId,
        provider: this.provider,
        state: "succeeded",
        summary: `Pengingat "${inserted.title}" berhasil dijadwalkan di notifikasi.`,
        verified: true,
        resourceId: inserted.id,
        resourceUrl: "/notifications",
        data: { reminder: inserted },
        durationMs: Date.now() - startedAt,
      };
    }

    throw new Error(`Aksi internal tidak didukung: ${actionId}`);
  }

  async verify(
    _ctx: ActionAdapterContext,
    _actionId: string,
    result: ActionExecutionResult
  ): Promise<ActionExecutionResult> {
    return result;
  }

  async reconcile(
    _ctx: ActionAdapterContext,
    actionId: string
  ): Promise<ActionExecutionResult> {
    return {
      actionId,
      provider: this.provider,
      state: "failed",
      summary: "Operasi database internal tidak diselesaikan.",
      verified: false,
      reconciled: true,
      durationMs: 0,
    };
  }

  normalizeError(err: unknown): {
    category: string;
    message: string;
    state: "failed" | "outcome_unknown";
  } {
    return {
      category: "internal_db_error",
      message: err instanceof Error ? err.message : "Gagal menjalankan aksi internal.",
      state: "failed",
    };
  }
}
