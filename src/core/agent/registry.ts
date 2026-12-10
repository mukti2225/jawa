import { and, desc, eq, gte } from "drizzle-orm";
import { db } from "@/db";
import {
  activityLogs,
  agentDefinitions,
  externalEvents,
  goals,
  intelligenceInsights,
  memories,
  projects,
  tasks,
  type AgentDefinitionRow,
} from "@/db/schema";
import {
  AGENT_IDS,
  AGENT_REGISTRY_SPECS,
  AGENT_TOOL_CATALOG,
  JAWIR_GENERAL_AGENT,
  type AgentId,
} from "./types.ts";

export async function ensureAllAgentDefinitions(
  ownerId: string
): Promise<AgentDefinitionRow[]> {
  const existingRows = await db
    .select()
    .from(agentDefinitions)
    .where(eq(agentDefinitions.ownerId, ownerId));

  const existingIds = new Set(existingRows.map((r) => r.agentId));
  const missingSpecs = AGENT_IDS.filter((id) => !existingIds.has(id)).map(
    (id) => AGENT_REGISTRY_SPECS[id]
  );

  if (missingSpecs.length > 0) {
    await db
      .insert(agentDefinitions)
      .values(
        missingSpecs.map((spec) => ({
          ownerId,
          agentId: spec.agentId,
          name: spec.name,
          description: spec.description,
          version: spec.version,
          enabled: spec.defaultEnabled,
          dailyRunLimit: spec.executionLimits.dailyRunLimit,
          perRunAiLimit: spec.executionLimits.perRunAiLimit,
          maxSteps: spec.executionLimits.maxSteps,
          maxRetries: spec.executionLimits.maxRetries,
          maxReplans: spec.executionLimits.maxReplans,
          allowedCapabilities: spec.allowedCapabilities,
          allowedTools: spec.allowedTools,
          contextPermissions: spec.contextPermissions,
          supportedObjectives: spec.supportedObjectives,
          riskPolicy: spec.riskPolicy,
          approvalPolicy: spec.approvalPolicy,
          emergencyPaused: false,
        }))
      )
      .onConflictDoNothing();
  }

  const allRows = await db
    .select()
    .from(agentDefinitions)
    .where(eq(agentDefinitions.ownerId, ownerId));

  const orderMap = new Map<string, number>(
    AGENT_IDS.map((id, index) => [id, index])
  );
  return allRows.sort(
    (a, b) => (orderMap.get(a.agentId) ?? 99) - (orderMap.get(b.agentId) ?? 99)
  );
}

export async function getAgentDefinitionForOwner(
  ownerId: string,
  agentId: AgentId
): Promise<AgentDefinitionRow> {
  const all = await ensureAllAgentDefinitions(ownerId);
  return (
    all.find((r) => r.agentId === agentId) ??
    all.find((r) => r.agentId === JAWIR_GENERAL_AGENT.agentId) ??
    all[0]
  );
}

export async function ensureDefaultAgentDefinition(
  ownerId: string
): Promise<AgentDefinitionRow> {
  return getAgentDefinitionForOwner(ownerId, JAWIR_GENERAL_AGENT.agentId);
}

export interface AgentToolExecutionResult {
  summary: string;
  sanitizedData: Record<string, unknown>;
}

/**
 * Default-deny authorized tool executor.
 * Strictly scoped to ownerId; excludes Gmail, Google Drive, and sensitive memories.
 */
export async function executeAuthorizedAgentTool(input: {
  ownerId: string;
  toolId: string;
  params: Record<string, unknown>;
  allowedTools: string[];
}): Promise<AgentToolExecutionResult> {
  const spec = AGENT_TOOL_CATALOG[input.toolId];
  if (!spec || !input.allowedTools.includes(input.toolId)) {
    throw new Error(`Alat tidak diizinkan atau tidak terdaftar: ${input.toolId}`);
  }
  if (spec.riskClassification === "prohibited_external_write") {
    throw new Error(`Alat tulis eksternal dilarang: ${input.toolId}`);
  }

  switch (input.toolId) {
    case "read_projects": {
      const rows = await db
        .select({
          id: projects.id,
          name: projects.name,
          summary: projects.summary,
          status: projects.status,
          updatedAt: projects.updatedAt,
        })
        .from(projects)
        .where(eq(projects.ownerId, input.ownerId))
        .orderBy(desc(projects.updatedAt))
        .limit(10);
      return {
        summary: `Mengambil ${rows.length} proyek.`,
        sanitizedData: {
          count: rows.length,
          projects: rows.map((r) => ({
            name: r.name,
            summary: r.summary,
            status: r.status,
          })),
        },
      };
    }

    case "read_tasks": {
      const onlyOpen = input.params.onlyOpen !== false;
      const rows = await db
        .select({
          id: tasks.id,
          title: tasks.title,
          completed: tasks.completed,
          isPriority: tasks.isPriority,
          dueAt: tasks.dueAt,
        })
        .from(tasks)
        .where(
          onlyOpen
            ? and(eq(tasks.ownerId, input.ownerId), eq(tasks.completed, false))
            : eq(tasks.ownerId, input.ownerId)
        )
        .orderBy(desc(tasks.isPriority))
        .limit(20);
      return {
        summary: `Mengambil ${rows.length} tugas${onlyOpen ? " terbuka" : ""}.`,
        sanitizedData: {
          count: rows.length,
          tasks: rows.map((t) => ({
            title: t.title,
            completed: t.completed,
            isPriority: t.isPriority,
            dueAt: t.dueAt ? t.dueAt.toISOString().slice(0, 10) : null,
          })),
        },
      };
    }

    case "read_goals": {
      const rows = await db
        .select({
          title: goals.title,
          status: goals.status,
          progressPercent: goals.progressPercent,
          targetDate: goals.targetDate,
        })
        .from(goals)
        .where(eq(goals.ownerId, input.ownerId))
        .orderBy(desc(goals.updatedAt))
        .limit(10);
      return {
        summary: `Mengambil ${rows.length} tujuan personal.`,
        sanitizedData: {
          count: rows.length,
          goals: rows.map((g) => ({
            title: g.title,
            status: g.status,
            progressPercent: g.progressPercent,
            targetDate: g.targetDate ? g.targetDate.toISOString().slice(0, 10) : null,
          })),
        },
      };
    }

    case "read_calendar": {
      const rows = await db
        .select({
          title: externalEvents.title,
          occurredAt: externalEvents.occurredAt,
        })
        .from(externalEvents)
        .where(
          and(
            eq(externalEvents.ownerId, input.ownerId),
            eq(externalEvents.provider, "google_calendar")
          )
        )
        .orderBy(desc(externalEvents.occurredAt))
        .limit(10);
      return {
        summary: `Mengambil ${rows.length} agenda kalender.`,
        sanitizedData: {
          count: rows.length,
          events: rows.map((e) => ({
            title: e.title,
            at: e.occurredAt.toISOString(),
          })),
        },
      };
    }

    case "find_free_calendar_windows": {
      const rows = await db
        .select({
          title: externalEvents.title,
          occurredAt: externalEvents.occurredAt,
        })
        .from(externalEvents)
        .where(
          and(
            eq(externalEvents.ownerId, input.ownerId),
            eq(externalEvents.provider, "google_calendar")
          )
        )
        .orderBy(desc(externalEvents.occurredAt))
        .limit(15);

      const busyHours = rows.map((e) => e.occurredAt.toISOString());
      return {
        summary: `Memeriksa ${rows.length} agenda tersinkron untuk mendeteksi slot waktu kosong.`,
        sanitizedData: {
          syncedEventCount: rows.length,
          busyTimestamps: busyHours,
          note:
            rows.length === 0
              ? "Tidak ada agenda kalender tersinkron; seluruh blok kerja besok tercatat kosong di data lokal."
              : "Gunakan daftar waktu sibuk di atas untuk memilih blok fokus yang tidak bertabrakan.",
        },
      };
    }

    case "read_github": {
      const rows = await db
        .select({
          repoFullName: externalEvents.repoFullName,
          eventType: externalEvents.eventType,
          title: externalEvents.title,
          occurredAt: externalEvents.occurredAt,
        })
        .from(externalEvents)
        .where(
          and(
            eq(externalEvents.ownerId, input.ownerId),
            eq(externalEvents.provider, "github")
          )
        )
        .orderBy(desc(externalEvents.occurredAt))
        .limit(10);
      return {
        summary: `Mengambil ${rows.length} aktivitas GitHub read-only.`,
        sanitizedData: {
          count: rows.length,
          events: rows.map((e) => ({
            repo: e.repoFullName,
            type: e.eventType,
            title: e.title,
            at: e.occurredAt.toISOString(),
          })),
        },
      };
    }

    case "read_memories": {
      const rows = await db
        .select({
          title: memories.title,
          content: memories.content,
          source: memories.source,
          tags: memories.tags,
          updatedAt: memories.updatedAt,
        })
        .from(memories)
        .where(
          and(
            eq(memories.ownerId, input.ownerId),
            eq(memories.isSensitive, false)
          )
        )
        .orderBy(desc(memories.updatedAt))
        .limit(6);
      return {
        summary: `Mengambil ${rows.length} ingatan non-sensitif.`,
        sanitizedData: {
          count: rows.length,
          memories: rows.map((m) => ({
            title: m.title,
            excerpt: m.content.slice(0, 180),
            source: m.source,
            tags: m.tags,
            updatedAt: m.updatedAt.toISOString().slice(0, 10),
          })),
        },
      };
    }

    case "search_memories": {
      const rawQuery =
        typeof input.params.query === "string" ? input.params.query.trim().toLowerCase() : "";
      const keywords = rawQuery
        .split(/\s+/)
        .filter((w) => w.length >= 3)
        .slice(0, 5);

      const rows = await db
        .select({
          title: memories.title,
          content: memories.content,
          source: memories.source,
          tags: memories.tags,
          updatedAt: memories.updatedAt,
        })
        .from(memories)
        .where(
          and(
            eq(memories.ownerId, input.ownerId),
            eq(memories.isSensitive, false)
          )
        )
        .orderBy(desc(memories.updatedAt))
        .limit(25);

      const matched =
        keywords.length === 0
          ? rows.slice(0, 6)
          : rows
              .filter((m) => {
                const hay = `${m.title} ${m.content} ${m.tags.join(" ")}`.toLowerCase();
                return keywords.some((kw) => hay.includes(kw));
              })
              .slice(0, 6);

      return {
        summary: `Menemukan ${matched.length} ingatan non-sensitif yang relevan.`,
        sanitizedData: {
          queryKeywords: keywords,
          count: matched.length,
          memories: matched.map((m) => ({
            title: m.title,
            excerpt: m.content.slice(0, 200),
            source: m.source,
            tags: m.tags,
            updatedAt: m.updatedAt.toISOString().slice(0, 10),
          })),
        },
      };
    }

    case "detect_memory_duplicates": {
      const rows = await db
        .select({
          id: memories.id,
          title: memories.title,
          tags: memories.tags,
        })
        .from(memories)
        .where(
          and(
            eq(memories.ownerId, input.ownerId),
            eq(memories.isSensitive, false)
          )
        )
        .orderBy(desc(memories.updatedAt))
        .limit(30);

      const groups = new Map<string, string[]>();
      for (const r of rows) {
        const key = r.title.trim().toLowerCase();
        const list = groups.get(key) ?? [];
        list.push(r.title);
        groups.set(key, list);
      }
      const duplicateTitles = Array.from(groups.entries())
        .filter(([, list]) => list.length > 1)
        .map(([k, list]) => ({ normalizedTitle: k, count: list.length }));

      return {
        summary: `Memeriksa ${rows.length} ingatan non-sensitif; ${duplicateTitles.length} potensi duplikasi judul ditemukan.`,
        sanitizedData: {
          inspectedCount: rows.length,
          duplicateCandidates: duplicateTitles,
        },
      };
    }

    case "read_insights": {
      const rows = await db
        .select({
          title: intelligenceInsights.title,
          priority: intelligenceInsights.priority,
          source: intelligenceInsights.source,
        })
        .from(intelligenceInsights)
        .where(
          and(
            eq(intelligenceInsights.ownerId, input.ownerId),
            eq(intelligenceInsights.status, "new")
          )
        )
        .orderBy(desc(intelligenceInsights.updatedAt))
        .limit(10);
      return {
        summary: `Mengambil ${rows.length} insight kecerdasan aktif.`,
        sanitizedData: {
          count: rows.length,
          insights: rows,
        },
      };
    }

    case "analyze_project_progress": {
      const [projRows, taskRows] = await Promise.all([
        db
          .select({ id: projects.id, name: projects.name, status: projects.status })
          .from(projects)
          .where(eq(projects.ownerId, input.ownerId)),
        db
          .select({ projectId: tasks.projectId, completed: tasks.completed })
          .from(tasks)
          .where(eq(tasks.ownerId, input.ownerId)),
      ]);
      const summaries = projRows.map((p) => {
        const linked = taskRows.filter((t) => t.projectId === p.id);
        const done = linked.filter((t) => t.completed).length;
        return {
          name: p.name,
          status: p.status,
          completedTasks: done,
          totalTasks: linked.length,
        };
      });
      return {
        summary: `Menganalisis progres pada ${summaries.length} proyek.`,
        sanitizedData: { projects: summaries },
      };
    }

    case "analyze_task_metrics": {
      const now = new Date();
      const weekAgo = new Date(now.getTime() - 7 * 86400_000);
      const taskRows = await db
        .select({
          completed: tasks.completed,
          isPriority: tasks.isPriority,
          dueAt: tasks.dueAt,
          updatedAt: tasks.updatedAt,
        })
        .from(tasks)
        .where(eq(tasks.ownerId, input.ownerId));

      const completed7d = taskRows.filter(
        (t) => t.completed && t.updatedAt >= weekAgo
      ).length;
      const openTasks = taskRows.filter((t) => !t.completed);
      const overdueOpen = openTasks.filter(
        (t) => t.dueAt !== null && t.dueAt < now
      ).length;
      const priorityOpen = openTasks.filter((t) => t.isPriority).length;

      return {
        summary: `Menghitung metrik 7 hari: ${completed7d} tugas selesai, ${openTasks.length} terbuka (${overdueOpen} terlambat).`,
        sanitizedData: {
          periodDays: 7,
          totalTasks: taskRows.length,
          completedLast7Days: completed7d,
          openTasks: openTasks.length,
          overdueOpenTasks: overdueOpen,
          priorityOpenTasks: priorityOpen,
        },
      };
    }

    case "read_activity_summary": {
      const weekAgo = new Date(Date.now() - 7 * 86400_000);
      const rows = await db
        .select({
          title: activityLogs.title,
          category: activityLogs.category,
          engine: activityLogs.engine,
          createdAt: activityLogs.createdAt,
        })
        .from(activityLogs)
        .where(
          and(
            eq(activityLogs.ownerId, input.ownerId),
            gte(activityLogs.createdAt, weekAgo)
          )
        )
        .orderBy(desc(activityLogs.createdAt))
        .limit(20);

      return {
        summary: `Mengambil ${rows.length} catatan aktivitas 7 hari terakhir.`,
        sanitizedData: {
          periodDays: 7,
          count: rows.length,
          recentTitles: rows.slice(0, 6).map((r) => `${r.title} (${r.engine})`),
        },
      };
    }

    default:
      throw new Error(`Alat ${input.toolId} memerlukan alur persetujuan.`);
  }
}
