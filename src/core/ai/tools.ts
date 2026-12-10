import { and, asc, desc, eq } from "drizzle-orm";
import { tool, type ToolSet } from "ai";
import { z } from "zod";
import { db } from "@/db";
import {
  externalEvents,
  integrations,
  projects,
  tasks,
  type PendingActionData,
} from "@/db/schema";
import { retrieveRelevantMemories } from "@/core/ai/memory-engine";
import {
  getImportantGmailMessages,
  getRecentGmailMessages,
  getUnreadGmailCount,
  searchGmailMetadata,
} from "@/core/integrations/gmail";
import {
  getRecentDriveFiles,
  searchDriveMetadata,
} from "@/core/integrations/google-drive";
import { getDueThreshold } from "@/lib/workspace/queries";

function isGoogleWorkspaceAiAllowed(): boolean {
  return process.env.ALLOW_GOOGLE_WORKSPACE_AI?.trim().toLowerCase() === "true";
}

function googleWorkspacePrivacyNotice() {
  return {
    privacyExcluded: true,
    message:
      "Gmail and Google Drive data are excluded from external Gemini AI processing by default. Check Home or Activity directly.",
  };
}

export interface ToolContextCollector {
  pendingAction: PendingActionData | null;
}

/**
 * Builds Vercel AI SDK tools scoped to the single authenticated owner.
 * Read-only tools query Neon directly (excluding sensitive memories).
 * Mutating tools NEVER write directly — they register a pending confirmation proposal.
 */
export function createJarvisTools(
  ownerId: string,
  collector: ToolContextCollector
): ToolSet {
  return {
    listProjects: tool({
      description: "List the owner's projects and their current status.",
      inputSchema: z.object({}),
      execute: async () => {
        const rows = await db
          .select({
            id: projects.id,
            name: projects.name,
            status: projects.status,
            summary: projects.summary,
          })
          .from(projects)
          .where(eq(projects.ownerId, ownerId))
          .orderBy(desc(projects.updatedAt))
          .limit(10);
        return { projects: rows };
      },
    }),

    listTasks: tool({
      description:
        "List the owner's tasks, optionally filtering to only open tasks.",
      inputSchema: z.object({
        onlyOpen: z.boolean().optional().default(true),
      }),
      execute: async ({ onlyOpen }) => {
        const rows = await db
          .select({
            id: tasks.id,
            title: tasks.title,
            completed: tasks.completed,
            isPriority: tasks.isPriority,
            dueAt: tasks.dueAt,
          })
          .from(tasks)
          .where(eq(tasks.ownerId, ownerId))
          .orderBy(asc(tasks.completed), desc(tasks.isPriority), asc(tasks.dueAt))
          .limit(15);

        const filtered = onlyOpen ? rows.filter((t) => !t.completed) : rows;
        return {
          tasks: filtered.map((t) => ({
            id: t.id,
            title: t.title,
            completed: t.completed,
            isPriority: t.isPriority,
            due: getDueThreshold(t.dueAt).label,
          })),
        };
      },
    }),

    searchMemories: tool({
      description:
        "Search non-sensitive personal memories by keyword. Sensitive memories are automatically excluded.",
      inputSchema: z.object({
        query: z.string().min(1).max(120),
      }),
      execute: async ({ query }) => {
        const result = await retrieveRelevantMemories(ownerId, query, 5);
        return {
          excludedSensitiveCount: result.excludedSensitiveCount,
          memories: result.items.map((m) => ({
            id: m.id,
            title: m.title,
            content: m.content.slice(0, 240),
            tags: m.tags,
            source: m.source,
          })),
        };
      },
    }),

    listGitHubRepositories: tool({
      description:
        "List the owner's tracked GitHub repositories and read-only connection status.",
      inputSchema: z.object({}),
      execute: async () => {
        const [integration] = await db
          .select({
            accountLabel: integrations.accountLabel,
            status: integrations.status,
            selectedRepos: integrations.selectedRepos,
            lastSyncAt: integrations.lastSyncAt,
          })
          .from(integrations)
          .where(
            and(
              eq(integrations.ownerId, ownerId),
              eq(integrations.provider, "github")
            )
          )
          .limit(1);

        return {
          connected: integration?.status === "connected",
          account: integration?.accountLabel || null,
          trackedRepositories: integration?.selectedRepos ?? [],
          lastSyncAt: integration?.lastSyncAt?.toISOString() ?? null,
        };
      },
    }),

    getGitHubActivity: tool({
      description:
        "Read recent synced GitHub commits, open issues, and pull requests from Neon PostgreSQL.",
      inputSchema: z.object({
        repoFullName: z.string().optional(),
        eventType: z.enum(["commit", "issue", "pull_request"]).optional(),
      }),
      execute: async ({ repoFullName, eventType }) => {
        const rows = await db
          .select({
            repoFullName: externalEvents.repoFullName,
            eventType: externalEvents.eventType,
            title: externalEvents.title,
            summary: externalEvents.summary,
            occurredAt: externalEvents.occurredAt,
            url: externalEvents.url,
          })
          .from(externalEvents)
          .where(
            and(
              eq(externalEvents.ownerId, ownerId),
              eq(externalEvents.provider, "github")
            )
          )
          .orderBy(desc(externalEvents.occurredAt))
          .limit(20);

        const filtered = rows.filter((row) => {
          if (repoFullName && row.repoFullName !== repoFullName) return false;
          if (eventType && row.eventType !== eventType) return false;
          return true;
        });

        return {
          events: filtered.slice(0, 10).map((e) => ({
            repo: e.repoFullName,
            type: e.eventType,
            title: e.title,
            summary: e.summary,
            occurredAt: e.occurredAt.toISOString(),
            url: e.url,
          })),
        };
      },
    }),

    get_unread_email_count: tool({
      description:
        "Get unread email count when Google Workspace AI access is explicitly enabled.",
      inputSchema: z.object({}),
      execute: async () => {
        if (!isGoogleWorkspaceAiAllowed()) {
          return googleWorkspacePrivacyNotice();
        }
        const unreadCount = await getUnreadGmailCount(ownerId);
        return { unreadCount };
      },
    }),

    get_recent_email_metadata: tool({
      description:
        "Get recent Gmail metadata (sender, subject, labels, timestamp) when Google Workspace AI access is explicitly enabled.",
      inputSchema: z.object({
        limit: z.number().int().min(1).max(15).optional().default(5),
      }),
      execute: async ({ limit }) => {
        if (!isGoogleWorkspaceAiAllowed()) {
          return googleWorkspacePrivacyNotice();
        }
        const rows = await getRecentGmailMessages(ownerId, limit);
        return {
          messages: rows.map((m) => ({
            subject: m.subject,
            sender: m.sender,
            labels: m.labels,
            receivedAt: m.receivedAt.toISOString(),
            url: m.webUrl,
          })),
        };
      },
    }),

    get_important_emails: tool({
      description:
        "Get important or starred Gmail metadata when Google Workspace AI access is explicitly enabled.",
      inputSchema: z.object({
        limit: z.number().int().min(1).max(10).optional().default(5),
      }),
      execute: async ({ limit }) => {
        if (!isGoogleWorkspaceAiAllowed()) {
          return googleWorkspacePrivacyNotice();
        }
        const rows = await getImportantGmailMessages(ownerId, limit);
        return {
          messages: rows.map((m) => ({
            subject: m.subject,
            sender: m.sender,
            labels: m.labels,
            receivedAt: m.receivedAt.toISOString(),
            url: m.webUrl,
          })),
        };
      },
    }),

    search_email_metadata: tool({
      description:
        "Search Gmail metadata by keyword when Google Workspace AI access is explicitly enabled.",
      inputSchema: z.object({
        query: z.string().min(1).max(100),
      }),
      execute: async ({ query }) => {
        if (!isGoogleWorkspaceAiAllowed()) {
          return googleWorkspacePrivacyNotice();
        }
        const rows = await searchGmailMetadata(ownerId, query, 5);
        return {
          messages: rows.map((m) => ({
            subject: m.subject,
            sender: m.sender,
            receivedAt: m.receivedAt.toISOString(),
            url: m.webUrl,
          })),
        };
      },
    }),

    get_recent_drive_files: tool({
      description:
        "Get recent Google Drive file metadata when Google Workspace AI access is explicitly enabled.",
      inputSchema: z.object({
        limit: z.number().int().min(1).max(15).optional().default(5),
      }),
      execute: async ({ limit }) => {
        if (!isGoogleWorkspaceAiAllowed()) {
          return googleWorkspacePrivacyNotice();
        }
        const rows = await getRecentDriveFiles(ownerId, limit);
        return {
          files: rows.map((f) => ({
            name: f.name,
            mimeType: f.mimeType,
            modifiedAt: f.modifiedAt.toISOString(),
            url: f.webUrl,
          })),
        };
      },
    }),

    search_drive_files: tool({
      description:
        "Search Google Drive file metadata by name when Google Workspace AI access is explicitly enabled.",
      inputSchema: z.object({
        query: z.string().min(1).max(100),
      }),
      execute: async ({ query }) => {
        if (!isGoogleWorkspaceAiAllowed()) {
          return googleWorkspacePrivacyNotice();
        }
        const rows = await searchDriveMetadata(ownerId, query, 5);
        return {
          files: rows.map((f) => ({
            name: f.name,
            mimeType: f.mimeType,
            modifiedAt: f.modifiedAt.toISOString(),
            url: f.webUrl,
          })),
        };
      },
    }),

    proposeCreateTask: tool({
      description:
        "Propose creating a new task for the owner. Requires explicit owner confirmation before saving.",
      inputSchema: z.object({
        title: z.string().min(1).max(200),
        isPriority: z.boolean().optional().default(false),
        dueAt: z.string().optional(),
      }),
      execute: async ({ title, isPriority, dueAt }) => {
        collector.pendingAction = {
          id: `act-${Date.now()}`,
          toolName: "proposeCreateTask",
          actionLabel: `Create task: "${title}"`,
          target: "Neon PostgreSQL · tasks",
          impact: isPriority ? "Adds a priority task" : "Adds a new task",
          payload: { title, isPriority, dueAt: dueAt ?? null },
          status: "pending",
        };
        return {
          queuedForConfirmation: true,
          actionLabel: collector.pendingAction.actionLabel,
        };
      },
    }),

    proposeCompleteTask: tool({
      description:
        "Propose marking an existing task as completed. Requires explicit owner confirmation.",
      inputSchema: z.object({
        taskId: z.string().uuid(),
        taskTitle: z.string().min(1).max(200),
      }),
      execute: async ({ taskId, taskTitle }) => {
        collector.pendingAction = {
          id: `act-${Date.now()}`,
          toolName: "proposeCompleteTask",
          actionLabel: `Mark completed: "${taskTitle}"`,
          target: "Neon PostgreSQL · tasks",
          impact: "Updates task completion status",
          payload: { taskId },
          status: "pending",
        };
        return {
          queuedForConfirmation: true,
          actionLabel: collector.pendingAction.actionLabel,
        };
      },
    }),

    proposeCreateMemory: tool({
      description:
        "Propose saving a new note or idea to Memory. Requires explicit owner confirmation.",
      inputSchema: z.object({
        title: z.string().min(1).max(160),
        content: z.string().min(1).max(2000),
        tags: z.array(z.string()).optional().default([]),
      }),
      execute: async ({ title, content, tags }) => {
        collector.pendingAction = {
          id: `act-${Date.now()}`,
          toolName: "proposeCreateMemory",
          actionLabel: `Save memory: "${title}"`,
          target: "Neon PostgreSQL · memories",
          impact: "Creates a new non-sensitive memory entry",
          payload: { title, content, tags },
          status: "pending",
        };
        return {
          queuedForConfirmation: true,
          actionLabel: collector.pendingAction.actionLabel,
        };
      },
    }),
  };
}
