import { and, desc, eq } from "drizzle-orm";
import { db } from "@/db";
import {
  activityLogs,
  externalEvents,
  integrations,
  type ExternalEventRow,
  type IntegrationRow,
} from "@/db/schema";
import {
  fetchRepoCommits,
  fetchRepoOpenIssues,
  fetchRepoPullRequests,
  isValidRepoFullName,
  listAccessibleRepositories,
  verifyGitHubConnection,
} from "@/core/integrations/github";

export async function getGitHubIntegration(
  ownerId: string
): Promise<IntegrationRow | null> {
  const [row] = await db
    .select()
    .from(integrations)
    .where(
      and(
        eq(integrations.ownerId, ownerId),
        eq(integrations.provider, "github")
      )
    )
    .limit(1);

  return row ?? null;
}

export async function getRecentGitHubEvents(
  ownerId: string,
  limitCount = 20
): Promise<ExternalEventRow[]> {
  return db
    .select()
    .from(externalEvents)
    .where(
      and(
        eq(externalEvents.ownerId, ownerId),
        eq(externalEvents.provider, "github")
      )
    )
    .orderBy(desc(externalEvents.occurredAt))
    .limit(limitCount);
}

export async function verifyAndSaveGitHubIntegration(ownerId: string) {
  const info = await verifyGitHubConnection();
  const existing = await getGitHubIntegration(ownerId);

  let selectedRepos = existing?.selectedRepos ?? [];
  if (selectedRepos.length === 0) {
    const repos = await listAccessibleRepositories(5);
    selectedRepos = repos.slice(0, 3).map((r) => r.fullName);
  }

  if (!existing) {
    await db.insert(integrations).values({
      ownerId,
      provider: "github",
      accountLabel: info.login,
      scopes: info.scopes,
      selectedRepos,
      status: "connected",
      lastError: null,
    });
  } else {
    await db
      .update(integrations)
      .set({
        accountLabel: info.login,
        scopes: info.scopes,
        selectedRepos,
        status: "connected",
        lastError: null,
        updatedAt: new Date(),
      })
      .where(eq(integrations.id, existing.id));
  }

  await db.insert(activityLogs).values({
    ownerId,
    title: `Verified GitHub connection (@${info.login})`,
    detail: `Read-only access ready · Tracking ${selectedRepos.length} repositories.`,
    category: "update",
    engine: "GitHub Sync",
    status: "ok",
    aiCallsUsed: 0,
  });

  return { info, selectedRepos };
}

export async function saveSelectedGitHubRepos(
  ownerId: string,
  repos: string[]
): Promise<string[]> {
  const sanitized = Array.from(
    new Set(repos.map((r) => r.trim()).filter(isValidRepoFullName))
  ).slice(0, 5);

  const existing = await getGitHubIntegration(ownerId);
  if (!existing) {
    await db.insert(integrations).values({
      ownerId,
      provider: "github",
      selectedRepos: sanitized,
      status: "connected",
    });
  } else {
    await db
      .update(integrations)
      .set({
        selectedRepos: sanitized,
        updatedAt: new Date(),
      })
      .where(eq(integrations.id, existing.id));
  }

  await db.insert(activityLogs).values({
    ownerId,
    title: "Updated tracked GitHub repositories",
    detail:
      sanitized.length > 0
        ? sanitized.join(", ")
        : "No repositories selected.",
    category: "update",
    engine: "GitHub Sync",
    status: "ok",
    aiCallsUsed: 0,
  });

  return sanitized;
}

export interface GitHubSyncResult {
  syncedRepos: number;
  insertedEvents: number;
  totalFetched: number;
}

/**
 * Deterministic read-only GitHub synchronization (0 AI calls).
 * Deduplicates events via unique index on (owner_id, provider, external_id).
 */
export async function syncGitHubRepositories(
  ownerId: string
): Promise<GitHubSyncResult> {
  const existing = await getGitHubIntegration(ownerId);

  try {
    const info = await verifyGitHubConnection();
    let targetRepos = existing?.selectedRepos ?? [];

    if (targetRepos.length === 0) {
      const repos = await listAccessibleRepositories(5);
      targetRepos = repos.slice(0, 3).map((r) => r.fullName);
    }

    const candidates: (typeof externalEvents.$inferInsert)[] = [];

    for (const repoFullName of targetRepos.slice(0, 5)) {
      const [commits, issues, pulls] = await Promise.all([
        fetchRepoCommits(repoFullName, 5),
        fetchRepoOpenIssues(repoFullName, 5),
        fetchRepoPullRequests(repoFullName, 5),
      ]);

      for (const commit of commits) {
        candidates.push({
          ownerId,
          provider: "github",
          externalId: `commit:${repoFullName}:${commit.sha}`,
          eventType: "commit",
          repoFullName,
          title: commit.message,
          summary: `Commit ${commit.sha.slice(0, 7)} by ${commit.author}`,
          url: commit.htmlUrl,
          payload: {
            sha: commit.sha,
            author: commit.author,
          },
          occurredAt: new Date(commit.occurredAt),
        });
      }

      for (const issue of issues) {
        candidates.push({
          ownerId,
          provider: "github",
          externalId: `issue:${repoFullName}:${issue.number}`,
          eventType: "issue",
          repoFullName,
          title: `#${issue.number} ${issue.title}`,
          summary: `Open issue by ${issue.author}`,
          url: issue.htmlUrl,
          payload: {
            number: issue.number,
            state: issue.state,
            author: issue.author,
          },
          occurredAt: new Date(issue.occurredAt),
        });
      }

      for (const pr of pulls) {
        candidates.push({
          ownerId,
          provider: "github",
          externalId: `pr:${repoFullName}:${pr.number}:${pr.state}`,
          eventType: "pull_request",
          repoFullName,
          title: `PR #${pr.number} ${pr.title}`,
          summary: `${pr.state}${pr.draft ? " (draft)" : ""} by ${pr.author}`,
          url: pr.htmlUrl,
          payload: {
            number: pr.number,
            state: pr.state,
            author: pr.author,
          },
          occurredAt: new Date(pr.occurredAt),
        });
      }
    }

    let insertedEvents = 0;
    if (candidates.length > 0) {
      const inserted = await db
        .insert(externalEvents)
        .values(candidates)
        .onConflictDoNothing({
          target: [
            externalEvents.ownerId,
            externalEvents.provider,
            externalEvents.externalId,
          ],
        })
        .returning({ id: externalEvents.id });
      insertedEvents = inserted.length;
    }

    const now = new Date();
    if (!existing) {
      await db.insert(integrations).values({
        ownerId,
        provider: "github",
        accountLabel: info.login,
        scopes: info.scopes,
        selectedRepos: targetRepos,
        status: "connected",
        lastSyncAt: now,
        lastError: null,
      });
    } else {
      await db
        .update(integrations)
        .set({
          accountLabel: info.login,
          scopes: info.scopes,
          selectedRepos: targetRepos,
          status: "connected",
          lastSyncAt: now,
          lastError: null,
          updatedAt: now,
        })
        .where(eq(integrations.id, existing.id));
    }

    await db.insert(activityLogs).values({
      ownerId,
      title: `Synced ${targetRepos.length} GitHub repositor${targetRepos.length === 1 ? "y" : "ies"}`,
      detail: `${insertedEvents} new event${insertedEvents === 1 ? "" : "s"} recorded (${candidates.length} checked, duplicates ignored).`,
      category: "update",
      engine: "GitHub Sync",
      status: "ok",
      aiCallsUsed: 0,
    });

    return {
      syncedRepos: targetRepos.length,
      insertedEvents,
      totalFetched: candidates.length,
    };
  } catch (error) {
    const message =
      error instanceof Error ? error.message : "GitHub synchronization failed.";

    if (existing) {
      await db
        .update(integrations)
        .set({
          status: "error",
          lastError: message.slice(0, 240),
          updatedAt: new Date(),
        })
        .where(eq(integrations.id, existing.id));
    }

    await db.insert(activityLogs).values({
      ownerId,
      title: "GitHub sync failed",
      detail: message.slice(0, 240),
      category: "error",
      engine: "GitHub Sync",
      status: "failed",
      aiCallsUsed: 0,
    });

    throw error;
  }
}
