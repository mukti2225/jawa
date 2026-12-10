import { createGoogleGenerativeAI } from "@ai-sdk/google";
import { generateText, stepCountIs } from "ai";
import type {
  AIGenerateRequest,
  AIGenerateResponse,
  AIProvider,
} from "@/core/ai/provider";

export class GeminiProvider implements AIProvider {
  readonly id = "gemini" as const;
  readonly model: string;
  private readonly apiKey: string | undefined;

  constructor(model: string) {
    this.model = model;
    this.apiKey =
      process.env.GEMINI_API_KEY?.trim() ||
      process.env.GOOGLE_GENERATIVE_AI_API_KEY?.trim() ||
      undefined;
  }

  isConfigured(): boolean {
    return Boolean(this.apiKey);
  }

  async generate(request: AIGenerateRequest): Promise<AIGenerateResponse> {
    if (!this.apiKey) {
      throw new Error(
        "GEMINI_API_KEY is not configured on the server."
      );
    }

    const google = createGoogleGenerativeAI({ apiKey: this.apiKey });

    const result = await generateText({
      model: google(this.model),
      system: request.system,
      messages: request.messages,
      tools: request.tools,
      stopWhen: stepCountIs(request.maxSteps),
      maxOutputTokens: request.maxOutputTokens,
      maxRetries: 1,
      abortSignal: AbortSignal.timeout(20000),
    });

    const toolCalls = Array.from(
      new Set(
        result.steps.flatMap((step) =>
          step.toolCalls.map((call) => call.toolName)
        )
      )
    );

    const inputTokens = result.totalUsage?.inputTokens ?? 0;
    const outputTokens = result.totalUsage?.outputTokens ?? 0;
    const totalTokens =
      result.totalUsage?.totalTokens ?? inputTokens + outputTokens;

    return {
      text: result.text.trim(),
      toolCalls,
      inputTokens,
      outputTokens,
      totalTokens,
    };
  }
}

export function getActiveAIProvider(model: string): AIProvider {
  return new GeminiProvider(model);
}
