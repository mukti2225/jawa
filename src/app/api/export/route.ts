import { NextResponse } from "next/server";
import { desc, eq } from "drizzle-orm";
import { db } from "@/db";
import {
  activityLogs,
  briefings,
  goalRelationships,
  goals,
  memories,
  projects,
  recommendations,
  tasks,
} from "@/db/schema";
import { getOwnerContext } from "@/lib/auth/owner";
import { getLocalTimeParts } from "@/core/intelligence/types";

export async function GET() {
  const owner = await getOwnerContext();
  if (!owner) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const now = new Date();
  const dateKey = getLocalTimeParts(now, owner.profile.timezone).dateKey;

  const [
    projectRows,
    taskRows,
    goalRows,
    goalLinkRows,
    memoryRows,
    briefingRows,
    recommendationRows,
    activityRows,
  ] = await Promise.all([
    db
      .select()
      .from(projects)
      .where(eq(projects.ownerId, owner.userId))
      .orderBy(desc(projects.updatedAt)),
    db
      .select()
      .from(tasks)
      .where(eq(tasks.ownerId, owner.userId))
      .orderBy(desc(tasks.updatedAt)),
    db
      .select()
      .from(goals)
      .where(eq(goals.ownerId, owner.userId))
      .orderBy(desc(goals.updatedAt)),
    db
      .select()
      .from(goalRelationships)
      .where(eq(goalRelationships.ownerId, owner.userId)),
    db
      .select()
      .from(memories)
      .where(eq(memories.ownerId, owner.userId))
      .orderBy(desc(memories.updatedAt)),
    db
      .select()
      .from(briefings)
      .where(eq(briefings.ownerId, owner.userId))
      .orderBy(desc(briefings.generatedAt))
      .limit(100),
    db
      .select()
      .from(recommendations)
      .where(eq(recommendations.ownerId, owner.userId))
      .orderBy(desc(recommendations.updatedAt))
      .limit(100),
    db
      .select()
      .from(activityLogs)
      .where(eq(activityLogs.ownerId, owner.userId))
      .orderBy(desc(activityLogs.createdAt))
      .limit(200),
  ]);

  const payload = {
    exportedAt: now.toISOString(),
    schemaVersion: "phase-06e",
    owner: {
      displayName: owner.profile.displayName,
      email: owner.profile.email,
      timezone: owner.profile.timezone,
      themePreference: owner.profile.themePreference,
      aiDailyLimit: owner.profile.aiDailyLimit,
    },
    counts: {
      projects: projectRows.length,
      tasks: taskRows.length,
      goals: goalRows.length,
      memories: memoryRows.length,
      briefings: briefingRows.length,
      recommendations: recommendationRows.length,
      activityLogs: activityRows.length,
    },
    data: {
      projects: projectRows,
      tasks: taskRows,
      goals: goalRows,
      goalRelationships: goalLinkRows,
      memories: memoryRows,
      briefings: briefingRows,
      recommendations: recommendationRows,
      activityLogs: activityRows,
    },
  };

  return new NextResponse(JSON.stringify(payload, null, 2), {
    status: 200,
    headers: {
      "Content-Type": "application/json; charset=utf-8",
      "Content-Disposition": `attachment; filename="jarvis-backup-${dateKey}.json"`,
      "Cache-Control": "no-store",
    },
  });
}
