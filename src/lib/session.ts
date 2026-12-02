import { cache } from "react";
import { cookies, headers } from "next/headers";
import { eq, sql } from "drizzle-orm";

import { db } from "@/db";
import { session as sessions, streaks, user as users, userProfile } from "@/db/schema";
import { DEVICE_COOKIE, DEVICE_MAX_AGE, hashDeviceToken, isDeviceToken } from "@/lib/device";

/**
 * Who is using the app: the account that belongs to this device.
 *
 * There is no sign-in. The first time a device opens MedPrep it is given a
 * random token (src/proxy.ts) and, here, a fresh empty account to go with it,
 * so every new person starts at the beginning of the path. The token is
 * stored only as a hash, in Better Auth's session table.
 *
 * Looked up once per request, however many components ask.
 */
const deviceAccount = cache(async () => {
  const token = (await cookies()).get(DEVICE_COOKIE)?.value;
  if (!isDeviceToken(token)) return null;
  const tokenHash = await hashDeviceToken(token);

  const found = await accountFor(tokenHash);
  if (found) return found;

  // First visit from this device: make its account. Under a lock on the
  // token, so two pages loading at once cannot make two accounts.
  const request = await headers();
  return db.transaction(async (tx) => {
    await tx.execute(sql`select pg_advisory_xact_lock(hashtext(${"device:" + tokenHash}))`);
    const [again] = await tx
      .select({ user: users })
      .from(sessions)
      .innerJoin(users, eq(sessions.userId, users.id))
      .where(eq(sessions.token, tokenHash))
      .limit(1);
    if (again) return again.user;

    const id = crypto.randomUUID();
    const [created] = await tx
      .insert(users)
      .values({ id, name: "Student", email: `device-${id}@medprep.local` })
      .returning();
    await tx.insert(sessions).values({
      id: crypto.randomUUID(),
      token: tokenHash,
      userId: id,
      expiresAt: new Date(Date.now() + DEVICE_MAX_AGE * 1000),
      // Kept for limits per network address (lib/ai/budget.ts).
      ipAddress: request.get("x-forwarded-for")?.split(",")[0]?.trim().slice(0, 64) || null,
      userAgent: request.get("user-agent")?.slice(0, 300) ?? null,
    });
    return created;
  });
});

async function accountFor(tokenHash: string) {
  const [row] = await db
    .select({ user: users })
    .from(sessions)
    .innerJoin(users, eq(sessions.userId, users.id))
    .where(eq(sessions.token, tokenHash))
    .limit(1);
  return row?.user ?? null;
}

/** The current user, or null for a request with no device token. */
export async function getSessionUser() {
  return deviceAccount();
}

/**
 * The current user, with their profile and streak rows guaranteed to exist,
 * so downstream code can read them without null-checking on every page.
 * Every page, action and route request carries a device token (the proxy
 * sees to it), so a missing one is a refusal, not a new account.
 */
export async function requireUser() {
  const current = await deviceAccount();
  if (!current) throw new Error("No device token");
  await ensureUserSetup(current.id);
  return current;
}

/**
 * Creates the per-user rows that Better Auth does not know about. Idempotent,
 * so it is cheap to call on every authenticated request.
 */
export async function ensureUserSetup(userId: string) {
  await db.insert(userProfile).values({ userId }).onConflictDoNothing();
  await db.insert(streaks).values({ userId }).onConflictDoNothing();
}

/** The user's chosen level (100–600), used to pick their default courses. */
export async function getUserLevel(userId: string): Promise<number> {
  const [profile] = await db
    .select({ level: userProfile.level })
    .from(userProfile)
    .where(eq(userProfile.userId, userId))
    .limit(1);

  return profile?.level ?? 500;
}
