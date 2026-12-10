import { and, desc, eq, ilike } from "drizzle-orm";
import { db } from "@/db";
import {
  activityLogs,
  driveFiles,
  externalEvents,
  integrations,
  projects,
  type DriveFileRow,
} from "@/db/schema";
import { getValidGoogleAccessToken } from "@/core/integrations/google-oauth";
import { isValidUuid } from "@/lib/workspace/validation";

/**
 * Deterministic read-only Google Drive metadata sync (0 AI calls).
 * Uses drive.metadata.readonly scope; never downloads file contents.
 */
export async function syncDriveMetadata(ownerId: string): Promise<{
  checkedFiles: number;
  upsertedFiles: number;
}> {
  try {
    const { accessToken, accountEmail } = await getValidGoogleAccessToken(
      ownerId,
      "google_drive"
    );

    const params = new URLSearchParams({
      pageSize: "25",
      orderBy: "modifiedTime desc",
      q: "trashed = false",
      fields: "files(id,name,mimeType,modifiedTime,webViewLink)",
    });

    const res = await fetch(
      `https://www.googleapis.com/drive/v3/files?${params.toString()}`,
      {
        headers: { Authorization: `Bearer ${accessToken}` },
        cache: "no-store",
        signal: AbortSignal.timeout(10000),
      }
    );

    if (!res.ok) {
      if (res.status === 429 || res.status === 403) {
        throw new Error("Google Drive API rate limit or permission error.");
      }
      throw new Error(`Google Drive API error (HTTP ${res.status}).`);
    }

    const json = (await res.json()) as {
      files?: {
        id: string;
        name: string;
        mimeType?: string;
        modifiedTime?: string;
        webViewLink?: string;
      }[];
    };

    const files = json.files ?? [];
    const eventCandidates: (typeof externalEvents.$inferInsert)[] = [];

    for (const file of files) {
      const modifiedAt = file.modifiedTime
        ? new Date(file.modifiedTime)
        : new Date();
      const webUrl =
        file.webViewLink ||
        `https://drive.google.com/file/d/${encodeURIComponent(file.id)}/view`;
      const mimeType = file.mimeType ?? "application/octet-stream";

      await db
        .insert(driveFiles)
        .values({
          ownerId,
          fileId: file.id,
          name: file.name.slice(0, 240),
          mimeType,
          webUrl,
          modifiedAt,
        })
        .onConflictDoUpdate({
          target: [driveFiles.ownerId, driveFiles.fileId],
          set: {
            name: file.name.slice(0, 240),
            mimeType,
            webUrl,
            modifiedAt,
            updatedAt: new Date(),
          },
        });

      eventCandidates.push({
        ownerId,
        provider: "google_drive",
        externalId: `drive:${file.id}:${modifiedAt.toISOString()}`,
        eventType: "drive_file",
        repoFullName: accountEmail || "drive",
        title: file.name.slice(0, 160),
        summary: mimeType.replace("application/vnd.google-apps.", "Google "),
        url: webUrl,
        payload: { fileId: file.id, mimeType },
        occurredAt: modifiedAt,
      });
    }

    if (eventCandidates.length > 0) {
      await db
        .insert(externalEvents)
        .values(eventCandidates)
        .onConflictDoNothing({
          target: [
            externalEvents.ownerId,
            externalEvents.provider,
            externalEvents.externalId,
          ],
        });
    }

    await db
      .update(integrations)
      .set({
        status: "connected",
        lastSyncAt: new Date(),
        lastError: null,
        updatedAt: new Date(),
      })
      .where(
        and(
          eq(integrations.ownerId, ownerId),
          eq(integrations.provider, "google_drive")
        )
      );

    await db.insert(activityLogs).values({
      ownerId,
      title: "Synced Google Drive metadata",
      detail: `Indexed ${files.length} recent file${files.length === 1 ? "" : "s"} (metadata only).`,
      category: "update",
      engine: "Drive Sync",
      status: "ok",
      aiCallsUsed: 0,
    });

    return { checkedFiles: files.length, upsertedFiles: files.length };
  } catch (error) {
    const message =
      error instanceof Error ? error.message : "Google Drive sync failed.";
    await db
      .update(integrations)
      .set({
        status: "error",
        lastError: message.slice(0, 240),
        updatedAt: new Date(),
      })
      .where(
        and(
          eq(integrations.ownerId, ownerId),
          eq(integrations.provider, "google_drive")
        )
      );
    throw error;
  }
}

export async function getRecentDriveFiles(
  ownerId: string,
  limitCount = 15
): Promise<DriveFileRow[]> {
  return db
    .select()
    .from(driveFiles)
    .where(eq(driveFiles.ownerId, ownerId))
    .orderBy(desc(driveFiles.modifiedAt))
    .limit(limitCount);
}

export async function searchDriveMetadata(
  ownerId: string,
  query: string,
  limitCount = 10
): Promise<DriveFileRow[]> {
  const pattern = `%${query.trim()}%`;
  return db
    .select()
    .from(driveFiles)
    .where(
      and(eq(driveFiles.ownerId, ownerId), ilike(driveFiles.name, pattern))
    )
    .orderBy(desc(driveFiles.modifiedAt))
    .limit(limitCount);
}

export async function linkDriveFileToProject(
  ownerId: string,
  driveRowId: string,
  projectId: string | null
): Promise<void> {
  if (!isValidUuid(driveRowId)) {
    throw new Error("Invalid Drive file reference.");
  }

  let verifiedProjectId: string | null = null;
  if (projectId) {
    if (!isValidUuid(projectId)) {
      throw new Error("Invalid project ID.");
    }
    const [proj] = await db
      .select({ id: projects.id })
      .from(projects)
      .where(and(eq(projects.id, projectId), eq(projects.ownerId, ownerId)))
      .limit(1);
    if (!proj) {
      throw new Error("Project not found.");
    }
    verifiedProjectId = proj.id;
  }

  await db
    .update(driveFiles)
    .set({ projectId: verifiedProjectId, updatedAt: new Date() })
    .where(and(eq(driveFiles.id, driveRowId), eq(driveFiles.ownerId, ownerId)));
}
