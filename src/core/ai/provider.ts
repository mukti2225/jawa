import type { ToolSet } from "ai";

export type AIProviderId = "gemini";

export interface AIConfig {
  provider: AIProviderId;
  model: string;
  dailyLimit: number;
  maxSteps: number;
  maxOutputTokens: number;
}

export interface AIMessageInput {
  role: "user" | "assistant";
  content: string;
}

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
    20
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
      "gemini-2.5-flash",
    dailyLimit,
    maxSteps: Math.min(parsePositiveInt(process.env.AI_MAX_TOOL_STEPS, 3), 5),
    maxOutputTokens: Math.min(
      parsePositiveInt(process.env.AI_MAX_OUTPUT_TOKENS, 512),
      1024
    ),
  };
}
