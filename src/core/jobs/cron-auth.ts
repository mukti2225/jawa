import { timingSafeEqual } from "node:crypto";

/**
 * Constant-time Bearer token verification against CRON_SECRET.
 * Rejects missing, empty, or mismatched secrets, or when CRON_SECRET is unconfigured.
 */
export function verifyCronSecret(
  authHeader: string | null,
  configuredSecret = process.env.CRON_SECRET
): boolean {
  const secret = configuredSecret?.trim();
  if (!secret || !authHeader) return false;

  const prefix = "Bearer ";
  if (!authHeader.startsWith(prefix)) return false;
  const provided = authHeader.slice(prefix.length).trim();
  if (!provided) return false;

  const a = Buffer.from(provided, "utf8");
  const b = Buffer.from(secret, "utf8");
  if (a.length !== b.length) return false;

  return timingSafeEqual(a, b);
}

export function isSchedulerEnabled(
  rawValue = process.env.SCHEDULER_ENABLED
): boolean {
  return rawValue?.trim().toLowerCase() !== "false";
}
