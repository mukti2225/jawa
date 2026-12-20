import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { asc, count, eq, sql } from "drizzle-orm";
import { db } from "@/db";
import { profiles, type ProfileRow } from "@/db/schema";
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
      "This account is not authorized for this personal JAWIR workspace."
    );
  }

  const existingProfiles = await db
    .select()
    .from(profiles)
    .orderBy(asc(profiles.createdAt))
    .limit(2);

  if (existingProfiles.length === 0) {
    if (!process.env.OWNER_EMAIL?.trim()) {
      throw new ForbiddenError("Set OWNER_EMAIL before initializing the workspace.");
    }

    const displayName =
      user.name?.trim() || user.email.split("@")[0] || "Owner";
    const timezone = process.env.APP_TIMEZONE || "Asia/Jakarta";
    await db.execute(sql`
      SELECT jawir_private.initialize_owner(${user.id}, ${user.email}, ${displayName}, ${timezone})
    `);
    const [profile] = await db.select().from(profiles).where(eq(profiles.id, user.id));
    if (!profile) {
      throw new ForbiddenError();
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
