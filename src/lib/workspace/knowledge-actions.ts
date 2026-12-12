"use server";

import { revalidatePath } from "next/cache";
import { requireOwnerForAction } from "@/lib/auth/owner";
import { invalidateOwnerContextCache } from "@/core/ai/context-engine";
import {
  syncDeterministicKnowledgeGraph,
  suggestKnowledgeFromMemoryWithGemini,
} from "@/core/knowledge/extractor";
import {
  correctMemoryWithTemporalHistory,
  reviewKnowledgeSuggestion,
  secureDeleteEntity,
  updateMemoryVerification,
} from "@/core/knowledge/lifecycle";
import {
  MEMORY_TYPES,
  VERIFICATION_STATUSES,
  type KnowledgeVerificationStatus,
  type MemoryType,
} from "@/core/knowledge/types";
import { isValidUuid } from "./validation";

function toErrorMessage(error: unknown, fallback: string): string {
  return error instanceof Error && error.message.trim()
    ? error.message
    : fallback;
}

export async function syncKnowledgeGraphAction() {
  try {
    const owner = await requireOwnerForAction();
    const result = await syncDeterministicKnowledgeGraph(owner.userId);
    revalidatePath("/memory");
    revalidatePath("/assistant");
    return { ok: true as const, data: result };
  } catch (error) {
    return {
      ok: false as const,
      error: toErrorMessage(error, "Gagal menyinkronkan Peta Pengetahuan."),
    };
  }
}

export async function suggestKnowledgeWithGeminiAction(input: {
  memoryId: string;
}) {
  try {
    const owner = await requireOwnerForAction();
    if (!isValidUuid(input.memoryId)) {
      return { ok: false as const, error: "ID ingatan tidak valid." };
    }
    const res = await suggestKnowledgeFromMemoryWithGemini(
      owner.userId,
      input.memoryId
    );
    revalidatePath("/memory");
    return res.ok
      ? { ok: true as const, data: res }
      : { ok: false as const, error: res.message };
  } catch (error) {
    return {
      ok: false as const,
      error: toErrorMessage(error, "Gagal menghasilkan saran pengetahuan."),
    };
  }
}

export async function correctMemoryAction(input: {
  memoryId: string;
  title: string;
  content: string;
  memoryType?: string;
}) {
  try {
    const owner = await requireOwnerForAction();
    if (!isValidUuid(input.memoryId)) {
      return { ok: false as const, error: "ID ingatan tidak valid." };
    }
    const memoryType = MEMORY_TYPES.includes(input.memoryType as MemoryType)
      ? (input.memoryType as MemoryType)
      : undefined;

    const res = await correctMemoryWithTemporalHistory(
      owner.userId,
      input.memoryId,
      {
        title: input.title,
        content: input.content,
        memoryType,
      }
    );
    if (!res.ok) {
      return { ok: false as const, error: res.error ?? "Gagal mengoreksi ingatan." };
    }
    revalidatePath("/memory");
    revalidatePath("/activity");
    invalidateOwnerContextCache(owner.userId);
    return { ok: true as const, data: res };
  } catch (error) {
    return {
      ok: false as const,
      error: toErrorMessage(error, "Gagal mengoreksi ingatan."),
    };
  }
}

export async function updateMemoryVerificationAction(input: {
  memoryId: string;
  status: string;
}) {
  try {
    const owner = await requireOwnerForAction();
    if (!isValidUuid(input.memoryId)) {
      return { ok: false as const, error: "ID ingatan tidak valid." };
    }
    if (
      !VERIFICATION_STATUSES.includes(
        input.status as KnowledgeVerificationStatus
      )
    ) {
      return { ok: false as const, error: "Status verifikasi tidak valid." };
    }
    const res = await updateMemoryVerification(
      owner.userId,
      input.memoryId,
      input.status as KnowledgeVerificationStatus
    );
    if (!res.ok) {
      return { ok: false as const, error: res.error ?? "Gagal memperbarui status." };
    }
    revalidatePath("/memory");
    invalidateOwnerContextCache(owner.userId);
    return { ok: true as const };
  } catch (error) {
    return {
      ok: false as const,
      error: toErrorMessage(error, "Gagal memperbarui status verifikasi."),
    };
  }
}

export async function reviewKnowledgeSuggestionAction(input: {
  suggestionId: string;
  decision: "approved" | "rejected" | "dismissed";
}) {
  try {
    const owner = await requireOwnerForAction();
    if (!isValidUuid(input.suggestionId)) {
      return { ok: false as const, error: "ID saran tidak valid." };
    }
    const res = await reviewKnowledgeSuggestion(
      owner.userId,
      input.suggestionId,
      input.decision
    );
    revalidatePath("/memory");
    return res.ok
      ? { ok: true as const, message: res.message }
      : { ok: false as const, error: res.message };
  } catch (error) {
    return {
      ok: false as const,
      error: toErrorMessage(error, "Gagal memproses saran pengetahuan."),
    };
  }
}

export async function deleteKnowledgeEntityAction(input: { entityId: string }) {
  try {
    const owner = await requireOwnerForAction();
    if (!isValidUuid(input.entityId)) {
      return { ok: false as const, error: "ID entitas tidak valid." };
    }
    await secureDeleteEntity(owner.userId, input.entityId);
    revalidatePath("/memory");
    invalidateOwnerContextCache(owner.userId);
    return { ok: true as const };
  } catch (error) {
    return {
      ok: false as const,
      error: toErrorMessage(error, "Gagal menghapus entitas pengetahuan."),
    };
  }
}
