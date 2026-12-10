import { and, desc, eq } from "drizzle-orm";
import { db } from "@/db";
import {
  detectedPatterns,
  externalEvents,
  integrations,
  intelligenceInsights,
  jobExecutions,
  projects,
  recommendationPreferences,
  tasks,
} from "@/db/schema";
import type { DetectedPatternCandidate } from "./types.ts";

export interface PatternInputSnapshot {
  now: Date;
  minSampleSize: number;
  inactivityThresholdDays: number;
  projects: {
    id: string;
    name: string;
    status: string;
    updatedAt: Date;
    targetDate: Date | null;
  }[];
  tasks: {
    id: string;
    title: string;
    completed: boolean;
    isPriority: boolean;
    dueAt: Date | null;
    projectId: string | null;
    updatedAt: Date;
  }[];
  calendarEvents: {
    id: string;
    title: string;
    occurredAt: Date;
  }[];
  githubEvents: {
    id: string;
    repoFullName: string | null;
    eventType: string;
    occurredAt: Date;
  }[];
  activeInsights: {
    id: string;
    priority: string;
    source: string;
  }[];
  integrations: {
    provider: string;
    status: string;
    lastSyncAt: Date | null;
    lastError: string | null;
  }[];
  recentJobFailures: number;
}

/**
 * Pure deterministic pattern analyzer.
 * Requires sufficient supporting data (minSampleSize) before claiming behavioral patterns,
 * and separates observed facts from calculated indicators.
 */
export function detectActivityPatternsPure(
  input: PatternInputSnapshot
): DetectedPatternCandidate[] {
  const patterns: DetectedPatternCandidate[] = [];
  const nowMs = input.now.getTime();
  const minReq = Math.max(2, input.minSampleSize);

  // 1. Task completion & overdue frequency
  const totalTasks = input.tasks.length;
  const completedTasks = input.tasks.filter((t) => t.completed);
  const openTasks = input.tasks.filter((t) => !t.completed);
  const overdueTasks = openTasks.filter(
    (t) => t.dueAt && t.dueAt.getTime() < nowMs
  );
  const dueSoonTasks = openTasks.filter(
    (t) =>
      t.dueAt &&
      t.dueAt.getTime() >= nowMs &&
      t.dueAt.getTime() - nowMs <= 48 * 3600_000
  );

  if (totalTasks < minReq) {
    patterns.push({
      patternType: "task_completion_pattern",
      category: "task_prioritization",
      title: "Insufficient task history for completion pattern",
      description: `Only ${totalTasks} tasks recorded (minimum ${minReq} required before inferring completion trends).`,
      evidence: {
        facts: [`${totalTasks} total tasks in workspace.`],
        indicators: [`Minimum sample threshold: ${minReq}.`],
        sampleSize: totalTasks,
        minRequired: minReq,
      },
      confidence: "low",
      sampleSize: totalTasks,
      insufficientData: true,
      deduplicationKey: "pattern:task_completion",
    });
  } else {
    const completionRate = Math.round((completedTasks.length / totalTasks) * 100);
    patterns.push({
      patternType: "task_completion_pattern",
      category: overdueTasks.length > 0 ? "deadline_risk" : "task_prioritization",
      title:
        overdueTasks.length >= 2
          ? `Repeated overdue tasks (${overdueTasks.length} open past due)`
          : `Task completion rate at ${completionRate}% (${completedTasks.length}/${totalTasks})`,
      description:
        overdueTasks.length > 0
          ? `${overdueTasks.length} open task(s) are overdue and ${dueSoonTasks.length} are due within 48h.`
          : `${openTasks.length} open task(s) remaining across your workspace.`,
      evidence: {
        facts: [
          `${completedTasks.length} completed, ${openTasks.length} open out of ${totalTasks} tasks.`,
          `${overdueTasks.length} overdue, ${dueSoonTasks.length} due within 48h.`,
        ],
        indicators: [`Completion rate: ${completionRate}%`],
        sampleSize: totalTasks,
        minRequired: minReq,
      },
      confidence: totalTasks >= 6 ? "high" : "medium",
      sampleSize: totalTasks,
      insufficientData: false,
      deduplicationKey: "pattern:task_completion",
    });
  }

  // 2. Project inactivity & progress
  const activeProjects = input.projects.filter((p) => p.status === "Active");
  const inactiveThresholdMs = input.inactivityThresholdDays * 86400_000;
  const staleProjects = activeProjects.filter(
    (p) => nowMs - p.updatedAt.getTime() >= inactiveThresholdMs
  );
  if (activeProjects.length > 0) {
    patterns.push({
      patternType: "project_momentum",
      category: staleProjects.length > 0 ? "project_review" : "project_continuation",
      title:
        staleProjects.length > 0
          ? `${staleProjects.length} active project(s) inactive for ${input.inactivityThresholdDays}+ days`
          : `${activeProjects.length} active project(s) recently updated`,
      description:
        staleProjects.length > 0
          ? `Projects needing review: ${staleProjects.map((p) => p.name).join(", ")}.`
          : `Active projects show recent updates within the last ${input.inactivityThresholdDays} days.`,
      evidence: {
        facts: [
          `${activeProjects.length} active projects, ${staleProjects.length} inactive >= ${input.inactivityThresholdDays}d.`,
        ],
        indicators: staleProjects.map(
          (p) =>
            `${p.name}: ${Math.floor((nowMs - p.updatedAt.getTime()) / 86400_000)}d since last update`
        ),
        sampleSize: activeProjects.length,
        minRequired: 1,
      },
      confidence: activeProjects.length >= 2 ? "high" : "medium",
      sampleSize: activeProjects.length,
      insufficientData: false,
      deduplicationKey: "pattern:project_momentum",
    });
  }

  // 3. Calendar workload & focus window detection (next 24h)
  const next24hEvents = input.calendarEvents.filter(
    (e) =>
      e.occurredAt.getTime() >= nowMs &&
      e.occurredAt.getTime() <= nowMs + 24 * 3600_000
  );
  const calInteg = input.integrations.find(
    (i) => i.provider === "google_calendar"
  );
  if (calInteg?.status === "connected") {
    patterns.push({
      patternType: "calendar_workload",
      category: next24hEvents.length >= 4 ? "schedule_preparation" : "focus_window",
      title:
        next24hEvents.length >= 4
          ? `High calendar load (${next24hEvents.length} events in next 24h)`
          : `Open focus window available (${next24hEvents.length} events in next 24h)`,
      description:
        next24hEvents.length >= 4
          ? "Dense upcoming schedule; prepare key notes ahead of meetings."
          : "Light calendar load in the next 24 hours creates room for deep work.",
      evidence: {
        facts: [`${next24hEvents.length} calendar events in the next 24 hours.`],
        indicators: [
          next24hEvents.length >= 4
            ? "Schedule density: High"
            : "Schedule density: Low / Focus-friendly",
        ],
        sampleSize: Math.max(1, next24hEvents.length),
        minRequired: 1,
      },
      confidence: "medium",
      sampleSize: Math.max(1, next24hEvents.length),
      insufficientData: false,
      deduplicationKey: "pattern:calendar_workload",
    });
  }

  // 4. GitHub engineering activity
  const recentGh = input.githubEvents.filter(
    (e) => nowMs - e.occurredAt.getTime() <= 7 * 86400_000
  );
  if (recentGh.length > 0) {
    const repos = Array.from(
      new Set(recentGh.map((e) => e.repoFullName).filter(Boolean))
    );
    patterns.push({
      patternType: "github_activity",
      category: "project_continuation",
      title: `Recent GitHub activity across ${repos.length || 1} repo(s)`,
      description: `${recentGh.length} GitHub event(s) synced in the past 7 days.`,
      evidence: {
        facts: [`${recentGh.length} GitHub commits/PRs/issues in last 7 days.`],
        indicators: [`Active repos: ${repos.join(", ") || "connected repos"}`],
        sampleSize: recentGh.length,
        minRequired: 1,
      },
      confidence: recentGh.length >= 3 ? "high" : "medium",
      sampleSize: recentGh.length,
      insufficientData: false,
      deduplicationKey: "pattern:github_activity",
    });
  }

  // 5. Operational & insight health
  const failingIntegrations = input.integrations.filter(
    (i) => i.status === "error" || i.status === "expired" || Boolean(i.lastError)
  );
  if (failingIntegrations.length > 0 || input.recentJobFailures >= 2) {
    patterns.push({
      patternType: "operational_failures",
      category: "integration_maintenance",
      title: `Operational attention needed (${failingIntegrations.length} integration issue(s), ${input.recentJobFailures} recent job failure(s))`,
      description:
        "One or more integrations or background jobs reported errors and may leave data stale.",
      evidence: {
        facts: [
          ...failingIntegrations.map(
            (i) => `${i.provider}: status=${i.status}${i.lastError ? ` (${i.lastError})` : ""}`
          ),
          ...(input.recentJobFailures > 0
            ? [`${input.recentJobFailures} failed/timed-out background job runs recently.`]
            : []),
        ],
        indicators: ["Critical operational signal"],
        sampleSize: failingIntegrations.length + input.recentJobFailures,
        minRequired: 1,
      },
      confidence: "high",
      sampleSize: failingIntegrations.length + input.recentJobFailures,
      insufficientData: false,
      deduplicationKey: "pattern:operational_failures",
    });
  }

  // 6. Unresolved high/critical insights
  const highInsights = input.activeInsights.filter(
    (i) => i.priority === "critical" || i.priority === "high"
  );
  if (highInsights.length > 0) {
    patterns.push({
      patternType: "unresolved_insights",
      category: "task_prioritization",
      title: `${highInsights.length} high-priority intelligence insight(s) unresolved`,
      description: "Active rule-engine signals remain open and should be reviewed.",
      evidence: {
        facts: [`${highInsights.length} high/critical active insights.`],
        indicators: highInsights.map((i) => `Source: ${i.source} (${i.priority})`),
        sampleSize: highInsights.length,
        minRequired: 1,
      },
      confidence: "high",
      sampleSize: highInsights.length,
      insufficientData: false,
      deduplicationKey: "pattern:unresolved_insights",
    });
  }

  return patterns;
}

export async function runPatternDetection(ownerId: string): Promise<{
  patternsDetected: number;
  patterns: DetectedPatternCandidate[];
}> {
  const now = new Date();
  const [
    prefRows,
    projectRows,
    taskRows,
    calRows,
    ghRows,
    insightRows,
    integRows,
    jobFailRows,
  ] = await Promise.all([
    db
      .select()
      .from(recommendationPreferences)
      .where(eq(recommendationPreferences.ownerId, ownerId))
      .limit(1),
    db.select().from(projects).where(eq(projects.ownerId, ownerId)),
    db.select().from(tasks).where(eq(tasks.ownerId, ownerId)),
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
      .limit(20),
    db
      .select()
      .from(externalEvents)
      .where(
        and(
          eq(externalEvents.ownerId, ownerId),
          eq(externalEvents.provider, "github")
        )
      )
      .orderBy(desc(externalEvents.occurredAt))
      .limit(20),
    db
      .select()
      .from(intelligenceInsights)
      .where(
        and(
          eq(intelligenceInsights.ownerId, ownerId),
          eq(intelligenceInsights.status, "new")
        )
      ),
    db.select().from(integrations).where(eq(integrations.ownerId, ownerId)),
    db
      .select({ status: jobExecutions.status })
      .from(jobExecutions)
      .where(eq(jobExecutions.ownerId, ownerId))
      .orderBy(desc(jobExecutions.startedAt))
      .limit(20),
  ]);

  const prefs = prefRows[0];
  const patterns = detectActivityPatternsPure({
    now,
    minSampleSize: prefs?.minPatternSampleSize ?? 3,
    inactivityThresholdDays: prefs?.inactivityThresholdDays ?? 7,
    projects: projectRows.map((p) => ({
      id: p.id,
      name: p.name,
      status: p.status,
      updatedAt: p.updatedAt,
      targetDate: null,
    })),
    tasks: taskRows.map((t) => ({
      id: t.id,
      title: t.title,
      completed: t.completed,
      isPriority: t.isPriority,
      dueAt: t.dueAt,
      projectId: t.projectId,
      updatedAt: t.updatedAt,
    })),
    calendarEvents: calRows.map((c) => ({
      id: c.id,
      title: c.title,
      occurredAt: c.occurredAt,
    })),
    githubEvents: ghRows.map((g) => ({
      id: g.id,
      repoFullName: g.repoFullName,
      eventType: g.eventType,
      occurredAt: g.occurredAt,
    })),
    activeInsights: insightRows.map((i) => ({
      id: i.id,
      priority: i.priority,
      source: i.source,
    })),
    integrations: integRows.map((i) => ({
      provider: i.provider,
      status: i.status,
      lastSyncAt: i.lastSyncAt,
      lastError: i.lastError,
    })),
    recentJobFailures: jobFailRows.filter(
      (j) => j.status === "failed" || j.status === "timed_out"
    ).length,
  });

  for (const pat of patterns) {
    await db
      .insert(detectedPatterns)
      .values({
        ownerId,
        patternType: pat.patternType,
        category: pat.category,
        title: pat.title,
        description: pat.description,
        evidence: pat.evidence,
        confidence: pat.confidence,
        sampleSize: pat.sampleSize,
        insufficientData: pat.insufficientData,
        deduplicationKey: pat.deduplicationKey,
        lastDetectedAt: now,
      })
      .onConflictDoUpdate({
        target: [detectedPatterns.ownerId, detectedPatterns.deduplicationKey],
        set: {
          patternType: pat.patternType,
          category: pat.category,
          title: pat.title,
          description: pat.description,
          evidence: pat.evidence,
          confidence: pat.confidence,
          sampleSize: pat.sampleSize,
          insufficientData: pat.insufficientData,
          lastDetectedAt: now,
          updatedAt: now,
        },
      });
  }

  return { patternsDetected: patterns.length, patterns };
}
