import { and, desc, eq, gte, sql } from "drizzle-orm";
import { db } from "@/db";
import { aiUsage, type AiUsageRow, type ProfileRow } from "@/db/schema";
import { getAIConfig } from "@/core/ai/provider";
import {
  DEFAULT_AI_BUDGET_LIMITS,
  PROVIDER_QUOTA_ASSUMPTION,
  evaluateBudgetDecision,
  getGeminiProviderResetWindow,
  validateModelCapabilities,
  type BudgetEvaluationResult,
} from "@/core/ai/budget-pure";

// In-process semaphore queue for bounded concurrent requests within a serverless invocation
let activeInFlightRequests = 0;

export async function runWithAiConcurrencyQueue<T>(
  maxConcurrent: number,
  fn: () => Promise<T>
): Promise<T> {
  const cap = Math.max(1, maxConcurrent);
  let waitedMs = 0;
  while (activeInFlightRequests >= cap && waitedMs < 6000) {
    await new Promise((r) => setTimeout(r, 250));
    waitedMs += 250;
  }
  activeInFlightRequests++;
  try {
    return await fn();
  } finally {
    activeInFlightRequests = Math.max(0, activeInFlightRequests - 1);
  }
}

export async function checkAtomicAiBudget(input: {
  profile: ProfileRow;
  callerMode: "manual" | "scheduled" | "collaboration";
}): Promise<BudgetEvaluationResult> {
  const config = getAIConfig(input.profile.aiDailyLimit);
  const { windowStartUtc } = getGeminiProviderResetWindow(new Date());
  const oneMinuteAgo = new Date(Date.now() - 60_000);

  const [dailyRow, minuteRow] = await Promise.all([
    db
      .select({
        requests: sql<number>`coalesce(sum(${aiUsage.requestCount}), 0)::int`,
      })
      .from(aiUsage)
      .where(
        and(
          eq(aiUsage.ownerId, input.profile.id),
          gte(aiUsage.createdAt, windowStartUtc)
        )
      ),
    db
      .select({
        requests: sql<number>`coalesce(sum(${aiUsage.requestCount}), 0)::int`,
        tokens: sql<number>`coalesce(sum(${aiUsage.totalTokens}), 0)::int`,
      })
      .from(aiUsage)
      .where(
        and(
          eq(aiUsage.ownerId, input.profile.id),
          gte(aiUsage.createdAt, oneMinuteAgo)
        )
      ),
  ]);

  return evaluateBudgetDecision({
    usedToday: dailyRow[0]?.requests ?? 0,
    dailyLimit: config.dailyLimit,
    requestsLastMinute: minuteRow[0]?.requests ?? 0,
    requestsPerMinuteLimit:
      input.profile.aiRequestsPerMinute ?? config.requestsPerMinute,
    tokensLastMinute: minuteRow[0]?.tokens ?? 0,
    tokensPerMinuteLimit:
      input.profile.aiTokensPerMinute ?? config.tokensPerMinute,
    activeConcurrent: activeInFlightRequests,
    maxConcurrentRequests:
      input.profile.aiMaxConcurrentRequests ?? config.maxConcurrentRequests,
    callerMode: input.callerMode,
    manualChatReserve: DEFAULT_AI_BUDGET_LIMITS.manualChatReserve,
  });
}

export interface DetailedAiMonitoringData {
  model: string;
  modelCapabilityValid: boolean;
  modelCapabilityNote: string;
  maxSteps: number;
  usedToday: number;
  dailyLimit: number;
  remainingToday: number;
  requestsLastMinute: number;
  rpmLimit: number;
  tokensToday: number;
  tokensLastMinute: number;
  tpmLimit: number;
  maxConcurrent: number;
  manualChatReserve: number;
  rateLimitStatus: "normal" | "throttled" | "exhausted" | "paused";
  pacificResetDateKey: string;
  providerQuotaAssumption: typeof PROVIDER_QUOTA_ASSUMPTION;
  perAgentUsage: { agentId: string; requests: number; tokens: number }[];
  automationRequestsToday: number;
  recentHistory: {
    id: string;
    route: string;
    agentId: string | null;
    executionMode: string;
    model: string;
    totalTokens: number;
    status: string;
    createdAt: string;
  }[];
}

export async function getDetailedAiMonitoring(
  profile: ProfileRow,
  formatTimestamp: (d: Date) => string
): Promise<DetailedAiMonitoringData> {
  const config = getAIConfig(profile.aiDailyLimit);
  const capCheck = validateModelCapabilities(config.model);
  const { windowStartUtc, pacificDateKey } = getGeminiProviderResetWindow(
    new Date()
  );
  const oneMinuteAgo = new Date(Date.now() - 60_000);

  const [todayRows, recentRows] = await Promise.all([
    db
      .select()
      .from(aiUsage)
      .where(
        and(
          eq(aiUsage.ownerId, profile.id),
          gte(aiUsage.createdAt, windowStartUtc)
        )
      ),
    db
      .select()
      .from(aiUsage)
      .where(eq(aiUsage.ownerId, profile.id))
      .orderBy(desc(aiUsage.createdAt))
      .limit(12),
  ]);

  let usedToday = 0;
  let tokensToday = 0;
  let requestsLastMinute = 0;
  let tokensLastMinute = 0;
  let automationRequestsToday = 0;

  const agentMap = new Map<string, { requests: number; tokens: number }>();

  for (const row of todayRows) {
    usedToday += row.requestCount;
    tokensToday += row.totalTokens;
    if (row.createdAt >= oneMinuteAgo) {
      requestsLastMinute += row.requestCount;
      tokensLastMinute += row.totalTokens;
    }
    if (row.executionMode === "scheduled" || row.route === "daily_intelligence") {
      automationRequestsToday += row.requestCount;
    }
    if (row.agentId) {
      const prev = agentMap.get(row.agentId) ?? { requests: 0, tokens: 0 };
      prev.requests += row.requestCount;
      prev.tokens += row.totalTokens;
      agentMap.set(row.agentId, prev);
    }
  }

  const rpmLimit = profile.aiRequestsPerMinute ?? config.requestsPerMinute;
  const tpmLimit = profile.aiTokensPerMinute ?? config.tokensPerMinute;

  let rateLimitStatus: DetailedAiMonitoringData["rateLimitStatus"] = "normal";
  if (config.dailyLimit <= 0) {
    rateLimitStatus = "paused";
  } else if (usedToday >= config.dailyLimit) {
    rateLimitStatus = "exhausted";
  } else if (requestsLastMinute >= rpmLimit || tokensLastMinute >= tpmLimit) {
    rateLimitStatus = "throttled";
  }

  return {
    model: config.model,
    modelCapabilityValid: capCheck.valid,
    modelCapabilityNote: capCheck.reason,
    maxSteps: config.maxSteps,
    usedToday,
    dailyLimit: config.dailyLimit,
    remainingToday: Math.max(0, config.dailyLimit - usedToday),
    requestsLastMinute,
    rpmLimit,
    tokensToday,
    tokensLastMinute,
    tpmLimit,
    maxConcurrent:
      profile.aiMaxConcurrentRequests ?? config.maxConcurrentRequests,
    manualChatReserve: DEFAULT_AI_BUDGET_LIMITS.manualChatReserve,
    rateLimitStatus,
    pacificResetDateKey: pacificDateKey,
    providerQuotaAssumption: PROVIDER_QUOTA_ASSUMPTION,
    perAgentUsage: Array.from(agentMap.entries()).map(([agentId, stats]) => ({
      agentId,
      requests: stats.requests,
      tokens: stats.tokens,
    })),
    automationRequestsToday,
    recentHistory: recentRows.map((r: AiUsageRow) => ({
      id: r.id,
      route: r.route,
      agentId: r.agentId,
      executionMode: r.executionMode,
      model: r.model,
      totalTokens: r.totalTokens,
      status: r.status,
      createdAt: formatTimestamp(r.createdAt),
    })),
  };
}

export type SearchBudgetKind = "web_search" | "url_fetch" | "rss_fetch";

const DAILY_SEARCH_KIND_LIMITS: Record<SearchBudgetKind, number> = {
  web_search: 15,
  url_fetch: 20,
  rss_fetch: 20,
};

const MONTHLY_FREE_SEARCH_CAP = 200;

/**
 * Persistent Neon-backed atomic budget check & reservation for Web Search, URL Fetch, and RSS Fetch.
 * Uses pg_advisory_xact_lock inside a transaction so concurrent requests cannot race past limits,
 * and inserts a "reserved" aiUsage row BEFORE the external provider request is made.
 */
export async function checkAtomicSearchBudget(input: {
  ownerId: string;
  kind: SearchBudgetKind;
  allowPaid: boolean;
  globalDailyLimit?: number;
  provider?: string;
  model?: string;
}): Promise<{
  allowed: boolean;
  reservationId?: string;
  usedToday: number;
  dailyLimit: number;
  usedThisMonth: number;
  reason?: string;
}> {
  const { windowStartUtc } = getGeminiProviderResetWindow(new Date());
  const monthStartUtc = new Date(
    Date.UTC(new Date().getUTCFullYear(), new Date().getUTCMonth(), 1)
  );
  const dailyLimit = DAILY_SEARCH_KIND_LIMITS[input.kind];

  return db.transaction(async (tx) => {
    await tx.execute(
      sql`SELECT pg_advisory_xact_lock(hashtext(${`${input.ownerId}:search_budget`}))`
    );

    const [todayKindRow, monthSearchRow, globalTodayRow] = await Promise.all([
      tx
        .select({
          requests: sql<number>`coalesce(sum(${aiUsage.requestCount}), 0)::int`,
        })
        .from(aiUsage)
        .where(
          and(
            eq(aiUsage.ownerId, input.ownerId),
            eq(aiUsage.route, input.kind),
            gte(aiUsage.createdAt, windowStartUtc)
          )
        ),
      tx
        .select({
          requests: sql<number>`coalesce(sum(${aiUsage.requestCount}), 0)::int`,
        })
        .from(aiUsage)
        .where(
          and(
            eq(aiUsage.ownerId, input.ownerId),
            eq(aiUsage.route, "web_search"),
            gte(aiUsage.createdAt, monthStartUtc)
          )
        ),
      tx
        .select({
          requests: sql<number>`coalesce(sum(${aiUsage.requestCount}), 0)::int`,
        })
        .from(aiUsage)
        .where(
          and(
            eq(aiUsage.ownerId, input.ownerId),
            gte(aiUsage.createdAt, windowStartUtc)
          )
        ),
    ]);

    const usedToday = todayKindRow[0]?.requests ?? 0;
    const usedThisMonth = monthSearchRow[0]?.requests ?? 0;
    const globalUsedToday = globalTodayRow[0]?.requests ?? 0;

    if (usedToday >= dailyLimit) {
      return {
        allowed: false,
        usedToday,
        dailyLimit,
        usedThisMonth,
        reason: `Batas harian ${input.kind} tercapai (${usedToday}/${dailyLimit}).`,
      };
    }

    if (input.kind === "web_search") {
      if (!input.allowPaid && usedThisMonth >= MONTHLY_FREE_SEARCH_CAP) {
        return {
          allowed: false,
          usedToday,
          dailyLimit,
          usedThisMonth,
          reason: `Batas aman bulanan aplikasi Google Search Grounding tercapai (${usedThisMonth}/${MONTHLY_FREE_SEARCH_CAP}) dengan WEB_SEARCH_ALLOW_PAID=false.`,
        };
      }

      const globalCap =
        input.globalDailyLimit ?? DEFAULT_AI_BUDGET_LIMITS.dailyRequestLimit;
      if (globalUsedToday >= globalCap) {
        return {
          allowed: false,
          usedToday,
          dailyLimit,
          usedThisMonth,
          reason: `Batas kuota AI harian global tercapai (${globalUsedToday}/${globalCap}).`,
        };
      }
    }

    const defaultProvider =
      input.kind === "web_search"
        ? "gemini"
        : input.kind === "rss_fetch"
          ? "rss"
          : "public_web_reader";

    const [reserved] = await tx
      .insert(aiUsage)
      .values({
        ownerId: input.ownerId,
        provider: input.provider ?? defaultProvider,
        model: input.model ?? "deterministic",
        route: input.kind,
        executionMode: "manual",
        requestCount: 1,
        totalTokens: 0,
        status: "reserved",
      })
      .returning({ id: aiUsage.id });

    return {
      allowed: true,
      reservationId: reserved?.id,
      usedToday: usedToday + 1,
      dailyLimit,
      usedThisMonth:
        input.kind === "web_search" ? usedThisMonth + 1 : usedThisMonth,
    };
  });
}
