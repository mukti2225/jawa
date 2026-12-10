import { and, desc, eq, gte, sql } from "drizzle-orm";
import { db } from "@/db";
import { aiUsage, type AiUsageRow } from "@/db/schema";

export interface DailyQuotaStatus {
  usedToday: number;
  dailyLimit: number;
  remaining: number;
  exhausted: boolean;
  tokensToday: number;
}

function getStartOfDayUtc(timeZone = "Asia/Jakarta"): Date {
  // Compute current local date in target timezone, then map 00:00:00 back to UTC
  const now = new Date();
  const parts = new Intl.DateTimeFormat("en-CA", {
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    timeZone,
  }).formatToParts(now);

  const year = parts.find((p) => p.type === "year")?.value ?? "2026";
  const month = parts.find((p) => p.type === "month")?.value ?? "01";
  const day = parts.find((p) => p.type === "day")?.value ?? "01";

  // Asia/Jakarta is UTC+7; use timezone offset check when possible
  if (timeZone === "Asia/Jakarta") {
    return new Date(`${year}-${month}-${day}T00:00:00+07:00`);
  }
  return new Date(`${year}-${month}-${day}T00:00:00Z`);
}

export async function getDailyAiUsage(
  ownerId: string,
  timezone: string,
  dailyLimit: number
): Promise<DailyQuotaStatus> {
  const startOfDay = getStartOfDayUtc(timezone);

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
        gte(aiUsage.createdAt, startOfDay)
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
  };
}

export async function recordAiUsage(input: {
  ownerId: string;
  provider: string;
  model: string;
  route?: string;
  inputTokens?: number;
  outputTokens?: number;
  totalTokens?: number;
  requestCount?: number;
  status: "ok" | "rate_limited" | "quota_exhausted" | "error";
  errorMessage?: string | null;
}) {
  await db.insert(aiUsage).values({
    ownerId: input.ownerId,
    provider: input.provider,
    model: input.model,
    route: input.route ?? "assistant",
    inputTokens: input.inputTokens ?? 0,
    outputTokens: input.outputTokens ?? 0,
    totalTokens: input.totalTokens ?? 0,
    requestCount: input.requestCount ?? 1,
    status: input.status,
    errorMessage: input.errorMessage ?? null,
  });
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
