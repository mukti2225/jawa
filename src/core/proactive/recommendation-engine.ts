import { createHash } from "node:crypto";
import { and, desc, eq, lte, ne } from "drizzle-orm";
import { z } from "zod";
import { db } from "@/db";
import {
  activityLogs,
  aiUsage,
  externalEvents,
  integrations,
  memories,
  projects,
  recommendationFeedback,
  recommendationPreferences,
  recommendations,
  tasks,
  type ProfileRow,
  type RecommendationPreferenceRow,
  type RecommendationRow,
} from "@/db/schema";
import { getActiveAIProvider } from "@/core/ai/gemini-provider";
import { buildJawirPersonalityPrompt } from "@/core/ai/personality";
import { frameUntrustedData } from "@/core/ai/agent-safety";
import { getAIConfig } from "@/core/ai/provider";
import { getDailyAiUsage, recordAiUsage } from "@/core/ai/usage";
import { createActionProposal } from "./action-proposal-engine.ts";
import { discoverContextConnections } from "./context-connection-engine.ts";
import { evaluateAllGoals } from "./goal-engine.ts";
import { runPatternDetection } from "./pattern-engine.ts";
import type { GoalEvaluationResult } from "./pure.ts";
import {
  RECOMMENDATION_CATEGORY_META,
  computeRecommendationRankScore,
  isRecommendationCategory,
  type ContextConnection,
  type DetectedPatternCandidate,
  type RecommendationCandidate,
} from "./types.ts";

const AiSynthesisSchema = z.object({
  recommendations: z
    .array(
      z.object({
        category: z.enum([
          "task_prioritization",
          "deadline_risk",
          "focus_window",
          "project_continuation",
          "project_review",
          "goal_progress",
          "memory_organization",
          "schedule_preparation",
        ]),
        title: z.string().min(4).max(120),
        description: z.string().min(10).max(280),
        priority: z.enum(["high", "medium", "low"]),
        factBasis: z.string().min(4).max(180),
      })
    )
    .max(2),
});

export async function ensureRecommendationPreferences(
  ownerId: string
): Promise<RecommendationPreferenceRow> {
  const [existing] = await db
    .select()
    .from(recommendationPreferences)
    .where(eq(recommendationPreferences.ownerId, ownerId))
    .limit(1);
  if (existing) return existing;

  const [created] = await db
    .insert(recommendationPreferences)
    .values({ ownerId })
    .onConflictDoNothing()
    .returning();

  if (created) return created;

  const [refetched] = await db
    .select()
    .from(recommendationPreferences)
    .where(eq(recommendationPreferences.ownerId, ownerId))
    .limit(1);
  return refetched;
}

/**
 * Deterministic candidate builder covering all 10 recommendation categories
 * without calling any AI provider.
 */
export function buildDeterministicRecommendationsPure(input: {
  now: Date;
  patterns: DetectedPatternCandidate[];
  connections: ContextConnection[];
  goals: GoalEvaluationResult[];
  openTasks: {
    id: string;
    title: string;
    isPriority: boolean;
    dueAt: Date | null;
    projectId: string | null;
  }[];
  inactiveProjects: { id: string; name: string; daysInactive: number }[];
  untaggedMemories: { id: string; title: string }[];
  calendarEventsNext24h: { id: string; title: string; url: string | null }[];
  failingIntegrations: { provider: string; lastError: string | null }[];
  aiQuota: { used: number; limit: number };
  dataFreshness: {
    provider: string;
    status: string;
    lastSyncAt: string | null;
    stale: boolean;
  }[];
}): RecommendationCandidate[] {
  const candidates: RecommendationCandidate[] = [];
  const nowMs = input.now.getTime();
  const expiresTomorrow = new Date(nowMs + 24 * 3600_000);

  // 1. Integration maintenance (critical operational)
  for (const integ of input.failingIntegrations) {
    candidates.push({
      category: "integration_maintenance",
      title: `Reconnect or sync ${integ.provider}`,
      description: integ.lastError
        ? `${integ.provider} reported an error: ${integ.lastError}`
        : `${integ.provider} authorization or sync needs attention.`,
      supportingEvidence: {
        facts: [`Integration ${integ.provider} status requires maintenance.`],
        indicators: ["Critical operational warning"],
        connections: [],
      },
      sourceReferences: [
        { source: integ.provider, label: integ.provider, syncedAt: null },
      ],
      dataFreshness: input.dataFreshness,
      priority: "critical",
      suggestedAction: {
        actionType: "open_external_resource",
        label: "Open Settings",
        previewSummary: `Review ${integ.provider} connection in Settings.`,
        params: { route: "/settings", provider: integ.provider },
      },
      generationMethod: "deterministic",
      expiresAt: expiresTomorrow,
      resolutionCondition: "Integration status returns to connected without errors.",
      deduplicationKey: `rec:integ:${integ.provider}`,
    });
  }

  // 2. AI budget management (critical operational when near/at limit)
  if (input.aiQuota.limit > 0 && input.aiQuota.used >= input.aiQuota.limit) {
    candidates.push({
      category: "ai_budget_management",
      title: "Daily Gemini AI budget reached — deterministic mode active",
      description: `Used ${input.aiQuota.used}/${input.aiQuota.limit} AI requests today. Briefings and rules continue deterministically at Rp0.`,
      supportingEvidence: {
        facts: [
          `Daily AI requests: ${input.aiQuota.used}/${input.aiQuota.limit}.`,
        ],
        indicators: ["Free-first quota guardrail active"],
        connections: [],
      },
      sourceReferences: [{ source: "ai_usage", label: "AI Usage", syncedAt: null }],
      dataFreshness: input.dataFreshness,
      priority: "critical",
      suggestedAction: null,
      generationMethod: "deterministic",
      expiresAt: expiresTomorrow,
      resolutionCondition: "Daily UTC/WIB quota resets tomorrow.",
      deduplicationKey: "rec:ai_budget:exhausted",
    });
  }

  // 3. Deadline risk
  const overdueOrUrgent = input.openTasks.filter(
    (t) => t.dueAt && t.dueAt.getTime() - nowMs <= 24 * 3600_000
  );
  if (overdueOrUrgent.length > 0) {
    const top = overdueOrUrgent[0];
    const isOverdue = top.dueAt && top.dueAt.getTime() < nowMs;
    candidates.push({
      category: "deadline_risk",
      title: isOverdue
        ? `Overdue task: ${top.title}`
        : `Due within 24h: ${top.title}`,
      description: `${overdueOrUrgent.length} open task(s) are overdue or due within 24 hours.`,
      supportingEvidence: {
        facts: overdueOrUrgent
          .slice(0, 3)
          .map((t) => `Task "${t.title}" due ${t.dueAt?.toISOString().slice(0, 10)}`),
        indicators: ["Deadline proximity <= 24h"],
        connections: input.connections
          .filter((c) => c.sourceId === top.id || c.targetId === top.id)
          .slice(0, 2)
          .map((c) => c.reason),
      },
      sourceReferences: [
        { source: "tasks", label: `${overdueOrUrgent.length} urgent tasks`, syncedAt: input.now.toISOString() },
      ],
      dataFreshness: input.dataFreshness,
      priority: "high",
      suggestedAction: !top.isPriority
        ? {
            actionType: "update_task_priority",
            label: "Mark Priority",
            previewSummary: `Mark "${top.title}" as priority.`,
            params: { taskId: top.id, title: top.title },
          }
        : null,
      generationMethod: "deterministic",
      expiresAt: expiresTomorrow,
      resolutionCondition: "Task is completed or due date is updated.",
      deduplicationKey: `rec:deadline:${top.id}`,
    });
  }

  // 4. Task prioritization (non-priority open tasks when no urgent deadline)
  const nonPriorityOpen = input.openTasks.filter((t) => !t.isPriority);
  if (nonPriorityOpen.length >= 2) {
    const candidate = nonPriorityOpen[0];
    candidates.push({
      category: "task_prioritization",
      title: `Prioritize next task: ${candidate.title}`,
      description: `You have ${input.openTasks.length} open tasks. Promoting a clear next task reduces context switching.`,
      supportingEvidence: {
        facts: [`${nonPriorityOpen.length} open tasks are not marked priority.`],
        indicators: ["Backlog triage opportunity"],
        connections: [],
      },
      sourceReferences: [
        { source: "tasks", label: "Open tasks", syncedAt: input.now.toISOString() },
      ],
      dataFreshness: input.dataFreshness,
      priority: "medium",
      suggestedAction: {
        actionType: "update_task_priority",
        label: "Mark Priority",
        previewSummary: `Set "${candidate.title}" as priority.`,
        params: { taskId: candidate.id, title: candidate.title },
      },
      generationMethod: "deterministic",
      expiresAt: expiresTomorrow,
      resolutionCondition: "Task is prioritized or completed.",
      deduplicationKey: `rec:prioritize:${candidate.id}`,
    });
  }

  // 5. Project review (inactive projects)
  for (const proj of input.inactiveProjects.slice(0, 2)) {
    candidates.push({
      category: "project_review",
      title: `Review inactive project: ${proj.name}`,
      description: `No updates recorded for "${proj.name}" in ${proj.daysInactive} days.`,
      supportingEvidence: {
        facts: [`Project "${proj.name}" inactive for ${proj.daysInactive} days.`],
        indicators: ["Inactivity threshold exceeded"],
        connections: input.connections
          .filter((c) => c.sourceId === proj.id || c.targetId === proj.id)
          .slice(0, 2)
          .map((c) => c.reason),
      },
      sourceReferences: [
        { source: "projects", label: proj.name, syncedAt: input.now.toISOString() },
      ],
      dataFreshness: input.dataFreshness,
      priority: "medium",
      suggestedAction: {
        actionType: "review_project",
        label: "Mark Reviewed",
        previewSummary: `Review "${proj.name}" and refresh its status.`,
        params: { projectId: proj.id, projectName: proj.name },
      },
      generationMethod: "deterministic",
      expiresAt: new Date(nowMs + 3 * 86400_000),
      resolutionCondition: "Project is updated or archived.",
      deduplicationKey: `rec:proj_review:${proj.id}`,
    });
  }

  // 6. Project continuation (GitHub momentum connection)
  const ghConn = input.connections.find((c) => c.targetType === "github");
  if (ghConn) {
    candidates.push({
      category: "project_continuation",
      title: `Continue momentum on ${ghConn.sourceTitle}`,
      description: ghConn.reason,
      supportingEvidence: {
        facts: [ghConn.reason],
        indicators: ["Recent GitHub + Project correlation"],
        connections: [ghConn.reason],
      },
      sourceReferences: [
        { source: "github", label: ghConn.targetTitle, syncedAt: input.now.toISOString() },
      ],
      dataFreshness: input.dataFreshness,
      priority: "medium",
      suggestedAction: {
        actionType: "create_task",
        label: "Add Follow-up Task",
        previewSummary: `Create task: Follow up on ${ghConn.sourceTitle} GitHub activity`,
        params: {
          title: `Follow up on ${ghConn.sourceTitle} updates`,
          projectId: ghConn.sourceId,
          isPriority: false,
        },
      },
      generationMethod: "deterministic",
      expiresAt: expiresTomorrow,
      resolutionCondition: "Follow-up task created or dismissed.",
      deduplicationKey: `rec:proj_cont:${ghConn.sourceId}`,
    });
  }

  // 7. Goal progress
  for (const goal of input.goals.filter((g) => g.atRisk).slice(0, 2)) {
    candidates.push({
      category: "goal_progress",
      title: `Goal at risk: ${goal.title} (${goal.progressPercent}%)`,
      description: `${goal.completedTaskCount}/${goal.linkedTaskCount} linked tasks completed with ${goal.daysToTarget} day(s) remaining.`,
      supportingEvidence: {
        facts: [
          `Progress: ${goal.progressPercent}% (${goal.completedTaskCount}/${goal.linkedTaskCount} tasks).`,
          `Days to target: ${goal.daysToTarget}.`,
        ],
        indicators: ["Target date within 7 days and < 100% complete"],
        connections: [],
      },
      sourceReferences: [
        { source: "goals", label: goal.title, syncedAt: input.now.toISOString() },
      ],
      dataFreshness: input.dataFreshness,
      priority: "high",
      suggestedAction: null,
      generationMethod: "deterministic",
      expiresAt: expiresTomorrow,
      resolutionCondition: "Goal reaches 100% or target date changes.",
      deduplicationKey: `rec:goal:${goal.goalId}`,
    });
  }

  // 8. Focus window / Schedule preparation
  const calPattern = input.patterns.find(
    (p) => p.patternType === "calendar_workload" && !p.insufficientData
  );
  if (calPattern) {
    const isBusy = calPattern.category === "schedule_preparation";
    candidates.push({
      category: calPattern.category,
      title: calPattern.title,
      description: calPattern.description,
      supportingEvidence: {
        facts: calPattern.evidence.facts,
        indicators: calPattern.evidence.indicators,
        connections: [],
      },
      sourceReferences: [
        { source: "google_calendar", label: "Calendar", syncedAt: input.now.toISOString() },
      ],
      dataFreshness: input.dataFreshness,
      priority: isBusy ? "high" : "low",
      suggestedAction: {
        actionType: "review_calendar_window",
        label: "Review Window",
        previewSummary: isBusy
          ? "Review upcoming 24h calendar meetings."
          : "Reserve an open focus block in the next 24h.",
        params: {
          window: "next_24h",
          eventsCount: input.calendarEventsNext24h.length,
        },
      },
      generationMethod: "deterministic",
      expiresAt: expiresTomorrow,
      resolutionCondition: "24h schedule window passes.",
      deduplicationKey: `rec:cal:${calPattern.category}`,
    });
  }

  // 9. Memory organization
  if (input.untaggedMemories.length > 0) {
    const mem = input.untaggedMemories[0];
    candidates.push({
      category: "memory_organization",
      title: `Organize untagged memory: ${mem.title}`,
      description: `${input.untaggedMemories.length} memory note(s) have no tags yet. Tagging improves deterministic context matching.`,
      supportingEvidence: {
        facts: [`Memory "${mem.title}" has 0 tags.`],
        indicators: ["Context discoverability"],
        connections: [],
      },
      sourceReferences: [
        { source: "memories", label: mem.title, syncedAt: input.now.toISOString() },
      ],
      dataFreshness: input.dataFreshness,
      priority: "low",
      suggestedAction: {
        actionType: "organize_memory",
        label: "Tag as Note",
        previewSummary: `Add tag "note" to memory "${mem.title}".`,
        params: { memoryId: mem.id, tag: "note", title: mem.title },
      },
      generationMethod: "deterministic",
      expiresAt: new Date(nowMs + 7 * 86400_000),
      resolutionCondition: "Memory receives at least one tag.",
      deduplicationKey: `rec:mem:${mem.id}`,
    });
  }

  return candidates;
}

export async function resolveOutdatedRecommendations(
  ownerId: string
): Promise<{ resolved: number; wokenFromSnooze: number }> {
  const now = new Date();

  const expired = await db
    .update(recommendations)
    .set({ status: "expired", updatedAt: now })
    .where(
      and(
        eq(recommendations.ownerId, ownerId),
        eq(recommendations.status, "active"),
        lte(recommendations.expiresAt, now)
      )
    )
    .returning({ id: recommendations.id });

  const woken = await db
    .update(recommendations)
    .set({ status: "active", snoozedUntil: null, updatedAt: now })
    .where(
      and(
        eq(recommendations.ownerId, ownerId),
        eq(recommendations.status, "snoozed"),
        lte(recommendations.snoozedUntil, now)
      )
    )
    .returning({ id: recommendations.id });

  return { resolved: expired.length, wokenFromSnooze: woken.length };
}

export async function generateProactiveRecommendations(input: {
  profile: ProfileRow;
  trigger: "manual" | "scheduled";
  allowAi?: boolean;
}): Promise<{
  createdOrUpdated: number;
  aiCallsUsed: number;
  recommendations: RecommendationRow[];
}> {
  const now = new Date();
  const ownerId = input.profile.id;
  const prefs = await ensureRecommendationPreferences(ownerId);

  const [
    patternRes,
    connections,
    goalRes,
    projectRows,
    taskRows,
    memoryRows,
    calRows,
    integRows,
    feedbackRows,
  ] = await Promise.all([
    runPatternDetection(ownerId),
    discoverContextConnections(ownerId),
    evaluateAllGoals(ownerId),
    db.select().from(projects).where(eq(projects.ownerId, ownerId)),
    db.select().from(tasks).where(eq(tasks.ownerId, ownerId)),
    db.select().from(memories).where(eq(memories.ownerId, ownerId)),
    db
      .select()
      .from(externalEvents)
      .where(
        and(
          eq(externalEvents.ownerId, ownerId),
          eq(externalEvents.provider, "google_calendar")
        )
      )
      .orderBy(desc(externalEvents.occurredAt))
      .limit(15),
    db.select().from(integrations).where(eq(integrations.ownerId, ownerId)),
    db
      .select()
      .from(recommendationFeedback)
      .where(eq(recommendationFeedback.ownerId, ownerId))
      .limit(100),
  ]);

  const config = getAIConfig(input.profile.aiDailyLimit);
  const aiQuota = await getDailyAiUsage(
    ownerId,
    input.profile.timezone,
    config.dailyLimit
  );

  const staleMs = 48 * 3600_000;
  const dataFreshness = integRows.map((i) => ({
    provider: i.provider,
    status: i.status,
    lastSyncAt: i.lastSyncAt ? i.lastSyncAt.toISOString() : null,
    stale:
      i.status === "connected" &&
      (!i.lastSyncAt || now.getTime() - i.lastSyncAt.getTime() > staleMs),
  }));

  const inactivityMs = prefs.inactivityThresholdDays * 86400_000;
  const inactiveProjects = projectRows
    .filter(
      (p) =>
        p.status === "Active" && now.getTime() - p.updatedAt.getTime() >= inactivityMs
    )
    .map((p) => ({
      id: p.id,
      name: p.name,
      daysInactive: Math.floor((now.getTime() - p.updatedAt.getTime()) / 86400_000),
    }));

  const openTasks = taskRows.filter((t) => !t.completed);
  const untaggedMemories = memoryRows
    .filter((m) => m.tags.length === 0)
    .map((m) => ({ id: m.id, title: m.title }));

  const calNext24h = calRows.filter(
    (c) =>
      c.occurredAt.getTime() >= now.getTime() &&
      c.occurredAt.getTime() <= now.getTime() + 24 * 3600_000
  );

  const failingIntegrations = integRows.filter(
    (i) => i.status === "error" || i.status === "expired" || Boolean(i.lastError)
  );

  const candidates = buildDeterministicRecommendationsPure({
    now,
    patterns: patternRes.patterns,
    connections,
    goals: goalRes.results,
    openTasks,
    inactiveProjects,
    untaggedMemories,
    calendarEventsNext24h: calNext24h.map((c) => ({
      id: c.id,
      title: c.title,
      url: c.url,
    })),
    failingIntegrations: failingIntegrations.map((i) => ({
      provider: i.provider,
      lastError: i.lastError,
    })),
    aiQuota: { used: aiQuota.usedToday, limit: aiQuota.dailyLimit },
    dataFreshness,
  });

  // Optional Gemini synthesis (max 1 call/batch, strictly excluding sensitive memories, Gmail, Drive)
  let aiCallsUsed = 0;
  const contextDigest = createHash("sha256")
    .update(
      JSON.stringify({
        patterns: patternRes.patterns.map((p) => p.title),
        goals: goalRes.results.map((g) => `${g.title}:${g.progressPercent}`),
        openTasks: openTasks.slice(0, 5).map((t) => t.title),
      })
    )
    .digest("hex");

  const startOfDay = new Date(now.getTime() - 24 * 3600_000);
  const recentProactiveAiRows = await db
    .select({ id: aiUsage.id })
    .from(aiUsage)
    .where(
      and(
        eq(aiUsage.ownerId, ownerId),
        eq(aiUsage.status, "ok"),
        ne(aiUsage.model, "deterministic")
      )
    )
    .orderBy(desc(aiUsage.createdAt))
    .limit(20);

  const canUseAi =
    (input.allowAi ?? true) &&
    prefs.proactiveAiEnabled &&
    prefs.proactiveAiDailyBudget > 0 &&
    aiQuota.remaining > 0 &&
    Boolean(process.env.GEMINI_API_KEY?.trim()) &&
    recentProactiveAiRows.length < aiQuota.dailyLimit;

  if (canUseAi && candidates.length > 0 && startOfDay) {
    try {
      const safeContext = {
        patterns: patternRes.patterns
          .filter((p) => !p.insufficientData)
          .slice(0, 4)
          .map((p) => p.title),
        goals: goalRes.results.slice(0, 3).map((g) => ({
          title: g.title,
          progressPercent: g.progressPercent,
          atRisk: g.atRisk,
        })),
        openTasksCount: openTasks.length,
        topTasks: openTasks.slice(0, 4).map((t) => t.title),
      };

      const provider = getActiveAIProvider(config.model);
      const res = await provider.generate({
        system: [
          buildJawirPersonalityPrompt("recommendation"),
          "Berdasarkan HANYA fakta terverifikasi berikut, kembalikan JSON valid berbahasa Indonesia yang sesuai dengan skema:",
          '{"recommendations":[{"category":"task_prioritization|deadline_risk|focus_window|project_continuation|project_review|goal_progress|memory_organization|schedule_preparation","title":"...","description":"...","priority":"high|medium|low","factBasis":"..."}]}',
          "Usulkan maksimal 1 rekomendasi yang ringkas dan tidak berulang. Jangan mengarang tugas, tanggal, atau data eksternal.",
        ].join(" "),
        messages: [
          {
            role: "user",
            content: frameUntrustedData(
              "proactive_context",
              JSON.stringify(safeContext),
              1600
            ),
          },
        ],
        tools: {},
        maxSteps: 1,
        maxOutputTokens: 280,
      });

      aiCallsUsed = 1;
      await recordAiUsage({
        ownerId,
        provider: provider.id,
        model: provider.model,
        route: "proactive",
        inputTokens: res.inputTokens,
        outputTokens: res.outputTokens,
        totalTokens: res.totalTokens,
        requestCount: 1,
        status: "ok",
      });

      const jsonMatch = res.text.match(/\{[\s\S]*\}/);
      const parsedAi = jsonMatch
        ? AiSynthesisSchema.safeParse(JSON.parse(jsonMatch[0]))
        : null;

      for (const item of parsedAi?.success ? parsedAi.data.recommendations : []) {
        if (!isRecommendationCategory(item.category)) continue;
        candidates.push({
          category: item.category,
          title: item.title,
          description: item.description,
          supportingEvidence: {
            facts: [item.factBasis],
            indicators: ["AI-assisted synthesis (Gemini)"],
            connections: [],
          },
          sourceReferences: [
            { source: "gemini", label: `AI (${config.model})`, syncedAt: now.toISOString() },
          ],
          dataFreshness,
          priority: item.priority,
          suggestedAction: null,
          generationMethod: "ai_assisted",
          expiresAt: new Date(now.getTime() + 24 * 3600_000),
          resolutionCondition: "Reviewed by owner or expires after 24h.",
          deduplicationKey: `rec:ai:${item.category}:${contextDigest.slice(0, 12)}`,
        });
      }
    } catch {
      // Graceful deterministic fallback — never fail batch if Gemini errors
    }
  }

  const disabledSet = new Set(prefs.disabledCategories);
  const stored: RecommendationRow[] = [];

  for (const cand of candidates) {
    const meta = RECOMMENDATION_CATEGORY_META[cand.category];
    const isCriticalOp =
      Boolean(meta?.isCriticalOperational) && cand.priority === "critical";
    if (disabledSet.has(cand.category) && !isCriticalOp) {
      continue;
    }

    const catFeedback = feedbackRows.filter((f) => f.category === cand.category);
    const usefulCount = catFeedback.filter(
      (f) => f.feedbackType === "useful" || f.feedbackType === "accepted"
    ).length;
    const notUsefulCount = catFeedback.filter(
      (f) => f.feedbackType === "not_useful" || f.feedbackType === "dismissed"
    ).length;

    const rankScore = computeRecommendationRankScore({
      priority: cand.priority,
      factsCount: cand.supportingEvidence.facts.length,
      connectionsCount: cand.supportingEvidence.connections.length,
      hasStaleData: cand.dataFreshness.some((d) => d.stale),
      hasAction: cand.suggestedAction !== null,
      usefulCount,
      notUsefulOrDismissedCount: notUsefulCount,
    });

    const [row] = await db
      .insert(recommendations)
      .values({
        ownerId,
        category: cand.category,
        title: cand.title,
        description: cand.description,
        supportingEvidence: cand.supportingEvidence,
        sourceReferences: cand.sourceReferences,
        dataFreshness: cand.dataFreshness,
        priority: cand.priority,
        rankScore,
        suggestedAction: cand.suggestedAction,
        generationMethod: cand.generationMethod,
        status: "active",
        expiresAt: cand.expiresAt,
        resolutionCondition: cand.resolutionCondition,
        deduplicationKey: cand.deduplicationKey,
        contextHash: contextDigest,
        createdAt: now,
        updatedAt: now,
      })
      .onConflictDoUpdate({
        target: [recommendations.ownerId, recommendations.deduplicationKey],
        set: {
          title: cand.title,
          description: cand.description,
          supportingEvidence: cand.supportingEvidence,
          sourceReferences: cand.sourceReferences,
          dataFreshness: cand.dataFreshness,
          priority: cand.priority,
          rankScore,
          suggestedAction: cand.suggestedAction,
          generationMethod: cand.generationMethod,
          expiresAt: cand.expiresAt,
          contextHash: contextDigest,
          updatedAt: now,
        },
      })
      .returning();

    stored.push(row);

    if (cand.suggestedAction && row.status === "active") {
      await createActionProposal({
        ownerId,
        recommendationId: row.id,
        actionType: cand.suggestedAction.actionType,
        title: cand.suggestedAction.label,
        previewSummary: cand.suggestedAction.previewSummary,
        params: cand.suggestedAction.params,
        idempotencyKey: `proposal:${row.deduplicationKey}`,
      });
    }
  }

  await db.insert(activityLogs).values({
    ownerId,
    title: `Proactive engine evaluated ${stored.length} recommendation(s)`,
    detail: `Trigger: ${input.trigger} · Patterns: ${patternRes.patternsDetected} · AI calls: ${aiCallsUsed}`,
    category: "sync",
    engine: "Proactive Engine",
    status: "ok",
    aiCallsUsed,
  });

  return {
    createdOrUpdated: stored.length,
    aiCallsUsed,
    recommendations: stored,
  };
}
