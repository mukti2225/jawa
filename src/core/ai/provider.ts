import type { ToolSet } from "ai";
import {
  DEFAULT_AI_BUDGET_LIMITS,
  DEFAULT_GEMINI_MODEL,
} from "@/core/ai/budget-pure";

export type AIProviderId = "gemini";

export interface AIConfig {
  provider: AIProviderId;
  model: string;
  dailyLimit: number;
  requestsPerMinute: number;
  tokensPerMinute: number;
  maxConcurrentRequests: number;
  maxSteps: number;
  maxOutputTokens: number;
}

export type AIMessageContentPart =
  | { type: "text"; text: string }
  | { type: "file"; data: string; mediaType: string };

export type AIMessageInput =
  | { role: "user"; content: string | AIMessageContentPart[] }
  | { role: "assistant"; content: string };

export interface AIGenerateRequest {
  system: string;
  messages: AIMessageInput[];
  tools: ToolSet;
  maxSteps: number;
  maxOutputTokens: number;
}

export interface AIGenerateResponse {
  text: string;
  toolCalls: string[];
  inputTokens: number;
  outputTokens: number;
  totalTokens: number;
  attempts: number;
}

export interface AIProvider {
  readonly id: AIProviderId;
  readonly model: string;
  isConfigured(): boolean;
  generate(request: AIGenerateRequest): Promise<AIGenerateResponse>;
}

function parsePositiveInt(raw: string | undefined, fallback: number): number {
  if (!raw) return fallback;
  const parsed = Number.parseInt(raw, 10);
  return Number.isFinite(parsed) && parsed > 0 ? parsed : fallback;
}

export function getAIConfig(profileDailyLimit?: number): AIConfig {
  const envDailyLimit = parsePositiveInt(
    process.env.AI_DAILY_REQUEST_LIMIT,
    DEFAULT_AI_BUDGET_LIMITS.dailyRequestLimit
  );
  const dailyLimit =
    profileDailyLimit !== undefined && profileDailyLimit >= 0
      ? profileDailyLimit
      : envDailyLimit;

  return {
    provider: "gemini",
    model:
      process.env.AI_MODEL?.trim() ||
      process.env.GEMINI_MODEL?.trim() ||
      DEFAULT_GEMINI_MODEL,
    dailyLimit,
    requestsPerMinute: parsePositiveInt(
      process.env.AI_REQUESTS_PER_MINUTE,
      DEFAULT_AI_BUDGET_LIMITS.requestsPerMinute
    ),
    tokensPerMinute: parsePositiveInt(
      process.env.AI_TOKENS_PER_MINUTE,
      DEFAULT_AI_BUDGET_LIMITS.tokensPerMinute
    ),
    maxConcurrentRequests: Math.min(
      parsePositiveInt(
        process.env.AI_MAX_CONCURRENT_REQUESTS,
        DEFAULT_AI_BUDGET_LIMITS.maxConcurrentRequests
      ),
      4
    ),
    maxSteps: Math.min(
      parsePositiveInt(
        process.env.AI_MAX_TOOL_STEPS,
        DEFAULT_AI_BUDGET_LIMITS.maxToolSteps
      ),
      5
    ),
    maxOutputTokens: Math.min(
      parsePositiveInt(process.env.AI_MAX_OUTPUT_TOKENS, 512),
      1024
    ),
  };
}

export interface SearchModelConfig {
  searchModel: string;
  groundingEnabled: boolean;
  allowPaid: boolean;
}

export function getSearchModelConfig(): SearchModelConfig {
  return {
    searchModel:
      process.env.AI_SEARCH_MODEL?.trim() || "gemini-2.5-flash-lite",
    groundingEnabled:
      process.env.GEMINI_SEARCH_GROUNDING_ENABLED?.trim().toLowerCase() ===
      "true",
    allowPaid:
      process.env.WEB_SEARCH_ALLOW_PAID?.trim().toLowerCase() === "true",
  };
}
