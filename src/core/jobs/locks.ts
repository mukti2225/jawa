import { randomUUID } from "node:crypto";
import { and, eq, lte } from "drizzle-orm";
import { db } from "@/db";
import { jobLocks } from "@/db/schema";

export interface AcquiredLock {
  lockKey: string;
  holderId: string;
}

/**
 * Acquires a database-backed lease lock atomically.
 * Automatically recovers expired locks whose expires_at <= now.
 */
export async function acquireJobLock(
  lockKey: string,
  ownerId: string,
  ttlMs: number,
  now = new Date()
): Promise<AcquiredLock | null> {
  const holderId = randomUUID();
  const expiresAt = new Date(now.getTime() + ttlMs);

  const rows = await db
    .insert(jobLocks)
    .values({
      lockKey,
      ownerId,
      holderId,
      acquiredAt: now,
      expiresAt,
    })
    .onConflictDoUpdate({
      target: jobLocks.lockKey,
      set: {
        ownerId,
        holderId,
        acquiredAt: now,
        expiresAt,
      },
      setWhere: lte(jobLocks.expiresAt, now),
    })
    .returning({ holderId: jobLocks.holderId });

  if (rows.length === 0 || rows[0].holderId !== holderId) {
    return null;
  }

  return { lockKey, holderId };
}

export async function releaseJobLock(lock: AcquiredLock): Promise<void> {
  await db
    .delete(jobLocks)
    .where(
      and(
        eq(jobLocks.lockKey, lock.lockKey),
        eq(jobLocks.holderId, lock.holderId)
      )
    );
}
