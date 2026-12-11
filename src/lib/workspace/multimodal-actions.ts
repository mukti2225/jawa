"use server";

import { revalidatePath } from "next/cache";
import { requireOwnerForAction } from "@/lib/auth/owner";
import {
  runUnifiedMultimodalInteraction,
  type UnifiedMultimodalInput,
} from "@/core/multimodal/orchestrator";

export async function sendUnifiedMultimodalAction(
  input: Omit<UnifiedMultimodalInput, "ownerId">
) {
  try {
    const owner = await requireOwnerForAction();
    const res = await runUnifiedMultimodalInteraction({
      ...input,
      ownerId: owner.userId,
    });
    if (!res.ok) {
      return { ok: false as const, error: res.error };
    }
    revalidatePath("/assistant");
    revalidatePath("/settings");
    revalidatePath("/activity");
    return { ok: true as const, data: res };
  } catch (error) {
    return {
      ok: false as const,
      error:
        error instanceof Error
          ? error.message
          : "Gagal memproses instruksi multimodal.",
    };
  }
}
