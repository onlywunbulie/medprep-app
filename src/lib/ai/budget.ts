import { headers } from "next/headers";
import { and, eq, gte, inArray, isNull, ne, or, sql } from "drizzle-orm";

import { db } from "@/db";
import { aiUsage, session as sessions } from "@/db/schema";
import { BudgetExceededError } from "@/lib/ai/errors";

/**
 * Per-account spend limits for model calls.
 *
 * The threat this addresses is not a malicious user — it is an ordinary one
 * plus a bug. A retry loop, a component that re-fires an action on every
 * render, a viva left open overnight, or an impatient double-click on a
 * £0.15 button are all things that cost real money and none of them announce
 * themselves. Metering is enforced inside `callStructured`, so a new AI
 * feature cannot be added that bypasses it.
 *
 * Two independent limits, because they catch different failures:
 *
 *  - A **daily cost ceiling** catches sustained overuse — the tab left open,
 *    the enthusiastic revision session that quietly costs more than a month
 *    of hosting.
 *  - A **burst limit** catches runaway loops, which spend a day's ceiling in
 *    under a minute and would otherwise only be noticed afterwards.
 */

/** Estimated price of the configured model, in micro-dollars per token. */
const INPUT_MICROS_PER_TOKEN = Number(
  process.env.AI_INPUT_MICROS_PER_TOKEN ?? 1.5,
);
const OUTPUT_MICROS_PER_TOKEN = Number(
  process.env.AI_OUTPUT_MICROS_PER_TOKEN ?? 9,
);

/**
 * Daily ceiling per account, in micro-dollars. Default $2.00/day.
 *
 * Sized to be unreachable in honest use — a full day of revision after the
 * fixes in this module costs well under a dollar — while capping a runaway at
 * the price of a coffee rather than a month's rent.
 */
const DAILY_CEILING_MICROS = Number(
  process.env.AI_DAILY_CEILING_MICROS ?? 2_000_000,
);

/**
 * Limits that hold however many accounts exist. Every device gets its own
 * account for free, so per-account limits alone could be dodged by making
 * more accounts. These cap the whole app, and everything coming from one
 * network address (generous: a campus or phone network puts many honest
 * students behind one address).
 */
const APP_DAILY_CEILING_MICROS = Number(process.env.AI_APP_DAILY_CEILING_MICROS ?? 20_000_000);
const ADDRESS_DAILY_CEILING_MICROS = Number(process.env.AI_ADDRESS_DAILY_CEILING_MICROS ?? 6_000_000);
const ADDRESS_BURST_LIMIT = Number(process.env.AI_ADDRESS_BURST_LIMIT ?? 40);

/** The caller's network address, when called during a request. */
async function callerAddress(): Promise<string | null> {
  try {
    return (await headers()).get("x-forwarded-for")?.split(",")[0]?.trim().slice(0, 64) || null;
  } catch {
    return null; // a script, not a request
  }
}

/** Calls allowed in one clock minute. */
const BURST_LIMIT = Number(process.env.AI_BURST_LIMIT ?? 12);

export function estimateCostMicros(usage: {
  inputTokens: number;
  outputTokens: number;
}): number {
  return Math.round(
    usage.inputTokens * INPUT_MICROS_PER_TOKEN +
      usage.outputTokens * OUTPUT_MICROS_PER_TOKEN,
  );
}

/** `explain:clinical.medicine.malaria` -> `explain`. Keeps the ledger small. */
export function featureOf(label: string): string {
  return label.split(":")[0] ?? label;
}

function utcDay(now: Date): string {
  return now.toISOString().slice(0, 10);
}

/**
 * Held against the daily ceiling while a call is in flight, then released
 * once its real cost is recorded. Without it, many calls sent at once all
 * read "under the limit" before any of them had been recorded.
 */
const RESERVE_MICROS = Number(process.env.AI_RESERVE_MICROS ?? 100_000);

/** Ledger rows that are bookkeeping, not spend on a feature. */
const RESERVED_FEATURE = "_reserved";
const burstFeature = (now: Date) => `_burst:${now.toISOString().slice(11, 16)}`;

const tooFast = () =>
  new BudgetExceededError(
    "That is a lot of requests in a very short time — something is likely " +
      "stuck. Give it a minute and try again.",
  );
const appBusy = () =>
  new BudgetExceededError(
    "MedPrep's AI features have done all they can for today. Quizzes and " +
      "reviews still work — they do not use the model. Everything resets at " +
      "midnight UTC.",
  );
const overCeiling = () =>
  new BudgetExceededError(
    `You have reached today's usage limit for AI features ` +
      `($${(DAILY_CEILING_MICROS / 1_000_000).toFixed(2)}). Quizzes and ` +
      `reviews still work — they do not use the model. The limit resets at ` +
      `midnight UTC.`,
  );

export interface Reservation {
  userId: string;
  day: string;
  micros: number;
}

/**
 * Checks the burst and daily limits and reserves room for one call, or
 * throws. Done in one short transaction under a per-account lock, so calls
 * arriving together are counted one after another, on every server copy.
 * Call `releaseReservation` when the call ends, whether it worked or not.
 */
export async function assertWithinBudget(
  userId: string,
  label: string,
  now = new Date(),
): Promise<Reservation> {
  void label;
  const day = utcDay(now);
  const minute = burstFeature(now);
  const address = await callerAddress();

  await db.transaction(async (tx) => {
    // One app-wide lock: the whole-app and per-address totals are only exact
    // if reservations are counted one at a time. The transaction is short.
    await tx.execute(sql`select pg_advisory_xact_lock(hashtext(${"ai-budget"}))`);

    const sum = sql<number>`coalesce(sum(${aiUsage.costMicros}), 0)::bigint`;
    const [app] = await tx.select({ spent: sum }).from(aiUsage).where(eq(aiUsage.day, day));
    if (Number(app?.spent ?? 0) + RESERVE_MICROS > APP_DAILY_CEILING_MICROS) throw appBusy();

    if (address) {
      // Count her spend under the address she is calling from now, not the
      // one her account was made on. Otherwise accounts made from many
      // addresses could all be used from one machine without its limit.
      await tx
        .update(sessions)
        .set({ ipAddress: address, updatedAt: new Date() })
        .where(and(eq(sessions.userId, userId), or(isNull(sessions.ipAddress), ne(sessions.ipAddress, address))));

      const fromAddress = inArray(
        aiUsage.userId,
        tx.select({ id: sessions.userId }).from(sessions).where(eq(sessions.ipAddress, address)),
      );
      const [spentHere] = await tx
        .select({ spent: sum })
        .from(aiUsage)
        .where(and(eq(aiUsage.day, day), fromAddress));
      if (Number(spentHere?.spent ?? 0) + RESERVE_MICROS > ADDRESS_DAILY_CEILING_MICROS) throw overCeiling();
      const [callsHere] = await tx
        .select({ calls: sql<number>`coalesce(sum(${aiUsage.calls}), 0)::int` })
        .from(aiUsage)
        .where(and(eq(aiUsage.day, day), eq(aiUsage.feature, minute), fromAddress));
      if (Number(callsHere?.calls ?? 0) >= ADDRESS_BURST_LIMIT) throw tooFast();
    }

    const [burst] = await tx
      .select({ calls: aiUsage.calls })
      .from(aiUsage)
      .where(and(eq(aiUsage.userId, userId), eq(aiUsage.day, day), eq(aiUsage.feature, minute)))
      .limit(1);
    if ((burst?.calls ?? 0) >= BURST_LIMIT) throw tooFast();

    const [row] = await tx
      .select({ spent: sql<number>`coalesce(sum(${aiUsage.costMicros}), 0)::bigint` })
      .from(aiUsage)
      .where(and(eq(aiUsage.userId, userId), gte(aiUsage.day, day)));
    if (Number(row?.spent ?? 0) + RESERVE_MICROS > DAILY_CEILING_MICROS) throw overCeiling();

    for (const [feature, calls, costMicros] of [
      [RESERVED_FEATURE, 0, RESERVE_MICROS],
      [minute, 1, 0],
    ] as const) {
      await tx
        .insert(aiUsage)
        .values({ userId, day, feature, calls, costMicros })
        .onConflictDoUpdate({
          target: [aiUsage.userId, aiUsage.day, aiUsage.feature],
          set: {
            calls: sql`${aiUsage.calls} + ${calls}`,
            costMicros: sql`${aiUsage.costMicros} + ${costMicros}`,
            updatedAt: new Date(),
          },
        });
    }
  });

  return { userId, day, micros: RESERVE_MICROS };
}

/** Gives back a reservation. Never throws into the caller. */
export async function releaseReservation(reservation: Reservation): Promise<void> {
  try {
    await db
      .update(aiUsage)
      .set({
        costMicros: sql`greatest(0, ${aiUsage.costMicros} - ${reservation.micros})`,
        updatedAt: new Date(),
      })
      .where(
        and(
          eq(aiUsage.userId, reservation.userId),
          eq(aiUsage.day, reservation.day),
          eq(aiUsage.feature, RESERVED_FEATURE),
        ),
      );
  } catch (error) {
    // Worst case the reservation stays held until midnight UTC.
    console.error("[ai:budget] failed to release a reservation", error);
  }
}

/** Adds one call's usage to today's ledger. Never throws into the caller. */
export async function recordUsage(
  userId: string,
  label: string,
  usage: { inputTokens: number; outputTokens: number; cachedTokens: number },
  now = new Date(),
): Promise<void> {
  try {
    const costMicros = estimateCostMicros(usage);

    await db
      .insert(aiUsage)
      .values({
        userId,
        day: utcDay(now),
        feature: featureOf(label),
        calls: 1,
        inputTokens: usage.inputTokens,
        outputTokens: usage.outputTokens,
        cachedTokens: usage.cachedTokens,
        costMicros,
      })
      .onConflictDoUpdate({
        target: [aiUsage.userId, aiUsage.day, aiUsage.feature],
        set: {
          calls: sql`${aiUsage.calls} + 1`,
          inputTokens: sql`${aiUsage.inputTokens} + ${usage.inputTokens}`,
          outputTokens: sql`${aiUsage.outputTokens} + ${usage.outputTokens}`,
          cachedTokens: sql`${aiUsage.cachedTokens} + ${usage.cachedTokens}`,
          costMicros: sql`${aiUsage.costMicros} + ${costMicros}`,
          updatedAt: new Date(),
        },
      });
  } catch (error) {
    // Losing a ledger row must not fail a call the student already paid for.
    // The daily ceiling is a guard, not an accounting system.
    console.error("[ai:budget] failed to record usage", error);
  }
}

/** Today's spend for an account, in micro-dollars. For the settings screen. */
export async function spentToday(userId: string, now = new Date()) {
  const [row] = await db
    .select({ spent: sql<number>`coalesce(sum(${aiUsage.costMicros}), 0)::bigint` })
    .from(aiUsage)
    .where(and(eq(aiUsage.userId, userId), gte(aiUsage.day, utcDay(now))));

  return {
    spentMicros: Number(row?.spent ?? 0),
    ceilingMicros: DAILY_CEILING_MICROS,
  };
}
