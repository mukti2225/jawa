import { and, eq, gte, isNull, lte, or } from "drizzle-orm";
import { db } from "@/db";
import { externalEvents, projects, tasks } from "@/db/schema";
import { getPlannerPreferences } from "@/core/planner/service";
import {
  computePeriodBoundsJakarta,
  computeProductivityAnalytics,
  type AnalyticsPeriod,
  type ProductivityAnalyticsResult,
} from "@/core/analytics/productivity-pure";
import {
  getJakartaDateKey,
  shiftJakartaDateKey,
} from "@/core/tasks/daily-tasks-pure";

export interface ProductivityQueryInput {
  ownerId: string;
  period?: AnalyticsPeriod;
  /** 0 = current period, -1 = previous period. */
  offset?: 0 | -1;
  now?: Date;
}

/**
 * Server-side Productivity Analytics service.
 * - Owner-isolated queries (every query filters by ownerId).
 * - Bounded window: only open tasks plus tasks touched within the current
 *   and previous period are loaded (never the whole task history).
 * - 0 Gemini calls: all metrics are deterministic.
 */
export async function getOwnerProductivityAnalytics(
  input: ProductivityQueryInput
): Promise<ProductivityAnalyticsResult> {
  const now = input.now ?? new Date();
  const period = input.period ?? "weekly";

  const currentBounds = computePeriodBoundsJakarta({ period, now });
  const referenceDate =
    input.offset === -1
      ? new Date(
          `${shiftJakartaDateKey(currentBounds.startDateKey, -1)}T12:00:00+07:00`
        )
      : now;
  const bounds = computePeriodBoundsJakarta({ period, now: referenceDate });

  const windowStartUtc = new Date(`${bounds.prevStartDateKey}T00:00:00+07:00`);
  const todayKey = getJakartaDateKey(now);

  const [projectRows, taskRows, prefs, calendarRows] = await Promise.all([
    db
      .select({
        id: projects.id,
        name: projects.name,
        status: projects.status,
        updatedAt: projects.updatedAt,
      })
      .from(projects)
      .where(eq(projects.ownerId, input.ownerId))
      .limit(100),
    db
      .select({
        id: tasks.id,
        title: tasks.title,
        description: tasks.description,
        scheduledDate: tasks.scheduledDate,
        completed: tasks.completed,
        status: tasks.status,
        isPriority: tasks.isPriority,
        dueAt: tasks.dueAt,
        completedAt: tasks.completedAt,
        createdAt: tasks.createdAt,
        projectId: tasks.projectId,
      })
      .from(tasks)
      .where(
        and(
          eq(tasks.ownerId, input.ownerId),
          or(
            eq(tasks.completed, false),
            gte(tasks.completedAt, windowStartUtc),
            gte(tasks.scheduledDate, bounds.prevStartDateKey),
            gte(tasks.dueAt, windowStartUtc),
            and(eq(tasks.completed, true), isNull(tasks.completedAt))
          )
        )
      )
      .limit(500),
    getPlannerPreferences(input.ownerId),
    db
      .select({
        externalId: externalEvents.externalId,
        title: externalEvents.title,
        occurredAt: externalEvents.occurredAt,
        url: externalEvents.url,
      })
      .from(externalEvents)
      .where(
        and(
          eq(externalEvents.ownerId, input.ownerId),
          eq(externalEvents.provider, "google_calendar"),
          gte(externalEvents.occurredAt, new Date(`${todayKey}T00:00:00+07:00`)),
          lte(
            externalEvents.occurredAt,
            new Date(`${shiftJakartaDateKey(todayKey, 1)}T00:00:00+07:00`)
          )
        )
      )
      .limit(40),
  ]);

  const projectNameMap = new Map(projectRows.map((p) => [p.id, p.name]));

  return computeProductivityAnalytics({
    period,
    now,
    referenceDate,
    plannerPreferences: prefs,
    projects: projectRows.map((p) => ({
      id: p.id,
      name: p.name,
      status: p.status,
      updatedAtIso: p.updatedAt.toISOString(),
    })),
    tasks: taskRows.map((t) => ({
      id: t.id,
      title: t.title,
      description: t.description,
      scheduledDate: t.scheduledDate,
      completed: t.completed,
      status: t.status,
      isPriority: t.isPriority,
      dueAtIso: t.dueAt ? t.dueAt.toISOString() : null,
      completedAtIso: t.completedAt ? t.completedAt.toISOString() : null,
      createdAtIso: t.createdAt.toISOString(),
      projectId: t.projectId,
      projectName: t.projectId ? projectNameMap.get(t.projectId) ?? null : null,
    })),
    calendarEvents: calendarRows.map((ev) => ({
      id: ev.externalId,
      title: ev.title,
      startRaw: ev.occurredAt.toISOString(),
      endRaw: new Date(ev.occurredAt.getTime() + 60 * 60_000).toISOString(),
      allDay: false,
      location: null,
      htmlLink: ev.url,
    })),
  });
}
