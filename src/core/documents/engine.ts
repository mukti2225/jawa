import crypto from "node:crypto";
import { and, desc, eq, inArray, lt } from "drizzle-orm";
import { db } from "@/db";
import {
  documentChunks,
  multimodalDocuments,
  type MultimodalDocumentRow,
} from "@/db/schema";
import {
  chunkDocumentText,
  computeDeterministicDocumentDiff,
  detectDocumentKind,
  parseSpreadsheetSummary,
  rankDocumentChunks,
  sanitizeDocumentFileName,
  validateBinaryDocumentSignature,
  validateDocumentPayload,
  type RankedDocumentChunk,
} from "./pure.ts";
import { parseDocxBuffer, parsePdfBuffer, parseXlsxBuffer } from "./parsers.ts";
import type {
  BinaryDocumentUploadPayload,
  DocumentUploadPayload,
} from "./types.ts";

export async function ingestTextDocument(
  ownerId: string,
  payload: DocumentUploadPayload
): Promise<
  | {
      ok: true;
      document: MultimodalDocumentRow;
      reused: boolean;
      warnings?: string[];
    }
  | { ok: false; error: string }
> {
  const cleanName = sanitizeDocumentFileName(payload.fileName);
  const check = validateDocumentPayload({
    fileName: cleanName,
    mimeType: payload.mimeType,
    sizeBytes: payload.sizeBytes,
    textContent: payload.textContent,
  });

  if (!check.valid || !check.kind) {
    return { ok: false, error: check.reason ?? "Dokumen tidak valid." };
  }

  const contentHash = crypto
    .createHash("sha256")
    .update(payload.textContent)
    .digest("hex");

  const [existing] = await db
    .select()
    .from(multimodalDocuments)
    .where(
      and(
        eq(multimodalDocuments.ownerId, ownerId),
        eq(multimodalDocuments.contentHash, contentHash)
      )
    )
    .limit(1);

  if (existing && existing.status === "processed") {
    return { ok: true, document: existing, reused: true };
  }

  const chunks = chunkDocumentText(payload.textContent, check.kind);
  const spreadsheetSummary =
    check.kind === "csv"
      ? parseSpreadsheetSummary(payload.textContent, ",")
      : check.kind === "tsv"
        ? parseSpreadsheetSummary(payload.textContent, "\t")
        : null;

  const [doc] = await db
    .insert(multimodalDocuments)
    .values({
      ownerId,
      projectId: payload.projectId ?? null,
      fileName: cleanName,
      mimeType: payload.mimeType || "text/plain",
      documentKind: check.kind,
      sizeBytes: payload.sizeBytes,
      contentHash,
      chunkCount: chunks.length,
      spreadsheetSummary,
      status: "processed",
      aiProcessingAllowed: payload.aiProcessingAllowed !== false,
      retentionPolicy: "extracted_only",
    })
    .returning();

  if (chunks.length > 0) {
    await db.insert(documentChunks).values(
      chunks.map((c) => ({
        ownerId,
        documentId: doc.id,
        chunkIndex: c.chunkIndex,
        sectionLabel: c.sectionLabel,
        content: c.content,
        tokenEstimate: c.tokenEstimate,
      }))
    );
  }

  return { ok: true, document: doc, reused: false };
}

/**
 * Validates magic-byte signature & parses binary documents (PDF, DOCX, XLSX)
 * without persisting the raw binary file permanently.
 */
export async function ingestBinaryDocument(
  ownerId: string,
  payload: BinaryDocumentUploadPayload
): Promise<
  | {
      ok: true;
      document: MultimodalDocumentRow;
      reused: boolean;
      warnings: string[];
    }
  | { ok: false; error: string }
> {
  const cleanName = sanitizeDocumentFileName(payload.fileName);
  const kindCheck = detectDocumentKind(cleanName, payload.mimeType);
  if (
    !kindCheck.valid ||
    !kindCheck.kind ||
    (kindCheck.kind !== "pdf" &&
      kindCheck.kind !== "docx" &&
      kindCheck.kind !== "xlsx")
  ) {
    return {
      ok: false,
      error:
        kindCheck.reason ??
        "Dokumen biner harus berformat PDF, DOCX, atau XLSX.",
    };
  }

  const cleanBase64 = payload.base64Data.replace(/^data:[^;]+;base64,/, "");
  const buffer = Buffer.from(cleanBase64, "base64");
  const sigCheck = validateBinaryDocumentSignature(
    new Uint8Array(buffer),
    kindCheck.kind,
    buffer.byteLength
  );
  if (!sigCheck.valid) {
    return { ok: false, error: sigCheck.reason ?? "Signature dokumen tidak valid." };
  }

  const contentHash = crypto.createHash("sha256").update(buffer).digest("hex");
  const [existing] = await db
    .select()
    .from(multimodalDocuments)
    .where(
      and(
        eq(multimodalDocuments.ownerId, ownerId),
        eq(multimodalDocuments.contentHash, contentHash)
      )
    )
    .limit(1);

  if (existing && existing.status === "processed") {
    return { ok: true, document: existing, reused: true, warnings: [] };
  }

  const parsed =
    kindCheck.kind === "pdf"
      ? await parsePdfBuffer(buffer)
      : kindCheck.kind === "docx"
        ? await parseDocxBuffer(buffer)
        : await parseXlsxBuffer(buffer);

  const [doc] = await db
    .insert(multimodalDocuments)
    .values({
      ownerId,
      projectId: payload.projectId ?? null,
      fileName: cleanName,
      mimeType: payload.mimeType || "application/octet-stream",
      documentKind: kindCheck.kind,
      sizeBytes: buffer.byteLength,
      contentHash,
      chunkCount: parsed.chunks.length,
      spreadsheetSummary: parsed.spreadsheetSummary ?? null,
      status: "processed",
      aiProcessingAllowed: payload.aiProcessingAllowed !== false,
      retentionPolicy: "extracted_only",
    })
    .returning();

  if (parsed.chunks.length > 0) {
    await db.insert(documentChunks).values(
      parsed.chunks.map((c) => ({
        ownerId,
        documentId: doc.id,
        chunkIndex: c.chunkIndex,
        sectionLabel: c.sectionLabel,
        content: c.content,
        tokenEstimate: c.tokenEstimate,
      }))
    );
  }

  return {
    ok: true,
    document: doc,
    reused: false,
    warnings: parsed.warnings,
  };
}

export async function retrieveRelevantDocumentChunks(
  ownerId: string,
  query: string,
  options?: {
    documentIds?: string[];
    forExternalAi?: boolean;
    limit?: number;
  }
): Promise<{
  chunks: RankedDocumentChunk[];
  documentsUsed: MultimodalDocumentRow[];
  missingDocumentIds: string[];
}> {
  const forExternalAi = options?.forExternalAi ?? true;
  const docIds = options?.documentIds ?? [];

  const docs =
    docIds.length > 0
      ? await db
          .select()
          .from(multimodalDocuments)
          .where(
            and(
              eq(multimodalDocuments.ownerId, ownerId),
              inArray(multimodalDocuments.id, docIds)
            )
          )
      : await db
          .select()
          .from(multimodalDocuments)
          .where(eq(multimodalDocuments.ownerId, ownerId))
          .orderBy(desc(multimodalDocuments.updatedAt))
          .limit(10);

  const foundSet = new Set(docs.map((d) => d.id));
  const missingDocumentIds = docIds.filter((id) => !foundSet.has(id));

  const permittedDocs = docs.filter(
    (d) =>
      d.status === "processed" && (!forExternalAi || d.aiProcessingAllowed)
  );

  if (permittedDocs.length === 0) {
    return { chunks: [], documentsUsed: [], missingDocumentIds };
  }

  const docNameMap = new Map(permittedDocs.map((d) => [d.id, d.fileName]));
  const rawChunks = await db
    .select()
    .from(documentChunks)
    .where(
      and(
        eq(documentChunks.ownerId, ownerId),
        inArray(
          documentChunks.documentId,
          permittedDocs.map((d) => d.id)
        )
      )
    )
    .limit(120);

  const ranked = rankDocumentChunks(
    rawChunks.map((c) => ({
      documentId: c.documentId,
      fileName: docNameMap.get(c.documentId) ?? "Dokumen",
      chunkIndex: c.chunkIndex,
      sectionLabel: c.sectionLabel,
      content: c.content,
    })),
    query,
    options?.limit ?? 6
  );

  return {
    chunks: ranked,
    documentsUsed: permittedDocs,
    missingDocumentIds,
  };
}

export async function compareTwoDocumentsDeterministic(
  ownerId: string,
  docIdA: string,
  docIdB: string
) {
  const [docs, chunks] = await Promise.all([
    db
      .select()
      .from(multimodalDocuments)
      .where(
        and(
          eq(multimodalDocuments.ownerId, ownerId),
          inArray(multimodalDocuments.id, [docIdA, docIdB])
        )
      ),
    db
      .select()
      .from(documentChunks)
      .where(
        and(
          eq(documentChunks.ownerId, ownerId),
          inArray(documentChunks.documentId, [docIdA, docIdB])
        )
      ),
  ]);

  const docA = docs.find((d) => d.id === docIdA);
  const docB = docs.find((d) => d.id === docIdB);
  if (!docA || !docB) return null;

  const linesA = chunks
    .filter((c) => c.documentId === docIdA)
    .flatMap((c) => c.content.split(/\r?\n/));
  const linesB = chunks
    .filter((c) => c.documentId === docIdB)
    .flatMap((c) => c.content.split(/\r?\n/));

  return {
    docAName: docA.fileName,
    docBName: docB.fileName,
    diff: computeDeterministicDocumentDiff(
      { fileName: docA.fileName, lines: linesA },
      { fileName: docB.fileName, lines: linesB }
    ),
  };
}

export async function toggleDocumentAiPermission(
  ownerId: string,
  documentId: string,
  allowed: boolean
): Promise<{ ok: boolean }> {
  await db
    .update(multimodalDocuments)
    .set({ aiProcessingAllowed: allowed, updatedAt: new Date() })
    .where(
      and(
        eq(multimodalDocuments.id, documentId),
        eq(multimodalDocuments.ownerId, ownerId)
      )
    );
  return { ok: true };
}

export async function getRecentMultimodalDocuments(
  ownerId: string,
  limit = 16
): Promise<MultimodalDocumentRow[]> {
  return db
    .select()
    .from(multimodalDocuments)
    .where(eq(multimodalDocuments.ownerId, ownerId))
    .orderBy(desc(multimodalDocuments.createdAt))
    .limit(limit);
}

export async function deleteMultimodalDocument(
  ownerId: string,
  documentId: string
): Promise<{ ok: boolean }> {
  await db
    .delete(multimodalDocuments)
    .where(
      and(
        eq(multimodalDocuments.id, documentId),
        eq(multimodalDocuments.ownerId, ownerId)
      )
    );
  return { ok: true };
}

export async function cleanupExpiredDocuments(
  ownerId: string,
  now: Date = new Date()
): Promise<number> {
  const deleted = await db
    .delete(multimodalDocuments)
    .where(
      and(
        eq(multimodalDocuments.ownerId, ownerId),
        lt(multimodalDocuments.expiresAt, now)
      )
    )
    .returning({ id: multimodalDocuments.id });
  return deleted.length;
}
