import { db } from "@/db";
import { activityLogs, type MessageRow, type ProfileRow } from "@/db/schema";
import { buildRelevantContext } from "@/core/ai/context-engine";
import {
  appendMessage,
  getConversationMessages,
  getOrCreateActiveConversation,
} from "@/core/ai/conversation-engine";
import { getActiveAIProvider } from "@/core/ai/gemini-provider";
import { getAIConfig, type AIMessageInput } from "@/core/ai/provider";
import {
  checkAtomicAiBudget,
  runWithAiConcurrencyQueue,
} from "@/core/ai/budget-manager";
import { buildJawirPersonalityPrompt } from "@/core/ai/personality";
import { createJarvisTools, type ToolContextCollector } from "@/core/ai/tools";
import { selectToolsForPrompt } from "@/core/tools/selector";
import { getDailyAiUsage, recordAiUsage } from "@/core/ai/usage";

export interface RouteCommandResult {
  conversationId: string;
  ownerMessage: MessageRow;
  jarvisMessage: MessageRow;
  usedAi: boolean;
}

const SIMPLE_GREETING_PATTERN = /^(hi|hello|hey|halo|pagi|siang|malam|ping)\b[!?.]*$/i;
const QUOTA_QUERY_PATTERN = /^(quota|ai quota|limit|status)$/i;

function isRateLimitError(error: unknown): boolean {
  if (!(error instanceof Error)) return false;
  const msg = error.message.toLowerCase();
  return (
    msg.includes("429") ||
    msg.includes("quota") ||
    msg.includes("rate limit") ||
    msg.includes("resource_exhausted")
  );
}

/**
 * AI Router: deterministic-first routing, daily quota enforcement,
 * minimal personal context, Gemini execution, and graceful fallback.
 */
export async function routeAssistantCommand(input: {
  profile: ProfileRow;
  prompt: string;
}): Promise<RouteCommandResult> {
  const ownerId = input.profile.id;
  const trimmed = input.prompt.trim();
  const config = getAIConfig(input.profile.aiDailyLimit);
  const conversation = await getOrCreateActiveConversation(ownerId);

  const ownerMessage = await appendMessage({
    ownerId,
    conversationId: conversation.id,
    role: "owner",
    content: trimmed,
    provenance: "fact",
  });

  const quota = await getDailyAiUsage(
    ownerId,
    input.profile.timezone,
    config.dailyLimit
  );

  // 1. Deterministic fast-path (0 AI calls)
  if (SIMPLE_GREETING_PATTERN.test(trimmed)) {
    const jarvisMessage = await appendMessage({
      ownerId,
      conversationId: conversation.id,
      role: "jarvis",
      content: `Siap, ${input.profile.displayName}. Tanyakan soal proyek, tugas, atau ingatan non-sensitifmu, atau beri tahu apa yang ingin dicatat. (Kuota AI: ${quota.usedToday}/${quota.dailyLimit} hari ini)`,
      provenance: "deterministic",
    });

    return {
      conversationId: conversation.id,
      ownerMessage,
      jarvisMessage,
      usedAi: false,
    };
  }

  if (QUOTA_QUERY_PATTERN.test(trimmed)) {
    const jarvisMessage = await appendMessage({
      ownerId,
      conversationId: conversation.id,
      role: "jarvis",
      content: `Penggunaan AI harian: ${quota.usedToday} / ${quota.dailyLimit} permintaan (${quota.tokensToday} token hari ini). Penyedia: Gemini (${config.model}), maks ${config.maxSteps} langkah alat.`,
      provenance: "deterministic",
    });

    return {
      conversationId: conversation.id,
      ownerMessage,
      jarvisMessage,
      usedAi: false,
    };
  }

  // 2. Enforce centralized AI Budget Manager (daily, RPM, TPM, concurrency)
  const budgetDecision = await checkAtomicAiBudget({
    profile: input.profile,
    callerMode: "manual",
  });
  if (!budgetDecision.allowed) {
    await recordAiUsage({
      ownerId,
      provider: config.provider,
      model: config.model,
      route: "assistant",
      executionMode: "manual",
      requestCount: 0,
      status:
        budgetDecision.code === "rpm_exceeded" ||
        budgetDecision.code === "tpm_exceeded"
          ? "rate_limited"
          : "quota_exhausted",
      errorMessage: budgetDecision.reason,
    });

    const jarvisMessage = await appendMessage({
      ownerId,
      conversationId: conversation.id,
      role: "jarvis",
      content: `${budgetDecision.reason} Proyek, Tugas, Ingatan, dan Catat Cepat tetap berjalan normal.`,
      provenance: "deterministic",
    });

    return {
      conversationId: conversation.id,
      ownerMessage,
      jarvisMessage,
      usedAi: false,
    };
  }

  // 3. Check provider configuration
  const provider = getActiveAIProvider(config.model);
  if (!provider.isConfigured()) {
    const jarvisMessage = await appendMessage({
      ownerId,
      conversationId: conversation.id,
      role: "jarvis",
      content:
        "Kunci API Gemini belum dikonfigurasi di server. Tambahkan GEMINI_API_KEY di .env.local untuk mengaktifkan respons AI. Semua fitur ruang kerja non-AI tetap aktif.",
      provenance: "deterministic",
    });

    return {
      conversationId: conversation.id,
      ownerMessage,
      jarvisMessage,
      usedAi: false,
    };
  }

  // 4. Build concise context (excluding sensitive memories) & recent history
  const [context, historyRows] = await Promise.all([
    buildRelevantContext(ownerId, trimmed, input.profile.timezone),
    getConversationMessages(ownerId, conversation.id, 10),
  ]);

  const recentMessages: AIMessageInput[] = historyRows
    .slice(-8)
    .map((m) => ({
      role: m.role === "owner" ? "user" : "assistant",
      content: m.content.slice(0, 600),
    }));

  const collector: ToolContextCollector = { pendingAction: null };
  const toolSelection = selectToolsForPrompt({ prompt: trimmed });
  const tools = toolSelection.needsTools
    ? createJarvisTools(ownerId, collector, toolSelection.selectedChatTools)
    : {};

  const systemPrompt = [
    buildJawirPersonalityPrompt("chat"),
    `Nama pemilik: ${input.profile.displayName}.`,
    `Bedakan fakta dari saran. Jangan pernah mengarang tugas, proyek, atau ingatan. Ingatan sensitif dan data Gmail/Drive dikecualikan dari konteks ini.`,
    `Untuk membuat/menyelesaikan tugas atau menyimpan ingatan, gunakan alat propose* agar pemilik dapat menyetujuinya secara eksplisit.`,
    `Konteks ruang kerja:\n${context.promptBlock}`,
  ].join("\n\n");

  try {
    const response = await runWithAiConcurrencyQueue(
      config.maxConcurrentRequests,
      () =>
        provider.generate({
          system: systemPrompt,
          messages: recentMessages,
          tools,
          maxSteps: config.maxSteps,
          maxOutputTokens: config.maxOutputTokens,
        })
    );

    await recordAiUsage({
      ownerId,
      provider: provider.id,
      model: provider.model,
      route: "assistant",
      executionMode: "manual",
      inputTokens: response.inputTokens,
      outputTokens: response.outputTokens,
      totalTokens: response.totalTokens,
      requestCount: response.attempts,
      status: "ok",
    });

    await db.insert(activityLogs).values({
      ownerId,
      title: "JAWIR memproses perintah",
      detail:
        response.toolCalls.length > 0
          ? `Model: ${provider.model} · Alat: ${response.toolCalls.join(", ")}`
          : `Model: ${provider.model} · ${response.totalTokens} token`,
      category: "automation",
      engine: "Gemini",
      status: "ok",
      aiCallsUsed: 1,
    });

    const replyText =
      response.text ||
      (collector.pendingAction
        ? `Aku sudah menyiapkan "${collector.pendingAction.actionLabel}" untuk persetujuanmu.`
        : "Selesai.");

    const jarvisMessage = await appendMessage({
      ownerId,
      conversationId: conversation.id,
      role: "jarvis",
      content: replyText,
      provenance: collector.pendingAction ? "suggestion" : "inference",
      toolCalls: response.toolCalls.length > 0 ? response.toolCalls : null,
      pendingAction: collector.pendingAction,
    });

    return {
      conversationId: conversation.id,
      ownerMessage,
      jarvisMessage,
      usedAi: true,
    };
  } catch (error) {
    const rateLimited = isRateLimitError(error);
    const errorMessage =
      error instanceof Error ? error.message : "Gemini request failed.";

    await recordAiUsage({
      ownerId,
      provider: provider.id,
      model: provider.model,
      requestCount: 0,
      status: rateLimited ? "rate_limited" : "error",
      errorMessage: errorMessage.slice(0, 240),
    });

    await db.insert(activityLogs).values({
      ownerId,
      title: rateLimited
        ? "Batas laju Gemini tercapai"
        : "Permintaan Gemini tidak tersedia",
      detail: "CRUD ruang kerja tetap aktif; tidak ada fallback berbayar.",
      category: "error",
      engine: "Gemini",
      status: "warning",
      aiCallsUsed: 0,
    });

    const fallbackText = rateLimited
      ? "Batas laju paket gratis Gemini sedang tercapai. Tunggu sebentar lalu coba lagi, atau lanjutkan mengelola Proyek, Tugas, dan Ingatan secara langsung."
      : "Gemini sedang tidak tersedia sementara. Data ruang kerjamu aman dan semua fitur non-AI tetap berjalan normal.";

    const jarvisMessage = await appendMessage({
      ownerId,
      conversationId: conversation.id,
      role: "jarvis",
      content: fallbackText,
      provenance: "deterministic",
    });

    return {
      conversationId: conversation.id,
      ownerMessage,
      jarvisMessage,
      usedAi: false,
    };
  }
}
