import type {
  ContextConnection,
  DetectedPatternCandidate,
  RecommendationCandidate,
} from "./types.ts";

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

export function detectActivityPatternsPure(
  input: PatternInputSnapshot
): DetectedPatternCandidate[] {
  const patterns: DetectedPatternCandidate[] = [];
  const nowMs = input.now.getTime();
  const minReq = Math.max(2, input.minSampleSize);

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
    const completionRate = Math.round(
      (completedTasks.length / totalTasks) * 100
    );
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

  const activeProjects = input.projects.filter((p) => p.status === "Active");
  const inactiveThresholdMs = input.inactivityThresholdDays * 86400_000;
  const staleProjects = activeProjects.filter(
    (p) => nowMs - p.updatedAt.getTime() >= inactiveThresholdMs
  );
  if (activeProjects.length > 0) {
    patterns.push({
      patternType: "project_momentum",
      category:
        staleProjects.length > 0 ? "project_review" : "project_continuation",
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
      category:
        next24hEvents.length >= 4 ? "schedule_preparation" : "focus_window",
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
            (i) =>
              `${i.provider}: status=${i.status}${i.lastError ? ` (${i.lastError})` : ""}`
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

const STOPWORDS = new Set([
  "the",
  "and",
  "for",
  "with",
  "this",
  "that",
  "from",
  "into",
  "your",
  "task",
  "project",
  "review",
  "check",
  "update",
  "work",
  "plan",
  "daily",
]);

function extractKeywords(text: string): string[] {
  return Array.from(
    new Set(
      text
        .toLowerCase()
        .replace(/[^a-z0-9\s_-]/g, " ")
        .split(/\s+/)
        .filter((w) => w.length >= 4 && !STOPWORDS.has(w))
    )
  );
}

export interface ConnectionSnapshot {
  projects: { id: string; name: string; summary: string }[];
  tasks: {
    id: string;
    title: string;
    projectId: string | null;
    dueAt: Date | null;
    completed: boolean;
  }[];
  memories: {
    id: string;
    title: string;
    tags: string[];
    projectId: string | null;
    isSensitive: boolean;
  }[];
  goals: { id: string; title: string }[];
  goalLinks: { goalId: string; targetType: string; targetId: string }[];
  calendarEvents: { id: string; title: string; occurredAt: Date }[];
  githubEvents: {
    id: string;
    title: string;
    repoFullName: string | null;
    occurredAt: Date;
  }[];
  insights: { id: string; title: string; source: string }[];
}

export function discoverContextConnectionsPure(
  input: ConnectionSnapshot
): ContextConnection[] {
  const connections: ContextConnection[] = [];
  const projectMap = new Map(input.projects.map((p) => [p.id, p]));
  const goalMap = new Map(input.goals.map((g) => [g.id, g]));

  for (const link of input.goalLinks) {
    const goal = goalMap.get(link.goalId);
    if (!goal) continue;
    if (link.targetType === "project") {
      const proj = projectMap.get(link.targetId);
      if (proj) {
        connections.push({
          sourceType: "goal",
          sourceId: goal.id,
          sourceTitle: goal.title,
          targetType: "project",
          targetId: proj.id,
          targetTitle: proj.name,
          reason: `Explicitly linked project "${proj.name}" supports goal "${goal.title}".`,
          matchType: "explicit_link",
          strength: 95,
        });
      }
    }
  }

  for (const mem of input.memories) {
    if (mem.projectId) {
      const proj = projectMap.get(mem.projectId);
      if (proj) {
        connections.push({
          sourceType: "memory",
          sourceId: mem.id,
          sourceTitle: mem.title,
          targetType: "project",
          targetId: proj.id,
          targetTitle: proj.name,
          reason: `Memory "${mem.title}" is explicitly linked to project "${proj.name}".`,
          matchType: "explicit_link",
          strength: 90,
        });
      }
    }
  }

  for (const proj of input.projects) {
    const projKeywords = extractKeywords(`${proj.name} ${proj.summary}`);
    if (projKeywords.length === 0) continue;

    for (const gh of input.githubEvents) {
      const ghKeywords = extractKeywords(
        `${gh.repoFullName ?? ""} ${gh.title}`
      );
      const shared = projKeywords.filter((k) => ghKeywords.includes(k));
      if (shared.length > 0) {
        connections.push({
          sourceType: "project",
          sourceId: proj.id,
          sourceTitle: proj.name,
          targetType: "github",
          targetId: gh.id,
          targetTitle: gh.title,
          reason: `Shared keyword(s) (${shared.join(", ")}) between project "${proj.name}" and GitHub activity "${gh.title}".`,
          matchType: "keyword_overlap",
          strength: Math.min(85, 55 + shared.length * 15),
        });
      }
    }

    for (const cal of input.calendarEvents) {
      const calKeywords = extractKeywords(cal.title);
      const shared = projKeywords.filter((k) => calKeywords.includes(k));
      if (shared.length > 0) {
        connections.push({
          sourceType: "project",
          sourceId: proj.id,
          sourceTitle: proj.name,
          targetType: "calendar",
          targetId: cal.id,
          targetTitle: cal.title,
          reason: `Shared keyword(s) (${shared.join(", ")}) between project "${proj.name}" and calendar event "${cal.title}".`,
          matchType: "keyword_overlap",
          strength: Math.min(85, 55 + shared.length * 15),
        });
      }
    }
  }

  for (const task of input.tasks) {
    if (task.completed || !task.dueAt) continue;
    for (const cal of input.calendarEvents) {
      const diffHours =
        Math.abs(cal.occurredAt.getTime() - task.dueAt.getTime()) / 3600_000;
      if (diffHours <= 24) {
        connections.push({
          sourceType: "task",
          sourceId: task.id,
          sourceTitle: task.title,
          targetType: "calendar",
          targetId: cal.id,
          targetTitle: cal.title,
          reason: `Task "${task.title}" is due within ${Math.round(diffHours)}h of calendar event "${cal.title}".`,
          matchType: "temporal_proximity",
          strength: 70,
        });
      }
    }
  }

  for (let i = 0; i < input.memories.length; i++) {
    const a = input.memories[i];
    if (a.tags.length === 0) continue;
    for (let j = i + 1; j < input.memories.length; j++) {
      const b = input.memories[j];
      const sharedTags = a.tags.filter((t) => b.tags.includes(t));
      if (sharedTags.length > 0) {
        connections.push({
          sourceType: "memory",
          sourceId: a.id,
          sourceTitle: a.title,
          targetType: "memory",
          targetId: b.id,
          targetTitle: b.title,
          reason: `Memories "${a.title}" and "${b.title}" share tag(s): ${sharedTags.join(", ")}.`,
          matchType: "shared_tag",
          strength: 65,
        });
      }
    }
  }

  return connections.sort((a, b) => b.strength - a.strength).slice(0, 25);
}

export interface GoalEvaluationResult {
  goalId: string;
  title: string;
  progressPercent: number;
  linkedTaskCount: number;
  completedTaskCount: number;
  daysToTarget: number | null;
  atRisk: boolean;
}

export function calculateGoalProgressPure(input: {
  goal: { id: string; title: string; targetDate: Date | null; status: string };
  linkedProjectIds: string[];
  linkedTaskIds: string[];
  allTasks: { id: string; projectId: string | null; completed: boolean }[];
  now: Date;
}): GoalEvaluationResult {
  const projectSet = new Set(input.linkedProjectIds);
  const taskSet = new Set(input.linkedTaskIds);

  const relevantTasks = input.allTasks.filter(
    (t) =>
      taskSet.has(t.id) || (t.projectId !== null && projectSet.has(t.projectId))
  );

  const completedCount = relevantTasks.filter((t) => t.completed).length;
  const totalCount = relevantTasks.length;
  const progressPercent =
    totalCount === 0 ? 0 : Math.round((completedCount / totalCount) * 100);

  let daysToTarget: number | null = null;
  let atRisk = false;
  if (input.goal.targetDate) {
    daysToTarget = Math.ceil(
      (input.goal.targetDate.getTime() - input.now.getTime()) / 86400_000
    );
    if (
      input.goal.status === "active" &&
      progressPercent < 100 &&
      daysToTarget <= 7
    ) {
      atRisk = true;
    }
  }

  return {
    goalId: input.goal.id,
    title: input.goal.title,
    progressPercent,
    linkedTaskCount: totalCount,
    completedTaskCount: completedCount,
    daysToTarget,
    atRisk,
  };
}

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
        {
          source: "tasks",
          label: `${overdueOrUrgent.length} urgent tasks`,
          syncedAt: input.now.toISOString(),
        },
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
