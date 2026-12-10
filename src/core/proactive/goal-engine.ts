import { and, desc, eq } from "drizzle-orm";
import { db } from "@/db";
import { goalRelationships, goals, tasks, type GoalRow } from "@/db/schema";

export interface GoalEvaluationResult {
  goalId: string;
  title: string;
  progressPercent: number;
  linkedTaskCount: number;
  completedTaskCount: number;
  daysToTarget: number | null;
  atRisk: boolean;
}

/**
 * Pure deterministic goal progress calculation from linked projects and tasks.
 */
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

export async function evaluateAllGoals(ownerId: string): Promise<{
  evaluatedCount: number;
  results: GoalEvaluationResult[];
}> {
  const now = new Date();
  const [goalRows, linkRows, taskRows] = await Promise.all([
    db
      .select()
      .from(goals)
      .where(and(eq(goals.ownerId, ownerId), eq(goals.status, "active")))
      .orderBy(desc(goals.updatedAt)),
    db
      .select()
      .from(goalRelationships)
      .where(eq(goalRelationships.ownerId, ownerId)),
    db
      .select({
        id: tasks.id,
        projectId: tasks.projectId,
        completed: tasks.completed,
      })
      .from(tasks)
      .where(eq(tasks.ownerId, ownerId)),
  ]);

  const results: GoalEvaluationResult[] = [];

  for (const goal of goalRows) {
    const links = linkRows.filter((l) => l.goalId === goal.id);
    const linkedProjectIds = links
      .filter((l) => l.targetType === "project")
      .map((l) => l.targetId);
    const linkedTaskIds = links
      .filter((l) => l.targetType === "task")
      .map((l) => l.targetId);

    const evalRes = calculateGoalProgressPure({
      goal,
      linkedProjectIds,
      linkedTaskIds,
      allTasks: taskRows,
      now,
    });
    results.push(evalRes);

    const existingNotes = Array.isArray(goal.reviewNotes)
      ? goal.reviewNotes
      : [];
    const shouldAppendNote =
      goal.progressPercent !== evalRes.progressPercent ||
      existingNotes.length === 0;
    const nextNotes = shouldAppendNote
      ? [
          {
            evaluatedAt: now.toISOString(),
            progressPercent: evalRes.progressPercent,
            summary: `${evalRes.completedTaskCount}/${evalRes.linkedTaskCount} linked tasks completed.`,
          },
          ...existingNotes,
        ].slice(0, 15)
      : existingNotes;

    await db
      .update(goals)
      .set({
        progressPercent: evalRes.progressPercent,
        lastEvaluatedAt: now,
        reviewNotes: nextNotes,
        updatedAt: now,
      })
      .where(and(eq(goals.id, goal.id), eq(goals.ownerId, ownerId)));
  }

  return { evaluatedCount: results.length, results };
}

export async function getOwnerGoalsWithLinks(ownerId: string): Promise<{
  goals: GoalRow[];
  links: { goalId: string; targetType: string; targetId: string }[];
}> {
  const [goalRows, linkRows] = await Promise.all([
    db
      .select()
      .from(goals)
      .where(eq(goals.ownerId, ownerId))
      .orderBy(desc(goals.updatedAt)),
    db
      .select({
        goalId: goalRelationships.goalId,
        targetType: goalRelationships.targetType,
        targetId: goalRelationships.targetId,
      })
      .from(goalRelationships)
      .where(eq(goalRelationships.ownerId, ownerId)),
  ]);

  return { goals: goalRows, links: linkRows };
}
