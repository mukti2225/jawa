"use server";

import { revalidatePath } from "next/cache";
import {
  saveSelectedGitHubRepos,
  syncGitHubRepositories,
  verifyAndSaveGitHubIntegration,
  type GitHubSyncResult,
} from "@/core/integrations/github-sync";
import {
  getGmailMessageDetail,
  syncGmailMetadata,
} from "@/core/integrations/gmail";
import { syncGoogleCalendar } from "@/core/integrations/google-calendar";
import {
  linkDriveFileToProject,
  syncDriveMetadata,
} from "@/core/integrations/google-drive";
import {
  disconnectGoogleService,
  isGoogleServiceId,
  type GoogleServiceId,
} from "@/core/integrations/google-oauth";
import { requireOwnerForAction } from "@/lib/auth/owner";
import type { ActionResult } from "@/lib/workspace/validation";

export async function verifyGitHubAction(): Promise<
  ActionResult<{ login: string; selectedRepos: string[] }>
> {
  try {
    const owner = await requireOwnerForAction();
    const result = await verifyAndSaveGitHubIntegration(owner.userId);
    revalidatePath("/settings");
    revalidatePath("/activity");
    revalidatePath("/");
    return {
      ok: true,
      data: {
        login: result.info.login,
        selectedRepos: result.selectedRepos,
      },
    };
  } catch (error) {
    return {
      ok: false,
      error:
        error instanceof Error
          ? error.message
          : "Unable to verify GitHub connection.",
    };
  }
}

export async function updateGitHubReposAction(input: {
  repos: string[];
}): Promise<ActionResult<{ selectedRepos: string[] }>> {
  try {
    const owner = await requireOwnerForAction();
    const selectedRepos = await saveSelectedGitHubRepos(
      owner.userId,
      input.repos
    );
    revalidatePath("/settings");
    revalidatePath("/activity");
    return { ok: true, data: { selectedRepos } };
  } catch (error) {
    return {
      ok: false,
      error:
        error instanceof Error
          ? error.message
          : "Unable to update repository selection.",
    };
  }
}

export async function syncGitHubAction(): Promise<
  ActionResult<GitHubSyncResult>
> {
  try {
    const owner = await requireOwnerForAction();
    const result = await syncGitHubRepositories(owner.userId);
    revalidatePath("/settings");
    revalidatePath("/activity");
    revalidatePath("/assistant");
    revalidatePath("/");
    return { ok: true, data: result };
  } catch (error) {
    return {
      ok: false,
      error:
        error instanceof Error
          ? error.message
          : "Unable to synchronize GitHub activity.",
    };
  }
}

export async function syncGoogleServiceAction(input: {
  service: GoogleServiceId;
}): Promise<ActionResult<{ summary: string }>> {
  try {
    const owner = await requireOwnerForAction();
    if (!isGoogleServiceId(input.service)) {
      return { ok: false, error: "Invalid Google service." };
    }

    let summary = "";
    if (input.service === "google_calendar") {
      const res = await syncGoogleCalendar(owner.userId);
      summary = `Synced Calendar: ${res.insertedEvents} new events (${res.syncedEvents} checked, 0 AI calls).`;
    } else if (input.service === "gmail") {
      const res = await syncGmailMetadata(owner.userId);
      summary = `Synced Gmail: ${res.checkedMessages} messages checked, ${res.unreadCount} unread (0 AI calls).`;
    } else {
      const res = await syncDriveMetadata(owner.userId);
      summary = `Synced Drive: ${res.checkedFiles} files indexed (metadata only, 0 AI calls).`;
    }

    revalidatePath("/settings");
    revalidatePath("/activity");
    revalidatePath("/projects");
    revalidatePath("/");
    return { ok: true, data: { summary } };
  } catch (error) {
    return {
      ok: false,
      error:
        error instanceof Error
          ? error.message
          : "Unable to synchronize Google service.",
    };
  }
}

export async function disconnectGoogleServiceAction(input: {
  service: GoogleServiceId;
}): Promise<ActionResult<{ revokedSharedToken: boolean }>> {
  try {
    const owner = await requireOwnerForAction();
    if (!isGoogleServiceId(input.service)) {
      return { ok: false, error: "Invalid Google service." };
    }

    const res = await disconnectGoogleService(owner.userId, input.service);
    revalidatePath("/settings");
    revalidatePath("/activity");
    revalidatePath("/projects");
    revalidatePath("/");
    return { ok: true, data: res };
  } catch (error) {
    return {
      ok: false,
      error:
        error instanceof Error
          ? error.message
          : "Unable to disconnect Google service.",
    };
  }
}

export async function linkDriveFileProjectAction(input: {
  driveRowId: string;
  projectId: string | null;
}): Promise<ActionResult> {
  try {
    const owner = await requireOwnerForAction();
    await linkDriveFileToProject(
      owner.userId,
      input.driveRowId,
      input.projectId
    );
    revalidatePath("/projects");
    revalidatePath("/");
    return { ok: true, data: undefined };
  } catch (error) {
    return {
      ok: false,
      error:
        error instanceof Error ? error.message : "Unable to link Drive file.",
    };
  }
}

export async function getGmailDetailAction(input: {
  messageId: string;
}): Promise<
  ActionResult<{
    sender: string;
    subject: string;
    snippet: string;
    labels: string[];
    webUrl: string;
  }>
> {
  try {
    const owner = await requireOwnerForAction();
    const detail = await getGmailMessageDetail(owner.userId, input.messageId);
    if (!detail) {
      return { ok: false, error: "Email metadata not found." };
    }
    return {
      ok: true,
      data: {
        sender: detail.sender,
        subject: detail.subject,
        snippet: detail.snippet,
        labels: detail.labels,
        webUrl: detail.webUrl,
      },
    };
  } catch (error) {
    return {
      ok: false,
      error:
        error instanceof Error ? error.message : "Unable to load email detail.",
    };
  }
}

export async function toggleGoogleCalendarWriteAction(
  enabled: boolean
): Promise<ActionResult<{ writeCapabilityEnabled: boolean }>> {
  try {
    const owner = await requireOwnerForAction();
    const { setGoogleCalendarWriteEnabled } = await import(
      "@/core/integrations/google-oauth"
    );
    const res = await setGoogleCalendarWriteEnabled(owner.userId, enabled);
    if (!res.ok) {
      return { ok: false, error: res.reason ?? "Gagal mengubah hak tulis kalender." };
    }
    revalidatePath("/settings");
    revalidatePath("/settings/capabilities");
    return { ok: true, data: { writeCapabilityEnabled: res.writeCapabilityEnabled } };
  } catch (error) {
    return {
      ok: false,
      error:
        error instanceof Error ? error.message : "Gagal mengubah izin kalender.",
    };
  }
}
