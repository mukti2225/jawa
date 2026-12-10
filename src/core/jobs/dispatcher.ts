import { and, desc, eq } from "drizzle-orm";
import { db } from "@/db";
import {
  activityLogs,
  backgroundJobs,
  jobExecutions,
  type BackgroundJobRow,
  type JobExecutionRow,
} from "@/db/schema";
import { acquireJobLock, releaseJobLock } from "@/core/jobs/locks";
import {
  JOB_DEFINITION_MAP,
  JOB_REGISTRY,
  type JobDefinition,
  type JobHandlerResult,
} from "@/core/jobs/registry";
import {
  computeBackoffNextRetry,
  computeNextRunAt,
  selectDueJobs,
} from "@/core/jobs/schedule";

export { computeBackoffNextRetry, computeNextRunAt, selectDueJobs };

export async function ensureDefaultJobs(
  ownerId: string
): Promise<BackgroundJobRow[]> {
  await db
    .insert(backgroundJobs)
    .values(
      JOB_REGISTRY.map((def) => ({
        ownerId,
        jobId: def.jobId,
        name: def.name,
        description: def.description,
        intervalMinutes: def.defaultIntervalMinutes,
        enabled: def.defaultEnabled,
        timeoutMs: def.timeoutMs,
        maxRetries: def.maxRetries,
        status: "idle",
        nextRunAt: new Date(),
      }))
    )
    .onConflictDoNothing({
      target: [backgroundJobs.ownerId, backgroundJobs.jobId],
    });

  const rows = await db
    .select()
    .from(backgroundJobs)
    .where(eq(backgroundJobs.ownerId, ownerId));

  return rows.sort((a, b) => {
    const pA = JOB_DEFINITION_MAP.get(a.jobId)?.priority ?? 999;
    const pB = JOB_DEFINITION_MAP.get(b.jobId)?.priority ?? 999;
    return pA - pB;
  });
}

class JobTimeoutError extends Error {
  constructor(timeoutMs: number) {
    super(`Job exceeded ${timeoutMs}ms timeout.`);
    this.name = "JobTimeoutError";
  }
}

async function runWithTimeout<T>(
  promise: Promise<T>,
  timeoutMs: number
): Promise<T> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  try {
    return await Promise.race([
      promise,
      new Promise<never>((_, reject) => {
        timer = setTimeout(() => reject(new JobTimeoutError(timeoutMs)), timeoutMs);
      }),
    ]);
  } finally {
    if (timer) clearTimeout(timer);
  }
}

export interface ExecutedJobOutcome {
  jobId: string;
  status: "completed" | "skipped" | "failed" | "timed_out" | "locked";
  durationMs: number;
  summary: string;
  aiCallsUsed: number;
}

export interface DispatchSummary {
  status: "ok" | "locked" | "partial";
  trigger: "scheduler" | "manual";
  dueCount: number;
  executed: ExecutedJobOutcome[];
  deferredCount: number;
  aiCallsUsed: number;
  durationMs: number;
}

async function executeSingleJobRow(input: {
  row: BackgroundJobRow;
  def: JobDefinition;
  ownerId: string;
  timezone: string;
  aiDailyLimit: number;
  trigger: "scheduler" | "manual";
  now: Date;
}): Promise<ExecutedJobOutcome> {
  const { row, def, ownerId, timezone, aiDailyLimit, trigger, now } = input;
  const lockKey = `job:${ownerId}:${row.jobId}`;
  const lock = await acquireJobLock(lockKey, ownerId, row.timeoutMs + 5000, now);

  if (!lock) {
    return {
      jobId: row.jobId,
      status: "locked",
      durationMs: 0,
      summary: "Skipped: job lock already held.",
      aiCallsUsed: 0,
    };
  }

  const startedAt = new Date();
  const minuteBucket = Math.floor(startedAt.getTime() / 60_000);
  const idempotencyKey =
    trigger === "manual"
      ? `manual:${row.jobId}:${startedAt.getTime()}`
      : `sched:${row.jobId}:${minuteBucket}`;

  // Prevent duplicate execution within the same scheduled minute bucket
  const [execRow] = await db
    .insert(jobExecutions)
    .values({
      ownerId,
      jobId: row.jobId,
      idempotencyKey,
      trigger,
      status: "running",
      attemptCount: row.consecutiveFailures + 1,
      scheduledAt: row.nextRunAt,
      startedAt,
      aiCallsUsed: 0,
    })
    .onConflictDoNothing({
      target: [jobExecutions.ownerId, jobExecutions.idempotencyKey],
    })
    .returning({ id: jobExecutions.id });

  if (!execRow) {
    await releaseJobLock(lock);
    return {
      jobId: row.jobId,
      status: "locked",
      durationMs: 0,
      summary: "Skipped: idempotency key already executed in this window.",
      aiCallsUsed: 0,
    };
  }

  await db
    .update(backgroundJobs)
    .set({ status: "running", updatedAt: startedAt })
    .where(eq(backgroundJobs.id, row.id));

  try {
    const result: JobHandlerResult = await runWithTimeout(
      def.handler({ ownerId, timezone, aiDailyLimit, now: startedAt }),
      row.timeoutMs
    );

    const completedAt = new Date();
    const durationMs = completedAt.getTime() - startedAt.getTime();
    const nextRunAt = computeNextRunAt(completedAt, row.intervalMinutes);

    await db
      .update(jobExecutions)
      .set({
        status: result.status,
        completedAt,
        durationMs,
        sanitizedSummary: result.summary.slice(0, 240),
        aiCallsUsed: 0,
      })
      .where(eq(jobExecutions.id, execRow.id));

    await db
      .update(backgroundJobs)
      .set({
        status: "idle",
        lastRunAt: completedAt,
        lastSuccessAt:
          result.status === "completed" ? completedAt : row.lastSuccessAt,
        nextRunAt,
        consecutiveFailures: 0,
        lastErrorCode: null,
        lastSummary: result.summary.slice(0, 240),
        updatedAt: completedAt,
      })
      .where(eq(backgroundJobs.id, row.id));

    return {
      jobId: row.jobId,
      status: result.status,
      durationMs,
      summary: result.summary,
      aiCallsUsed: result.aiCallsUsed,
    };
  } catch (error) {
    const completedAt = new Date();
    const durationMs = completedAt.getTime() - startedAt.getTime();
    const isTimeout = error instanceof JobTimeoutError;
    const errorCode = isTimeout ? "TIMEOUT" : "EXECUTION_ERROR";
    const summary =
      error instanceof Error ? error.message.slice(0, 200) : "Job failed.";

    const failures = row.consecutiveFailures + 1;
    const canRetry = failures <= row.maxRetries;
    const nextRetryAt = canRetry
      ? computeBackoffNextRetry(completedAt, failures, row.intervalMinutes)
      : computeNextRunAt(completedAt, row.intervalMinutes);

    await db
      .update(jobExecutions)
      .set({
        status: isTimeout ? "timed_out" : "failed",
        completedAt,
        durationMs,
        errorCode,
        sanitizedSummary: summary,
        nextRetryAt,
        aiCallsUsed: 0,
      })
      .where(eq(jobExecutions.id, execRow.id));

    await db
      .update(backgroundJobs)
      .set({
        status: "failed",
        lastRunAt: completedAt,
        nextRunAt: nextRetryAt,
        consecutiveFailures: failures,
        lastErrorCode: errorCode,
        lastSummary: summary,
        updatedAt: completedAt,
      })
      .where(eq(backgroundJobs.id, row.id));

    return {
      jobId: row.jobId,
      status: isTimeout ? "timed_out" : "failed",
      durationMs,
      summary,
      aiCallsUsed: 0,
    };
  } finally {
    await releaseJobLock(lock);
  }
}

export async function dispatchDueJobs(input: {
  ownerId: string;
  timezone: string;
  aiDailyLimit: number;
  trigger: "scheduler" | "manual";
  maxJobs?: number;
  maxWindowMs?: number;
}): Promise<DispatchSummary> {
  const startedMs = Date.now();
  const now = new Date();
  const maxJobs = Math.min(Math.max(input.maxJobs ?? 22, 1), 22);
  const maxWindowMs = input.maxWindowMs ?? 20_000;

  const dispatchLock = await acquireJobLock(
    `dispatch:${input.ownerId}`,
    input.ownerId,
    55_000,
    now
  );

  if (!dispatchLock) {
    return {
      status: "locked",
      trigger: input.trigger,
      dueCount: 0,
      executed: [],
      deferredCount: 0,
      aiCallsUsed: 0,
      durationMs: Date.now() - startedMs,
    };
  }

  try {
    const allJobs = await ensureDefaultJobs(input.ownerId);
    const dueJobs = selectDueJobs(allJobs, now, maxJobs);
    const executed: ExecutedJobOutcome[] = [];
    let deferredCount = 0;

    for (let i = 0; i < dueJobs.length; i++) {
      if (Date.now() - startedMs >= maxWindowMs) {
        deferredCount = dueJobs.length - i;
        break;
      }
      const row = dueJobs[i];
      const def = JOB_DEFINITION_MAP.get(row.jobId);
      if (!def) continue;

      const outcome = await executeSingleJobRow({
        row,
        def,
        ownerId: input.ownerId,
        timezone: input.timezone,
        aiDailyLimit: input.aiDailyLimit,
        trigger: input.trigger,
        now: new Date(),
      });
      executed.push(outcome);
    }

    const completedCount = executed.filter(
      (e) => e.status === "completed"
    ).length;
    const failedCount = executed.filter(
      (e) => e.status === "failed" || e.status === "timed_out"
    ).length;

    if (executed.length > 0) {
      await db.insert(activityLogs).values({
        ownerId: input.ownerId,
        title: `Dispatcher ran ${executed.length} job${executed.length === 1 ? "" : "s"} (${input.trigger})`,
        detail: `${completedCount} completed, ${failedCount} failed, ${deferredCount} deferred.`,
        category: failedCount > 0 ? "alert" : "automation",
        engine: "Scheduler",
        status: failedCount > 0 ? "warning" : "ok",
        aiCallsUsed: 0,
      });
    }

    return {
      status: deferredCount > 0 ? "partial" : "ok",
      trigger: input.trigger,
      dueCount: dueJobs.length,
      executed,
      deferredCount,
      aiCallsUsed: executed.reduce((sum, item) => sum + item.aiCallsUsed, 0),
      durationMs: Date.now() - startedMs,
    };
  } finally {
    await releaseJobLock(dispatchLock);
  }
}

export async function runSingleJobNow(input: {
  ownerId: string;
  jobId: string;
  timezone: string;
  aiDailyLimit: number;
}): Promise<ExecutedJobOutcome> {
  const allJobs = await ensureDefaultJobs(input.ownerId);
  const row = allJobs.find((j) => j.jobId === input.jobId);
  const def = JOB_DEFINITION_MAP.get(input.jobId);
  if (!row || !def) {
    throw new Error("Job not found.");
  }

  return executeSingleJobRow({
    row,
    def,
    ownerId: input.ownerId,
    timezone: input.timezone,
    aiDailyLimit: input.aiDailyLimit,
    trigger: "manual",
    now: new Date(),
  });
}

export async function getRecentJobExecutions(
  ownerId: string,
  limitCount = 20
): Promise<JobExecutionRow[]> {
  return db
    .select()
    .from(jobExecutions)
    .where(eq(jobExecutions.ownerId, ownerId))
    .orderBy(desc(jobExecutions.startedAt))
    .limit(limitCount);
}

export async function getLastDispatchTime(
  ownerId: string
): Promise<Date | null> {
  const [row] = await db
    .select({ startedAt: jobExecutions.startedAt })
    .from(jobExecutions)
    .where(
      and(
        eq(jobExecutions.ownerId, ownerId),
        eq(jobExecutions.trigger, "scheduler")
      )
    )
    .orderBy(desc(jobExecutions.startedAt))
    .limit(1);
  return row?.startedAt ?? null;
}
