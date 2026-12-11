import { and, desc, eq, gte, sql } from "drizzle-orm";
import { db } from "@/db";
import { aiUsage, type AiUsageRow } from "@/db/schema";
import { getGeminiProviderResetWindow } from "@/core/ai/budget-pure";

export interface DailyQuotaStatus {
  usedToday: number;
  dailyLimit: number;
  remaining: number;
  exhausted: boolean;
  tokensToday: number;
  pacificResetDateKey: string;
}

export async function getDailyAiUsage(
  ownerId: string,
  _timezone: string,
  dailyLimit: number
): Promise<DailyQuotaStatus> {
  // Align daily reset with Gemini API's Pacific Time (America/Los_Angeles) reset window
  const { windowStartUtc, pacificDateKey } = getGeminiProviderResetWindow(
    new Date()
  );

  const [row] = await db
    .select({
      requests: sql<number>`coalesce(sum(${aiUsage.requestCount}), 0)::int`,
      tokens: sql<number>`coalesce(sum(${aiUsage.totalTokens}), 0)::int`,
    })
    .from(aiUsage)
    .where(
      and(
        eq(aiUsage.ownerId, ownerId),
        eq(aiUsage.status, "ok"),
        gte(aiUsage.createdAt, windowStartUtc)
      )
    );

  const usedToday = row?.requests ?? 0;
  const tokensToday = row?.tokens ?? 0;
  const remaining = Math.max(dailyLimit - usedToday, 0);

  return {
    usedToday,
    dailyLimit,
    remaining,
    exhausted: usedToday >= dailyLimit,
    tokensToday,
    pacificResetDateKey: pacificDateKey,
  };
}

export async function recordAiUsage(input: {
  ownerId: string;
  provider: string;
  model: string;
  route?: string;
  agentId?: string | null;
  executionMode?: "manual" | "scheduled" | "collaboration";
  inputTokens?: number;
  outputTokens?: number;
  totalTokens?: number;
  requestCount?: number;
  status: "ok" | "rate_limited" | "quota_exhausted" | "error" | "reserved";
  errorMessage?: string | null;
}) {
  const [inserted] = await db
    .insert(aiUsage)
    .values({
      ownerId: input.ownerId,
      provider: input.provider,
      model: input.model,
      route: input.route ?? "assistant",
      agentId: input.agentId ?? null,
      executionMode: input.executionMode ?? "manual",
      inputTokens: input.inputTokens ?? 0,
      outputTokens: input.outputTokens ?? 0,
      totalTokens: input.totalTokens ?? 0,
      requestCount: input.requestCount ?? 1,
      status: input.status,
      errorMessage: input.errorMessage ?? null,
    })
    .returning({ id: aiUsage.id });
  return inserted?.id;
}

export async function finalizeAiUsageReservation(input: {
  reservationId?: string;
  status: "ok" | "rate_limited" | "quota_exhausted" | "error";
  requestCount?: number;
  totalTokens?: number;
  errorMessage?: string | null;
}) {
  if (!input.reservationId) return;
  await db
    .update(aiUsage)
    .set({
      status: input.status,
      ...(input.requestCount !== undefined
        ? { requestCount: Math.max(1, input.requestCount) }
        : {}),
      ...(input.totalTokens !== undefined
        ? { totalTokens: Math.max(0, input.totalTokens) }
        : {}),
      errorMessage: input.errorMessage ?? null,
    })
    .where(eq(aiUsage.id, input.reservationId));
}

export async function getRecentAiUsage(
  ownerId: string,
  limitCount = 20
): Promise<AiUsageRow[]> {
  return db
    .select()
    .from(aiUsage)
    .where(eq(aiUsage.ownerId, ownerId))
    .orderBy(desc(aiUsage.createdAt))
    .limit(limitCount);
}
