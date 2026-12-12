import { and, desc, eq, inArray } from "drizzle-orm";
import { db } from "@/db";
import {
  activityLogs,
  intelligenceInsights,
  intelligenceRules,
  ruleExecutionLogs,
  type IntelligenceInsightRow,
  type IntelligenceRuleRow,
  type RuleExecutionLogRow,
} from "@/db/schema";
import { runObserver } from "@/core/observer";
import type { ObservedSnapshot } from "@/core/observer/types";
import {
  evaluateTaskReminderCandidates,
  RULE_REGISTRY,
  type EvaluatedInsightCandidate,
  type RuleConfig,
} from "@/core/rules/registry";

export async function ensureDefaultRules(
  ownerId: string
): Promise<IntelligenceRuleRow[]> {
  await db
    .insert(intelligenceRules)
    .values(
      RULE_REGISTRY.map((rule) => ({
        ownerId,
        ruleId: rule.ruleId,
        name: rule.name,
        description: rule.description,
        source: rule.source,
        priority: rule.priority,
        outputType: rule.outputType,
        enabled: rule.defaultEnabled,
        config: rule.defaultConfig,
      }))
    )
    .onConflictDoNothing({
      target: [intelligenceRules.ownerId, intelligenceRules.ruleId],
    });

  return db
    .select()
    .from(intelligenceRules)
    .where(eq(intelligenceRules.ownerId, ownerId));
}

export function evaluateRulesPure(
  snapshot: ObservedSnapshot,
  ruleConfigs: Map<string, { enabled: boolean; config: RuleConfig }>
): {
  evaluatedRuleIds: string[];
  candidates: EvaluatedInsightCandidate[];
} {
  const evaluatedRuleIds: string[] = [];
  const candidates: EvaluatedInsightCandidate[] = [];

  for (const def of RULE_REGISTRY) {
    const entry = ruleConfigs.get(def.ruleId);
    const enabled = entry ? entry.enabled : def.defaultEnabled;
    if (!enabled) continue;

    evaluatedRuleIds.push(def.ruleId);
    const config = entry ? { ...def.defaultConfig, ...entry.config } : def.defaultConfig;
    const produced = def.evaluate(snapshot, config);
    candidates.push(...produced);
  }

  return { evaluatedRuleIds, candidates };
}

export interface IntelligenceCycleSummary {
  trigger: "manual" | "scheduled" | "webhook";
  rulesEvaluated: number;
  eventsDetected: number;
  eventsRecorded: number;
  insightsCreated: number;
  insightsUpdated: number;
  insightsResolved: number;
  aiCallsUsed: 0;
  durationMs: number;
}

/**
 * Reusable execution interface for running the Observer + Deterministic Rule Engine,
 * persisting/updating deduplicated insights, resolving outdated insights, and recording logs.
 * Always uses 0 Gemini AI calls.
 */
export async function runIntelligenceCycle(input: {
  ownerId: string;
  timezone: string;
  aiDailyLimit: number;
  trigger?: "manual" | "scheduled" | "webhook";
}): Promise<IntelligenceCycleSummary> {
  const startedAt = Date.now();
  const trigger = input.trigger ?? "manual";
  const now = new Date();

  try {
    const [ruleRows, observerResult] = await Promise.all([
      ensureDefaultRules(input.ownerId),
      runObserver(input.ownerId, input.timezone, input.aiDailyLimit, now),
    ]);

    const configMap = new Map<string, { enabled: boolean; config: RuleConfig }>();
    for (const row of ruleRows) {
      configMap.set(row.ruleId, {
        enabled: row.enabled,
        config: row.config ?? {},
      });
    }

    const { evaluatedRuleIds, candidates: ruleCandidates } = evaluateRulesPure(
      observerResult.snapshot,
      configMap
    );
    const reminderCandidates = evaluateTaskReminderCandidates(
      observerResult.snapshot
    );
    const candidates = [...ruleCandidates, ...reminderCandidates];

    const existingInsights = await db
      .select()
      .from(intelligenceInsights)
      .where(eq(intelligenceInsights.ownerId, input.ownerId));

    const existingByDedup = new Map(
      existingInsights.map((item) => [item.dedupKey, item])
    );
    const activeDedupKeys = new Set<string>();

    let insightsCreated = 0;
    let insightsUpdated = 0;
    let insightsResolved = 0;

    for (const candidate of candidates) {
      activeDedupKeys.add(candidate.dedupKey);
      const existing = existingByDedup.get(candidate.dedupKey);

      if (!existing) {
        await db
          .insert(intelligenceInsights)
          .values({
            ownerId: input.ownerId,
            source: candidate.source,
            ruleId: candidate.ruleId,
            title: candidate.title.slice(0, 200),
            description: candidate.description.slice(0, 500),
            priority: candidate.priority,
            status: "new",
            relatedResourceType: candidate.relatedResourceType,
            relatedResourceId: candidate.relatedResourceId,
            relatedUrl: candidate.relatedUrl,
            dedupKey: candidate.dedupKey,
            expiresAt: candidate.expiresAt ?? null,
          })
          .onConflictDoNothing({
            target: [
              intelligenceInsights.ownerId,
              intelligenceInsights.dedupKey,
            ],
          });
        insightsCreated += 1;
        continue;
      }

      if (existing.status === "dismissed") {
        // Respect owner dismissal while condition persists
        continue;
      }

      if (
        existing.status === "snoozed" &&
        existing.snoozedUntil &&
        existing.snoozedUntil.getTime() > now.getTime()
      ) {
        // Respect active snooze window
        continue;
      }

      const nextStatus =
        existing.status === "resolved" || existing.status === "snoozed"
          ? "new"
          : existing.status;

      const changed =
        existing.title !== candidate.title ||
        existing.description !== candidate.description ||
        existing.priority !== candidate.priority ||
        existing.status !== nextStatus;

      if (changed) {
        await db
          .update(intelligenceInsights)
          .set({
            title: candidate.title.slice(0, 200),
            description: candidate.description.slice(0, 500),
            priority: candidate.priority,
            status: nextStatus,
            snoozedUntil: null,
            resolvedAt: null,
            expiresAt: candidate.expiresAt ?? null,
            updatedAt: now,
          })
          .where(eq(intelligenceInsights.id, existing.id));
        insightsUpdated += 1;
      }
    }

    // Resolve insights whose evaluated rule no longer triggers them
    const evaluatedSet = new Set(evaluatedRuleIds);
    const toResolveIds = existingInsights
      .filter(
        (item) =>
          (item.status === "new" ||
            item.status === "read" ||
            item.status === "snoozed") &&
          evaluatedSet.has(item.ruleId) &&
          !activeDedupKeys.has(item.dedupKey)
      )
      .map((item) => item.id);

    if (toResolveIds.length > 0) {
      await db
        .update(intelligenceInsights)
        .set({
          status: "resolved",
          resolvedAt: now,
          updatedAt: now,
        })
        .where(
          and(
            eq(intelligenceInsights.ownerId, input.ownerId),
            inArray(intelligenceInsights.id, toResolveIds)
          )
        );
      insightsResolved = toResolveIds.length;
    }

    if (evaluatedRuleIds.length > 0) {
      await db
        .update(intelligenceRules)
        .set({ lastExecutedAt: now, updatedAt: now })
        .where(
          and(
            eq(intelligenceRules.ownerId, input.ownerId),
            inArray(intelligenceRules.ruleId, evaluatedRuleIds)
          )
        );
    }

    const durationMs = Date.now() - startedAt;

    await db.insert(ruleExecutionLogs).values({
      ownerId: input.ownerId,
      trigger,
      rulesEvaluated: evaluatedRuleIds.length,
      eventsObserved: observerResult.eventsRecorded,
      insightsCreated,
      insightsUpdated,
      insightsResolved,
      aiCallsUsed: 0,
      status: "ok",
      durationMs,
      executedAt: now,
    });

    await db.insert(activityLogs).values({
      ownerId: input.ownerId,
      title: `Rule Engine evaluated ${evaluatedRuleIds.length} rules`,
      detail: `${insightsCreated} new, ${insightsUpdated} updated, ${insightsResolved} resolved · ${observerResult.eventsRecorded} observer events.`,
      category: "automation",
      engine: "Rule Engine",
      status: "ok",
      aiCallsUsed: 0,
    });

    return {
      trigger,
      rulesEvaluated: evaluatedRuleIds.length,
      eventsDetected: observerResult.eventsDetected,
      eventsRecorded: observerResult.eventsRecorded,
      insightsCreated,
      insightsUpdated,
      insightsResolved,
      aiCallsUsed: 0,
      durationMs,
    };
  } catch (error) {
    const durationMs = Date.now() - startedAt;
    const message =
      error instanceof Error ? error.message : "Intelligence cycle failed.";

    await db.insert(ruleExecutionLogs).values({
      ownerId: input.ownerId,
      trigger,
      rulesEvaluated: 0,
      eventsObserved: 0,
      insightsCreated: 0,
      insightsUpdated: 0,
      insightsResolved: 0,
      aiCallsUsed: 0,
      status: "error",
      errorMessage: message.slice(0, 240),
      durationMs,
      executedAt: now,
    });

    throw error;
  }
}

export async function getActiveInsights(
  ownerId: string,
  limitCount = 12
): Promise<IntelligenceInsightRow[]> {
  const rows = await db
    .select()
    .from(intelligenceInsights)
    .where(
      and(
        eq(intelligenceInsights.ownerId, ownerId),
        inArray(intelligenceInsights.status, ["new", "read", "snoozed"])
      )
    )
    .orderBy(desc(intelligenceInsights.updatedAt))
    .limit(40);

  const nowMs = Date.now();
  const priorityOrder: Record<string, number> = {
    critical: 0,
    high: 1,
    medium: 2,
    low: 3,
  };

  return rows
    .filter((item) => {
      if (
        item.status === "snoozed" &&
        item.snoozedUntil &&
        item.snoozedUntil.getTime() > nowMs
      ) {
        return false;
      }
      if (item.expiresAt && item.expiresAt.getTime() < nowMs) {
        return false;
      }
      return true;
    })
    .sort(
      (a, b) =>
        (priorityOrder[a.priority] ?? 9) - (priorityOrder[b.priority] ?? 9)
    )
    .slice(0, limitCount);
}

export async function getLastRuleExecution(
  ownerId: string
): Promise<RuleExecutionLogRow | null> {
  const [row] = await db
    .select()
    .from(ruleExecutionLogs)
    .where(eq(ruleExecutionLogs.ownerId, ownerId))
    .orderBy(desc(ruleExecutionLogs.executedAt))
    .limit(1);
  return row ?? null;
}
