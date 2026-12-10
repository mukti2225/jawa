import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { asc, count } from "drizzle-orm";
import { db } from "@/db";
import { activityLogs, profiles, type ProfileRow } from "@/db/schema";
import { auth } from "@/lib/auth/server";

export class UnauthorizedError extends Error {
  constructor(message = "Authentication required.") {
    super(message);
    this.name = "UnauthorizedError";
  }
}

export class ForbiddenError extends Error {
  constructor(message = "Access restricted to the single workspace owner.") {
    super(message);
    this.name = "ForbiddenError";
  }
}

export async function hasOwnerProfile(): Promise<boolean> {
  await cookies();
  const [row] = await db.select({ total: count() }).from(profiles);
  return (row?.total ?? 0) > 0;
}

function isAllowedOwnerEmail(email: string): boolean {
  const configured = process.env.OWNER_EMAIL?.trim().toLowerCase();
  if (!configured) return true;
  return email.trim().toLowerCase() === configured;
}

export interface OwnerContext {
  userId: string;
  email: string;
  profile: ProfileRow;
}

/**
 * Resolves the authenticated single owner.
 * Returns null if unauthenticated, throws ForbiddenError if another account attempts access.
 */
export async function getOwnerContext(): Promise<OwnerContext | null> {
  await cookies();
  const { data: session } = await auth.getSession();
  const user = session?.user;

  if (!user || !user.id || !user.email) {
    return null;
  }

  if (!isAllowedOwnerEmail(user.email)) {
    throw new ForbiddenError(
      "This account is not authorized for this personal JARVIS workspace."
    );
  }

  const existingProfiles = await db
    .select()
    .from(profiles)
    .orderBy(asc(profiles.createdAt))
    .limit(2);

  if (existingProfiles.length === 0) {
    const displayName =
      user.name?.trim() || user.email.split("@")[0] || "Owner";

    const [created] = await db
      .insert(profiles)
      .values({
        id: user.id,
        email: user.email,
        displayName,
        timezone: process.env.APP_TIMEZONE || "Asia/Jakarta",
        themePreference: "dark",
        aiDailyLimit: 20,
      })
      .onConflictDoNothing()
      .returning();

    const profile =
      created ??
      (
        await db
          .select()
          .from(profiles)
          .orderBy(asc(profiles.createdAt))
          .limit(1)
      )[0];

    if (!profile || profile.id !== user.id) {
      throw new ForbiddenError();
    }

    if (created) {
      await db.insert(activityLogs).values({
        ownerId: profile.id,
        title: "Personal workspace initialized",
        detail: "Connected Neon PostgreSQL and verified single-owner profile.",
        category: "update",
        engine: "System",
        status: "ok",
        aiCallsUsed: 0,
      });
    }

    return { userId: user.id, email: user.email, profile };
  }

  const primaryOwner = existingProfiles[0];
  if (primaryOwner.id !== user.id) {
    throw new ForbiddenError();
  }

  return {
    userId: user.id,
    email: user.email,
    profile: primaryOwner,
  };
}

/**
 * Use inside Server Components/pages: redirects unauthenticated requests to /auth/sign-in.
 */
export async function requireOwnerForPage(): Promise<OwnerContext> {
  const context = await getOwnerContext();
  if (!context) {
    redirect("/auth/sign-in");
  }
  return context;
}

/**
 * Use inside Server Actions and Route Handlers: throws UnauthorizedError / ForbiddenError.
 */
export async function requireOwnerForAction(): Promise<OwnerContext> {
  const context = await getOwnerContext();
  if (!context) {
    throw new UnauthorizedError();
  }
  return context;
}
