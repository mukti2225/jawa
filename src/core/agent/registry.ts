import { and, desc, eq, gte, isNull, lt } from "drizzle-orm";
import { db } from "@/db";
import {
  activityLogs,
  agentDefinitions,
  externalEvents,
  goals,
  integrations,
  intelligenceInsights,
  knowledgeEntities,
  memories,
  multimodalDocuments,
  notifications,
  profiles,
  projects,
  tasks,
  visualAnalyses,
  type AgentDefinitionRow,
} from "@/db/schema";
import { analyzeCalendarSchedule } from "@/core/tools/calendar";
import {
  executeCalculator,
  executeDataProcessing,
  executeDateTimeUtility,
  executeTextProcessing,
} from "@/core/tools/utilities";
import { fetchRssFeedEntries, readPublicWebPage } from "@/core/research/providers";
import { runResearchPipeline } from "@/core/research/engine";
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
        .limit(20);

      const targetDateJakarta =
        typeof input.params.targetDateJakarta === "string"
          ? input.params.targetDateJakarta
          : undefined;
      const analysis = analyzeCalendarSchedule({
        events: rows.map((e) => ({ title: e.title, startAt: e.occurredAt })),
        targetDateJakarta,
      });

      return {
        summary: `Menganalisis ${analysis.totalEvents} agenda pada ${analysis.targetDateJakarta}: ${analysis.conflicts.length} konflik, ${analysis.freeWindows.length} slot kosong.`,
        sanitizedData: {
          ...analysis,
          syncedEventCount: rows.length,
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

    case "read_project_detail": {
      const queryName =
        typeof input.params.projectName === "string"
          ? input.params.projectName.trim().toLowerCase()
          : "";
      const projRows = await db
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
      const target =
        (queryName
          ? projRows.find((p) => p.name.toLowerCase().includes(queryName))
          : projRows[0]) ?? null;
      if (!target) {
        return {
          summary: "Proyek yang dimaksud tidak ditemukan.",
          sanitizedData: { found: false, project: null },
        };
      }
      const linkedTasks = await db
        .select({
          title: tasks.title,
          completed: tasks.completed,
          isPriority: tasks.isPriority,
          dueAt: tasks.dueAt,
        })
        .from(tasks)
        .where(and(eq(tasks.ownerId, input.ownerId), eq(tasks.projectId, target.id)))
        .limit(15);
      return {
        summary: `Detail proyek ${target.name} (${linkedTasks.length} tugas terkait).`,
        sanitizedData: {
          found: true,
          project: {
            name: target.name,
            summary: target.summary,
            status: target.status,
          },
          tasks: linkedTasks.map((t) => ({
            title: t.title,
            completed: t.completed,
            isPriority: t.isPriority,
            dueAt: t.dueAt ? t.dueAt.toISOString().slice(0, 10) : null,
          })),
        },
      };
    }

    case "find_overdue_tasks": {
      const now = new Date();
      const rows = await db
        .select({
          title: tasks.title,
          isPriority: tasks.isPriority,
          dueAt: tasks.dueAt,
        })
        .from(tasks)
        .where(
          and(
            eq(tasks.ownerId, input.ownerId),
            eq(tasks.completed, false),
            lt(tasks.dueAt, now)
          )
        )
        .orderBy(desc(tasks.isPriority))
        .limit(15);
      return {
        summary: `Ditemukan ${rows.length} tugas terbuka yang melewati tenggat.`,
        sanitizedData: {
          count: rows.length,
          overdueTasks: rows.map((t) => ({
            title: t.title,
            isPriority: t.isPriority,
            dueAt: t.dueAt ? t.dueAt.toISOString().slice(0, 10) : null,
          })),
        },
      };
    }

    case "read_knowledge_graph": {
      const rows = await db
        .select({
          entityType: knowledgeEntities.entityType,
          canonicalName: knowledgeEntities.canonicalName,
          description: knowledgeEntities.description,
          verificationStatus: knowledgeEntities.verificationStatus,
        })
        .from(knowledgeEntities)
        .where(
          and(
            eq(knowledgeEntities.ownerId, input.ownerId),
            eq(knowledgeEntities.aiProcessingAllowed, true),
            isNull(knowledgeEntities.mergedIntoId)
          )
        )
        .orderBy(desc(knowledgeEntities.updatedAt))
        .limit(15);
      return {
        summary: `Mengambil ${rows.length} entitas Knowledge Graph yang diizinkan.`,
        sanitizedData: { count: rows.length, entities: rows },
      };
    }

    case "read_preferences": {
      const [prof] = await db
        .select({
          displayName: profiles.displayName,
          timezone: profiles.timezone,
        })
        .from(profiles)
        .where(eq(profiles.id, input.ownerId))
        .limit(1);
      return {
        summary: "Mengambil preferensi dasar pemilik.",
        sanitizedData: {
          displayName: prof?.displayName ?? "Pemilik",
          timezone: prof?.timezone ?? "Asia/Jakarta",
        },
      };
    }

    case "read_notifications_summary": {
      const rows = await db
        .select({
          title: notifications.title,
          priority: notifications.priority,
          category: notifications.category,
        })
        .from(notifications)
        .where(
          and(
            eq(notifications.ownerId, input.ownerId),
            isNull(notifications.readAt),
            isNull(notifications.dismissedAt)
          )
        )
        .orderBy(desc(notifications.createdAt))
        .limit(10);
      return {
        summary: `Terdapat ${rows.length} notifikasi belum dibaca.`,
        sanitizedData: { unreadCount: rows.length, notifications: rows },
      };
    }

    case "read_system_health": {
      const [intRows, profRows] = await Promise.all([
        db
          .select({
            provider: integrations.provider,
            status: integrations.status,
            lastSyncAt: integrations.lastSyncAt,
          })
          .from(integrations)
          .where(eq(integrations.ownerId, input.ownerId)),
        db
          .select({ aiDailyLimit: profiles.aiDailyLimit })
          .from(profiles)
          .where(eq(profiles.id, input.ownerId))
          .limit(1),
      ]);
      return {
        summary: `Memeriksa kondisi sistem (${intRows.length} integrasi terdaftar).`,
        sanitizedData: {
          aiDailyLimit: profRows[0]?.aiDailyLimit ?? 400,
          integrations: intRows.map((i) => ({
            provider: i.provider,
            status: i.status,
            lastSyncAt: i.lastSyncAt?.toISOString() ?? null,
          })),
        },
      };
    }

    case "read_document_summary": {
      const rows = await db
        .select({
          fileName: multimodalDocuments.fileName,
          documentKind: multimodalDocuments.documentKind,
          chunkCount: multimodalDocuments.chunkCount,
          spreadsheetSummary: multimodalDocuments.spreadsheetSummary,
        })
        .from(multimodalDocuments)
        .where(
          and(
            eq(multimodalDocuments.ownerId, input.ownerId),
            eq(multimodalDocuments.status, "processed"),
            eq(multimodalDocuments.aiProcessingAllowed, true)
          )
        )
        .orderBy(desc(multimodalDocuments.createdAt))
        .limit(8);
      return {
        summary: `Mengambil metadata ${rows.length} dokumen terproses.`,
        sanitizedData: { count: rows.length, documents: rows },
      };
    }

    case "read_visual_analysis": {
      const rows = await db
        .select({
          analysisMode: visualAnalyses.analysisMode,
          prompt: visualAnalyses.prompt,
          resultStructured: visualAnalyses.resultStructured,
          createdAt: visualAnalyses.createdAt,
        })
        .from(visualAnalyses)
        .where(eq(visualAnalyses.ownerId, input.ownerId))
        .orderBy(desc(visualAnalyses.createdAt))
        .limit(5);
      return {
        summary: `Mengambil ${rows.length} hasil analisis visual terbaru.`,
        sanitizedData: {
          count: rows.length,
          analyses: rows.map((r) => ({
            mode: r.analysisMode,
            prompt: r.prompt.slice(0, 120),
            summary: r.resultStructured.summary,
            createdAt: r.createdAt.toISOString(),
          })),
        },
      };
    }

    case "read_public_web": {
      const url = typeof input.params.url === "string" ? input.params.url.trim() : "";
      if (!url) throw new Error("Parameter url wajib diisi.");
      const page = await readPublicWebPage(url);
      return {
        summary: `Membaca halaman publik: ${page.title}`,
        sanitizedData: {
          url: page.url,
          title: page.title,
          domain: page.domain,
          excerpt: page.mainText.slice(0, 800),
          retrievedAt: page.retrievedAt,
        },
      };
    }

    case "fetch_rss_feed": {
      const feedUrl =
        typeof input.params.feedUrl === "string" ? input.params.feedUrl.trim() : "";
      if (!feedUrl) throw new Error("Parameter feedUrl wajib diisi.");
      const { entries } = await fetchRssFeedEntries(feedUrl);
      return {
        summary: `Mengambil ${entries.length} entri RSS terverifikasi.`,
        sanitizedData: {
          count: entries.length,
          entries: entries.slice(0, 5),
        },
      };
    }

    case "run_research_synthesis": {
      const query =
        typeof input.params.query === "string" ? input.params.query.trim() : "";
      if (!query) throw new Error("Parameter query wajib diisi.");
      const report = await runResearchPipeline({
        ownerId: input.ownerId,
        prompt: query,
        searchPreference: "auto",
      });
      return {
        summary: report.directAnswer,
        sanitizedData: {
          status: report.status,
          citations: report.citations,
          limitations: report.limitations,
        },
      };
    }

    case "calculate_math": {
      const res = executeCalculator({
        operation: (input.params.operation as never) ?? "sum",
        values: Array.isArray(input.params.values)
          ? (input.params.values as number[])
          : [],
      });
      if (!res.ok) throw new Error(res.error);
      return {
        summary: `Hasil kalkulasi (${res.operation}): ${res.formatted}`,
        sanitizedData: res,
      };
    }

    case "calculate_datetime": {
      const res = executeDateTimeUtility({
        operation: (input.params.operation as never) ?? "date_diff",
        startIso:
          typeof input.params.startIso === "string"
            ? input.params.startIso
            : new Date().toISOString(),
        endIso:
          typeof input.params.endIso === "string" ? input.params.endIso : undefined,
        targetTimeZone:
          typeof input.params.targetTimeZone === "string"
            ? input.params.targetTimeZone
            : "Asia/Jakarta",
      });
      if (!res.ok) throw new Error(res.error);
      return {
        summary: `Hasil kalkulasi waktu (${res.operation}).`,
        sanitizedData: res.data,
      };
    }

    case "process_structured_data": {
      const res = executeDataProcessing({
        operation: (input.params.operation as never) ?? "count",
        items: Array.isArray(input.params.items)
          ? (input.params.items as Array<Record<string, unknown>>)
          : [],
        field: typeof input.params.field === "string" ? input.params.field : undefined,
      });
      if (!res.ok) throw new Error(res.error);
      return {
        summary: `Pemrosesan data (${res.operation}) selesai.`,
        sanitizedData: res.data,
      };
    }

    case "process_text": {
      const res = executeTextProcessing({
        operation: (input.params.operation as never) ?? "word_count",
        text: typeof input.params.text === "string" ? input.params.text : "",
        compareText:
          typeof input.params.compareText === "string"
            ? input.params.compareText
            : undefined,
      });
      if (!res.ok) throw new Error(res.error);
      return {
        summary: `Pemrosesan teks (${res.operation}) selesai.`,
        sanitizedData: res.data,
      };
    }

    default:
      throw new Error(`Alat ${input.toolId} memerlukan alur persetujuan.`);
  }
}
