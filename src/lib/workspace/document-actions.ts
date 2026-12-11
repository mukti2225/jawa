"use server";

import { revalidatePath } from "next/cache";
import { requireOwnerForAction } from "@/lib/auth/owner";
import {
  compareTwoDocumentsDeterministic,
  deleteMultimodalDocument,
  ingestBinaryDocument,
  ingestTextDocument,
  retrieveRelevantDocumentChunks,
  toggleDocumentAiPermission,
} from "@/core/documents/engine";
import { isValidUuid } from "./validation";

export async function uploadDocumentAction(input: {
  fileName: string;
  mimeType: string;
  sizeBytes: number;
  textContent: string;
  aiProcessingAllowed?: boolean;
}) {
  try {
    const owner = await requireOwnerForAction();
    const res = await ingestTextDocument(owner.userId, input);
    if (!res.ok) {
      return { ok: false as const, error: res.error };
    }
    revalidatePath("/assistant");
    revalidatePath("/memory");
    return {
      ok: true as const,
      document: {
        id: res.document.id,
        fileName: res.document.fileName,
        documentKind: res.document.documentKind,
        chunkCount: res.document.chunkCount,
        spreadsheetSummary: res.document.spreadsheetSummary,
        reused: res.reused,
        warnings: res.warnings ?? [],
      },
    };
  } catch (error) {
    return {
      ok: false as const,
      error:
        error instanceof Error ? error.message : "Gagal memproses dokumen.",
    };
  }
}

export async function uploadBinaryDocumentAction(input: {
  fileName: string;
  mimeType: string;
  sizeBytes: number;
  base64Data: string;
  aiProcessingAllowed?: boolean;
}) {
  try {
    const owner = await requireOwnerForAction();
    const res = await ingestBinaryDocument(owner.userId, input);
    if (!res.ok) {
      return { ok: false as const, error: res.error };
    }
    revalidatePath("/assistant");
    revalidatePath("/memory");
    return {
      ok: true as const,
      document: {
        id: res.document.id,
        fileName: res.document.fileName,
        documentKind: res.document.documentKind,
        chunkCount: res.document.chunkCount,
        spreadsheetSummary: res.document.spreadsheetSummary,
        reused: res.reused,
        warnings: res.warnings,
      },
    };
  } catch (error) {
    return {
      ok: false as const,
      error:
        error instanceof Error
          ? error.message
          : "Gagal memproses dokumen biner (PDF/DOCX/XLSX).",
    };
  }
}

export async function toggleDocumentAiPermissionAction(input: {
  documentId: string;
  allowed: boolean;
}) {
  try {
    const owner = await requireOwnerForAction();
    if (!isValidUuid(input.documentId)) {
      return { ok: false as const, error: "ID dokumen tidak valid." };
    }
    await toggleDocumentAiPermission(owner.userId, input.documentId, input.allowed);
    revalidatePath("/memory");
    revalidatePath("/assistant");
    return { ok: true as const };
  } catch (error) {
    return {
      ok: false as const,
      error:
        error instanceof Error
          ? error.message
          : "Gagal memperbarui izin pemrosesan AI.",
    };
  }
}

export async function compareDocumentsAction(input: {
  docIdA: string;
  docIdB: string;
}) {
  try {
    const owner = await requireOwnerForAction();
    if (!isValidUuid(input.docIdA) || !isValidUuid(input.docIdB)) {
      return { ok: false as const, error: "ID dokumen tidak valid." };
    }
    const res = await compareTwoDocumentsDeterministic(
      owner.userId,
      input.docIdA,
      input.docIdB
    );
    if (!res) {
      return { ok: false as const, error: "Dokumen tidak ditemukan." };
    }
    return { ok: true as const, data: res };
  } catch (error) {
    return {
      ok: false as const,
      error:
        error instanceof Error ? error.message : "Gagal membandingkan dokumen.",
    };
  }
}

export async function queryDocumentsAction(input: {
  query: string;
  documentIds?: string[];
}) {
  try {
    const owner = await requireOwnerForAction();
    const res = await retrieveRelevantDocumentChunks(owner.userId, input.query, {
      documentIds: input.documentIds,
      forExternalAi: false,
      limit: 6,
    });
    return { ok: true as const, data: res };
  } catch (error) {
    return {
      ok: false as const,
      error:
        error instanceof Error
          ? error.message
          : "Gagal menelusuri isi dokumen.",
    };
  }
}

export async function deleteDocumentAction(input: { documentId: string }) {
  try {
    const owner = await requireOwnerForAction();
    if (!isValidUuid(input.documentId)) {
      return { ok: false as const, error: "ID dokumen tidak valid." };
    }
    await deleteMultimodalDocument(owner.userId, input.documentId);
    revalidatePath("/assistant");
    revalidatePath("/memory");
    return { ok: true as const };
  } catch (error) {
    return {
      ok: false as const,
      error:
        error instanceof Error ? error.message : "Gagal menghapus dokumen.",
    };
  }
}
