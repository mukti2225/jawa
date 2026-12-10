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
import { createJarvisTools, type ToolContextCollector } from "@/core/ai/tools";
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
      content: `Ready, ${input.profile.displayName}. Ask about your projects, tasks, or non-sensitive memories, or tell me what you'd like to capture. (Quota: ${quota.usedToday}/${quota.dailyLimit} today)`,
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
      content: `Daily AI usage: ${quota.usedToday} / ${quota.dailyLimit} requests (${quota.tokensToday} tokens today). Provider: Gemini (${config.model}), max ${config.maxSteps} tool steps.`,
      provenance: "deterministic",
    });

    return {
      conversationId: conversation.id,
      ownerMessage,
      jarvisMessage,
      usedAi: false,
    };
  }

  // 2. Enforce daily quota limit
  if (quota.exhausted) {
    await recordAiUsage({
      ownerId,
      provider: config.provider,
      model: config.model,
      requestCount: 0,
      status: "quota_exhausted",
      errorMessage: "Daily request limit reached.",
    });

    const jarvisMessage = await appendMessage({
      ownerId,
      conversationId: conversation.id,
      role: "jarvis",
      content: `Daily AI limit reached (${quota.usedToday}/${quota.dailyLimit}). New Gemini requests are paused to preserve free-first limits. Projects, Tasks, Memory, and Quick Capture continue working normally.`,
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
        "Gemini API key is not configured on the server yet. Add GEMINI_API_KEY in .env.local to enable AI responses. All non-AI workspace features remain active.",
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
  const tools = createJarvisTools(ownerId, collector);

  const systemPrompt = [
    `You are JARVIS, a concise single-user personal intelligence assistant for ${input.profile.displayName}.`,
    `Be brief, calm, and actionable. Distinguish facts from suggestions.`,
    `Never invent tasks, projects, or memories. Sensitive memories are excluded from your context.`,
    `For creating/completing tasks or saving memories, use the propose* tool so the owner can confirm explicitly.`,
    `Workspace context:\n${context.promptBlock}`,
  ].join("\n\n");

  try {
    const response = await provider.generate({
      system: systemPrompt,
      messages: recentMessages,
      tools,
      maxSteps: config.maxSteps,
      maxOutputTokens: config.maxOutputTokens,
    });

    await recordAiUsage({
      ownerId,
      provider: provider.id,
      model: provider.model,
      inputTokens: response.inputTokens,
      outputTokens: response.outputTokens,
      totalTokens: response.totalTokens,
      requestCount: 1,
      status: "ok",
    });

    await db.insert(activityLogs).values({
      ownerId,
      title: "Jarvis processed command",
      detail:
        response.toolCalls.length > 0
          ? `Model: ${provider.model} · Tools: ${response.toolCalls.join(", ")}`
          : `Model: ${provider.model} · ${response.totalTokens} tokens`,
      category: "automation",
      engine: "Gemini",
      status: "ok",
      aiCallsUsed: 1,
    });

    const replyText =
      response.text ||
      (collector.pendingAction
        ? `I prepared "${collector.pendingAction.actionLabel}" for your confirmation.`
        : "Done.");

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
        ? "Gemini rate limit reached"
        : "Gemini request unavailable",
      detail: "Workspace CRUD remains active; no paid fallback triggered.",
      category: "error",
      engine: "Gemini",
      status: "warning",
      aiCallsUsed: 0,
    });

    const fallbackText = rateLimited
      ? "Gemini free-tier rate limit reached right now. Please wait a moment and retry, or continue using Projects, Tasks, and Memory directly."
      : "Gemini is temporarily unavailable. Your workspace data is safe and all non-AI features continue working normally.";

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
