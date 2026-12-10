import { and, desc, eq, gte, sql } from "drizzle-orm";
import { db } from "@/db";
import {
  activityLogs,
  briefingSchedules,
  briefings,
  profiles,
  type BriefingRow,
  type BriefingScheduleRow,
  type ProfileRow,
} from "@/db/schema";
import { getActiveAIProvider } from "@/core/ai/gemini-provider";
import { buildJawirPersonalityPrompt } from "@/core/ai/personality";
import { frameUntrustedData } from "@/core/ai/agent-safety";
import { getAIConfig } from "@/core/ai/provider";
import { getDailyAiUsage, recordAiUsage } from "@/core/ai/usage";
import { collectBriefingContext } from "@/core/intelligence/context-collector";
import { buildDeterministicBriefing } from "@/core/intelligence/templates";
import {
  BRIEFING_SPEC_MAP,
  BRIEFING_SPECS,
  getLocalTimeParts,
  getReportingPeriod,
  isBriefingScheduleDue,
  type BriefingType,
} from "@/core/intelligence/types";

export async function ensureDefaultBriefingSchedules(
  ownerId: string
): Promise<BriefingScheduleRow[]> {
  await db
    .insert(briefingSchedules)
    .values(
      BRIEFING_SPECS.map((spec) => ({
        ownerId,
        briefingType: spec.type,
        enabled: true,
        aiEnabled: spec.defaultAiEnabled,
        localTime: spec.defaultLocalTime,
        dayOfWeek: spec.defaultDayOfWeek,
        dailyAiBudget: 2,
      }))
    )
    .onConflictDoNothing({
      target: [briefingSchedules.ownerId, briefingSchedules.briefingType],
    });

  const rows = await db
    .select()
    .from(briefingSchedules)
    .where(eq(briefingSchedules.ownerId, ownerId));

  const order = new Map(BRIEFING_SPECS.map((s, idx) => [s.type, idx]));
  return rows.sort(
    (a, b) =>
      (order.get(a.briefingType as BriefingType) ?? 99) -
      (order.get(b.briefingType as BriefingType) ?? 99)
  );
}

async function getBriefingAiCallsToday(
  ownerId: string,
  timeZone: string
): Promise<number> {
  const localDate = getLocalTimeParts(new Date(), timeZone).dateKey;
  const startOfDay =
    timeZone === "Asia/Jakarta"
      ? new Date(`${localDate}T00:00:00+07:00`)
      : new Date(`${localDate}T00:00:00Z`);

  const [row] = await db
    .select({
      calls: sql<number>`coalesce(sum((${briefings.aiUsageMeta}->>'aiCallsUsed')::int), 0)::int`,
    })
    .from(briefings)
    .where(
      and(eq(briefings.ownerId, ownerId), gte(briefings.generatedAt, startOfDay))
    );

  return row?.calls ?? 0;
}

export interface GenerateBriefingResult {
  briefing: BriefingRow;
  reusedCache: boolean;
  aiCallsUsed: number;
}

export async function generateBriefing(input: {
  profile: ProfileRow;
  briefingType: BriefingType;
  trigger: "manual" | "scheduled";
  forceRegenerate?: boolean;
}): Promise<GenerateBriefingResult> {
  const now = new Date();
  const { profile, briefingType } = input;
  const schedules = await ensureDefaultBriefingSchedules(profile.id);
  const schedule = schedules.find((s) => s.briefingType === briefingType);

  const reportingPeriod = getReportingPeriod(
    briefingType,
    now,
    profile.timezone
  );
  const idempotencyKey = `${briefingType}:${reportingPeriod}`;

  const [existing] = await db
    .select()
    .from(briefings)
    .where(
      and(
        eq(briefings.ownerId, profile.id),
        eq(briefings.idempotencyKey, idempotencyKey)
      )
    )
    .limit(1);

  const ctx = await collectBriefingContext(profile, briefingType, now);

  // Reuse cached briefing if data has not changed
  if (
    existing &&
    !input.forceRegenerate &&
    existing.contextHash === ctx.contextHash
  ) {
    return {
      briefing: existing,
      reusedCache: true,
      aiCallsUsed: 0,
    };
  }

  const deterministic = buildDeterministicBriefing(briefingType, ctx);
  const config = getAIConfig(profile.aiDailyLimit);
  const provider = getActiveAIProvider(config.model);

  let aiSummary: string | null = null;
  let mode: "deterministic" | "ai_assisted" = "deterministic";
  let status: "completed" | "fallback" = "completed";
  let aiCallsUsed = 0;
  let tokens = 0;

  const shouldTryAi = Boolean(schedule?.aiEnabled);

  if (shouldTryAi) {
    const [briefingCallsToday, globalQuota] = await Promise.all([
      getBriefingAiCallsToday(profile.id, profile.timezone),
      getDailyAiUsage(profile.id, profile.timezone, config.dailyLimit),
    ]);

    const dedicatedBudget = schedule?.dailyAiBudget ?? 2;
    const withinDedicatedBudget = briefingCallsToday < dedicatedBudget;

    if (
      withinDedicatedBudget &&
      !globalQuota.exhausted &&
      provider.isConfigured()
    ) {
      try {
        const aiRes = await provider.generate({
          system: [
            buildJawirPersonalityPrompt("briefing"),
            `Susun narasi ringkas untuk ${BRIEFING_SPEC_MAP.get(briefingType)?.label ?? briefingType}.`,
            `Gunakan HANYA fakta terverifikasi yang tersedia. Jangan pernah mengarang tugas, jadwal, atau tenggat.`,
            `Jaga panjang ringkasan di bawah 110 kata dan pisahkan fakta dari saran dengan jelas.`,
          ].join(" "),
          messages: [
            {
              role: "user",
              content: frameUntrustedData(
                "workspace_briefing_context",
                ctx.aiSafePromptContext,
                2400
              ),
            },
          ],
          tools: {},
          maxSteps: 1,
          maxOutputTokens: 280,
        });

        aiCallsUsed = 1;
        tokens = aiRes.totalTokens;
        aiSummary = aiRes.text || null;
        if (aiSummary) {
          mode = "ai_assisted";
        } else {
          status = "fallback";
        }

        await recordAiUsage({
          ownerId: profile.id,
          provider: provider.id,
          model: provider.model,
          route: "daily_intelligence",
          inputTokens: aiRes.inputTokens,
          outputTokens: aiRes.outputTokens,
          totalTokens: aiRes.totalTokens,
          requestCount: 1,
          status: "ok",
        });
      } catch (error) {
        status = "fallback";
        await recordAiUsage({
          ownerId: profile.id,
          provider: provider.id,
          model: provider.model,
          route: "daily_intelligence",
          requestCount: 0,
          status: "error",
          errorMessage:
            error instanceof Error ? error.message.slice(0, 200) : "Briefing AI failed",
        });
      }
    } else {
      // Quota exhausted or provider unconfigured -> clean deterministic fallback
      status = "fallback";
    }
  }

  const aiUsageMeta = {
    provider: aiCallsUsed > 0 ? provider.id : null,
    model: aiCallsUsed > 0 ? provider.model : null,
    tokens,
    aiCallsUsed,
  };

  const sourceData = {
    stats: ctx.stats,
    agendaToday: ctx.agendaToday,
    upcomingDeadlines: ctx.upcomingDeadlines,
    priorityTasks: ctx.priorityTasks,
    githubHighlights: ctx.githubHighlights,
    insights: ctx.insights,
  };

  let saved: BriefingRow;
  if (!existing) {
    const [inserted] = await db
      .insert(briefings)
      .values({
        ownerId: profile.id,
        briefingType,
        reportingPeriod,
        scheduledFor: now,
        generatedAt: now,
        headline: deterministic.headline,
        deterministicSummary: deterministic.deterministicSummary,
        aiSummary,
        mode,
        sourceData,
        sourceReferences: ctx.sourceReferences,
        dataFreshness: ctx.dataFreshness,
        status,
        aiUsageMeta,
        contextHash: ctx.contextHash,
        idempotencyKey,
      })
      .returning();
    saved = inserted;
  } else {
    const [updated] = await db
      .update(briefings)
      .set({
        generatedAt: now,
        headline: deterministic.headline,
        deterministicSummary: deterministic.deterministicSummary,
        aiSummary,
        mode,
        sourceData,
        sourceReferences: ctx.sourceReferences,
        dataFreshness: ctx.dataFreshness,
        status,
        aiUsageMeta,
        contextHash: ctx.contextHash,
        updatedAt: now,
      })
      .where(eq(briefings.id, existing.id))
      .returning();
    saved = updated;
  }

  if (schedule) {
    await db
      .update(briefingSchedules)
      .set({ lastGeneratedAt: now, updatedAt: now })
      .where(eq(briefingSchedules.id, schedule.id));
  }

  await db.insert(activityLogs).values({
    ownerId: profile.id,
    title: `Generated ${BRIEFING_SPEC_MAP.get(briefingType)?.label ?? briefingType} (${input.trigger})`,
    detail: `Mode: ${mode} · Period: ${reportingPeriod}`,
    category: "automation",
    engine: "Daily Intelligence",
    status: "ok",
    aiCallsUsed,
  });

  return {
    briefing: saved,
    reusedCache: false,
    aiCallsUsed,
  };
}

export async function runScheduledBriefingIfDue(input: {
  ownerId: string;
  briefingType: BriefingType;
  now: Date;
}): Promise<{ status: "completed" | "skipped"; summary: string; aiCallsUsed: 0 }> {
  const [profile] = await db
    .select()
    .from(profiles)
    .where(eq(profiles.id, input.ownerId))
    .limit(1);

  if (!profile) {
    return { status: "skipped", summary: "Owner profile not found.", aiCallsUsed: 0 };
  }

  const schedules = await ensureDefaultBriefingSchedules(profile.id);
  const schedule = schedules.find((s) => s.briefingType === input.briefingType);
  if (!schedule || !schedule.enabled) {
    return { status: "skipped", summary: "Briefing schedule disabled.", aiCallsUsed: 0 };
  }

  const currentPeriod = getReportingPeriod(
    input.briefingType,
    input.now,
    profile.timezone
  );
  const [existing] = await db
    .select({ reportingPeriod: briefings.reportingPeriod })
    .from(briefings)
    .where(
      and(
        eq(briefings.ownerId, profile.id),
        eq(briefings.idempotencyKey, `${input.briefingType}:${currentPeriod}`)
      )
    )
    .limit(1);

  const due = isBriefingScheduleDue({
    localTime: schedule.localTime,
    dayOfWeek: schedule.dayOfWeek,
    lastGeneratedPeriod: existing?.reportingPeriod ?? null,
    type: input.briefingType,
    now: input.now,
    timeZone: profile.timezone,
  });

  if (!due) {
    return {
      status: "skipped",
      summary: `Not due yet (schedule ${schedule.localTime} ${profile.timezone}) or already generated for ${currentPeriod}.`,
      aiCallsUsed: 0,
    };
  }

  const res = await generateBriefing({
    profile,
    briefingType: input.briefingType,
    trigger: "scheduled",
  });

  return {
    status: "completed",
    summary: res.reusedCache
      ? `Reused cached ${input.briefingType} for ${currentPeriod}.`
      : `Generated ${input.briefingType} (${res.briefing.mode}, ${res.aiCallsUsed} AI calls).`,
    aiCallsUsed: 0,
  };
}

export async function getLatestBriefings(
  ownerId: string,
  limitCount = 15
): Promise<BriefingRow[]> {
  return db
    .select()
    .from(briefings)
    .where(eq(briefings.ownerId, ownerId))
    .orderBy(desc(briefings.generatedAt))
    .limit(limitCount);
}
