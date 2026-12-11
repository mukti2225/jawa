"use server";

import { revalidatePath } from "next/cache";
import { and, eq } from "drizzle-orm";
import { db } from "@/db";
import { memories, visualAnalyses } from "@/db/schema";
import { requireOwnerForAction } from "@/lib/auth/owner";
import { runVisualIntelligenceAnalysis } from "@/core/visual/analyzer";
import type {
  ProcessedImageAttachmentInput,
  VisualAnalysisMode,
} from "@/core/visual/types";
import { isValidUuid } from "./validation";

export async function analyzeVisualAttachmentsAction(input: {
  prompt: string;
  mode?: VisualAnalysisMode | "auto";
  attachments: ProcessedImageAttachmentInput[];
  allowSensitiveOverride?: boolean;
}) {
  try {
    const owner = await requireOwnerForAction();
    const res = await runVisualIntelligenceAnalysis({
      ownerId: owner.userId,
      prompt: input.prompt,
      mode: input.mode ?? "auto",
      attachments: input.attachments,
      allowSensitiveOverride: input.allowSensitiveOverride,
    });
    if (!res.ok) {
      return { ok: false as const, error: res.error };
    }
    revalidatePath("/assistant");
    revalidatePath("/settings");
    return { ok: true as const, data: res };
  } catch (error) {
    return {
      ok: false as const,
      error:
        error instanceof Error
          ? error.message
          : "Gagal menjalankan analisis visual.",
    };
  }
}

export async function saveVisualAnalysisToMemoryAction(input: {
  analysisId: string;
  title: string;
  summaryText: string;
}) {
  try {
    const owner = await requireOwnerForAction();
    if (!isValidUuid(input.analysisId)) {
      return { ok: false as const, error: "ID analisis tidak valid." };
    }

    const [analysis] = await db
      .select({ id: visualAnalyses.id, analysisMode: visualAnalyses.analysisMode })
      .from(visualAnalyses)
      .where(
        and(
          eq(visualAnalyses.id, input.analysisId),
          eq(visualAnalyses.ownerId, owner.userId)
        )
      )
      .limit(1);

    if (!analysis) {
      return { ok: false as const, error: "Riwayat analisis tidak ditemukan." };
    }

    await db.insert(memories).values({
      ownerId: owner.userId,
      title: input.title.trim().slice(0, 140),
      content: input.summaryText.trim().slice(0, 3500),
      tags: ["visual", analysis.analysisMode],
      source: "Assistant",
      isSensitive: false,
      memoryType: "project",
      provenance: `Hasil Analisis Visual (${analysis.analysisMode}) · Disetujui pemilik`,
      verificationStatus: "confirmed",
      accessScope: "agents_allowed",
      aiProcessingAllowed: true,
    });

    revalidatePath("/memory");
    return { ok: true as const };
  } catch (error) {
    return {
      ok: false as const,
      error:
        error instanceof Error
          ? error.message
          : "Gagal menyimpan hasil analisis ke ingatan.",
    };
  }
}

export async function deleteVisualAnalysisAction(input: { analysisId: string }) {
  try {
    const owner = await requireOwnerForAction();
    if (!isValidUuid(input.analysisId)) {
      return { ok: false as const, error: "ID analisis tidak valid." };
    }
    await db
      .delete(visualAnalyses)
      .where(
        and(
          eq(visualAnalyses.id, input.analysisId),
          eq(visualAnalyses.ownerId, owner.userId)
        )
      );
    revalidatePath("/assistant");
    return { ok: true as const };
  } catch (error) {
    return {
      ok: false as const,
      error:
        error instanceof Error
          ? error.message
          : "Gagal menghapus riwayat analisis visual.",
    };
  }
}
