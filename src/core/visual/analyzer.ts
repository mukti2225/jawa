import { desc, eq } from "drizzle-orm";
import { z } from "zod";
import { db } from "@/db";
import {
  profiles,
  visualAnalyses,
  type VisualAttachmentMeta,
  type VisualStructuredResult,
} from "@/db/schema";
import { checkAtomicAiBudget, runWithAiConcurrencyQueue } from "@/core/ai/budget-manager";
import { GeminiProvider } from "@/core/ai/gemini-provider";
import { getAIConfig } from "@/core/ai/provider";
import { recordAiUsage } from "@/core/ai/usage";
import { retrieveAgentKnowledgeContext } from "@/core/ai/memory-engine";
import {
  buildVisualAnalysisSystemPrompt,
  detectSensitiveVisualHints,
  routeVisualIntent,
  sanitizeImageFileName,
  sanitizeVisualPromptInput,
  selectAgentForVisualMode,
  validateImageBatchCount,
  validateImageDimensionsAndSize,
  validateImageSignature,
} from "./pure.ts";
import {
  MAX_PROCESSED_IMAGE_BYTES,
  type ProcessedImageAttachmentInput,
  type VisualAnalysisMode,
} from "./types.ts";

const VisualStructuredSchema = z.object({
  summary: z.string().min(1),
  observations: z.array(z.string()).default([]),
  findings: z.array(z.string()).default([]),
  priorities: z.array(z.string()).default([]),
  recommendations: z.array(z.string()).default([]),
  limitations: z.array(z.string()).default([]),
  nextActions: z.array(z.string()).default([]),
});

function decodeDataUrlBytes(dataUrl: string): {
  mimeType: string;
  base64Payload: string;
  bytes: Uint8Array;
} | null {
  const match = dataUrl.match(/^data:(image\/(?:jpeg|png|webp));base64,([A-Za-z0-9+/=]+)$/);
  if (!match) return null;
  const buf = Buffer.from(match[2], "base64");
  return {
    mimeType: match[1],
    base64Payload: match[2],
    bytes: new Uint8Array(buf),
  };
}

export async function runVisualIntelligenceAnalysis(input: {
  ownerId: string;
  prompt: string;
  mode?: VisualAnalysisMode | "auto";
  attachments: ProcessedImageAttachmentInput[];
  allowSensitiveOverride?: boolean;
}): Promise<
  | {
      ok: true;
      analysisId: string;
      mode: VisualAnalysisMode;
      agentId: string;
      result: VisualStructuredResult;
      sourceReferences: Array<{ source: string; label: string }>;
      tokensUsed: number;
    }
  | { ok: false; error: string }
> {
  const batchCheck = validateImageBatchCount(input.attachments.length);
  if (!batchCheck.valid) {
    return { ok: false, error: batchCheck.reason ?? "Jumlah gambar tidak valid." };
  }

  const sanitizedPrompt = sanitizeVisualPromptInput(input.prompt || "Analisis gambar ini secara terstruktur.");
  const fileNames = input.attachments.map((a) => sanitizeImageFileName(a.fileName));
  const sensitiveCheck = detectSensitiveVisualHints(sanitizedPrompt, fileNames);
  if (sensitiveCheck.hasWarning && !input.allowSensitiveOverride) {
    return {
      ok: false,
      error:
        sensitiveCheck.warningMessage ??
        "Analisis dibatalkan karena indikasi data sensitif. Centang konfirmasi bila bagian rahasia sudah disensor.",
    };
  }

  const validatedParts: Array<{
    meta: VisualAttachmentMeta;
    base64Payload: string;
  }> = [];

  for (const item of input.attachments) {
    const decoded = decodeDataUrlBytes(item.dataUrl);
    if (!decoded) {
      return { ok: false, error: "Format data gambar tidak valid." };
    }
    const sig = validateImageSignature(decoded.bytes, item.mimeType);
    if (!sig.valid) {
      return { ok: false, error: sig.reason ?? "Signature gambar tidak valid." };
    }
    const dim = validateImageDimensionsAndSize({
      sizeBytes: decoded.bytes.byteLength,
      width: item.width,
      height: item.height,
      maxBytes: MAX_PROCESSED_IMAGE_BYTES,
    });
    if (!dim.valid) {
      return { ok: false, error: dim.reason ?? "Ukuran/dimensi gambar melebihi batas." };
    }
    validatedParts.push({
      meta: {
        fileName: sanitizeImageFileName(item.fileName),
        mimeType: item.mimeType,
        width: item.width,
        height: item.height,
        sizeBytes: decoded.bytes.byteLength,
        contentHash: item.contentHash,
        redacted: Boolean(item.redacted),
      },
      base64Payload: decoded.base64Payload,
    });
  }

  const [profile] = await db
    .select()
    .from(profiles)
    .where(eq(profiles.id, input.ownerId))
    .limit(1);

  if (!profile) {
    return { ok: false, error: "Profil pemilik tidak ditemukan." };
  }

  const mode = routeVisualIntent(
    sanitizedPrompt,
    input.mode ?? "auto",
    validatedParts.length
  );
  const agentId = selectAgentForVisualMode(mode);

  const config = getAIConfig(profile.aiDailyLimit);
  const provider = new GeminiProvider(config.model);
  if (!provider.isConfigured()) {
    return { ok: false, error: "GEMINI_API_KEY belum dikonfigurasi di server." };
  }

  const budget = await checkAtomicAiBudget({
    profile,
    callerMode: "manual",
  });
  if (!budget.allowed) {
    return { ok: false, error: budget.reason };
  }

  // Retrieve per-agent permitted Knowledge Graph context (Brand / Project / Tech)
  const kgContext = await retrieveAgentKnowledgeContext(
    input.ownerId,
    sanitizedPrompt,
    agentId,
    4
  );
  const contextText = kgContext.results
    .map((r) => `- ${r.candidate.title}: ${r.candidate.content.slice(0, 140)}`)
    .join("\n");

  const systemPrompt = buildVisualAnalysisSystemPrompt(mode, contextText);

  const response = await runWithAiConcurrencyQueue(
    config.maxConcurrentRequests,
    () =>
      provider.generate({
        system: systemPrompt,
        messages: [
          {
            role: "user",
            content: [
              {
                type: "text",
                text: `Mode: ${mode}\nInstruksi Pemilik: ${sanitizedPrompt}`,
              },
              ...validatedParts.map((p) => ({
                type: "file" as const,
                data: p.base64Payload,
                mediaType: p.meta.mimeType,
              })),
            ],
          },
        ],
        tools: {},
        maxSteps: 1,
        maxOutputTokens: 900,
      })
  );

  await recordAiUsage({
    ownerId: input.ownerId,
    provider: "gemini",
    model: config.model,
    route: "visual_intelligence",
    agentId,
    executionMode: "manual",
    inputTokens: response.inputTokens,
    outputTokens: response.outputTokens,
    totalTokens: response.totalTokens,
    requestCount: response.attempts,
    status: "ok",
  });

  let structured: VisualStructuredResult;
  const jsonMatch = response.text.match(/\{[\s\S]*\}/);
  if (jsonMatch) {
    try {
      const parsed = VisualStructuredSchema.safeParse(JSON.parse(jsonMatch[0]));
      structured = parsed.success
        ? parsed.data
        : {
            summary: response.text,
            observations: [],
            findings: [],
            priorities: [],
            recommendations: [],
            limitations: ["Respons AI tidak sepenuhnya mengikuti skema JSON terstruktur."],
            nextActions: [],
          };
    } catch {
      structured = {
        summary: response.text,
        observations: [],
        findings: [],
        priorities: [],
        recommendations: [],
        limitations: ["Respons AI disajikan dalam bentuk ringkasan teks."],
        nextActions: [],
      };
    }
  } else {
    structured = {
      summary: response.text,
      observations: [],
      findings: [],
      priorities: [],
      recommendations: [],
      limitations: [],
      nextActions: [],
    };
  }

  const sourceRefs = kgContext.sourcesUsed.map((s) => ({
    source: s.kind,
    label: s.label,
  }));

  // Store metadata & structured analysis ONLY — raw image Base64 is never persisted
  const [saved] = await db
    .insert(visualAnalyses)
    .values({
      ownerId: input.ownerId,
      analysisMode: mode,
      agentId,
      prompt: sanitizedPrompt,
      attachmentsMeta: validatedParts.map((p) => p.meta),
      resultStructured: structured,
      sourceReferences: sourceRefs,
      tokensUsed: response.totalTokens,
      retentionPolicy: "metadata_only",
    })
    .returning({ id: visualAnalyses.id });

  return {
    ok: true,
    analysisId: saved.id,
    mode,
    agentId,
    result: structured,
    sourceReferences: sourceRefs,
    tokensUsed: response.totalTokens,
  };
}

export async function getRecentVisualAnalyses(ownerId: string, limit = 8) {
  return db
    .select()
    .from(visualAnalyses)
    .where(eq(visualAnalyses.ownerId, ownerId))
    .orderBy(desc(visualAnalyses.createdAt))
    .limit(limit);
}
