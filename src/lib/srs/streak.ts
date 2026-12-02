import { eq } from "drizzle-orm";

import type { Db } from "@/db";
import { streaks } from "@/db/schema";

/**
 * The subset of the database surface this module needs, so it can be handed
 * either the pooled client or an open transaction without a cast.
 */
type StreakDb = Pick<Db, "select" | "insert">;

/**
 * Streak bookkeeping.
 *
 * A streak is a calendar question, not a timestamp one, so everything here
 * works in the student's local date. The two-day freeze allowance exists
 * because a missed day on a ward rotation should not erase two months of
 * consistency — that is the failure mode that makes people abandon the app.
 */

const FREEZE_ALLOWANCE = 2;

export interface StreakUpdate {
  current: number;
  longest: number;
  freezesRemaining: number;
  /** True when a freeze was spent to bridge a gap. Worth telling her about. */
  freezeUsed: boolean;
}

/** Local calendar date as YYYY-MM-DD in the given IANA timezone. */
export function localDate(timezone: string, at = new Date()): string {
  // en-CA formats as YYYY-MM-DD, which is also what the date column expects.
  return new Intl.DateTimeFormat("en-CA", {
    timeZone: timezone,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(at);
}

function daysBetween(from: string, to: string): number {
  const a = Date.parse(`${from}T00:00:00Z`);
  const b = Date.parse(`${to}T00:00:00Z`);
  return Math.round((b - a) / 86_400_000);
}

/**
 * Computes the next streak state. Pure, so the calendar edge cases are
 * testable without a database.
 */
export function nextStreak(
  previous: {
    current: number;
    longest: number;
    lastActiveDate: string | null;
    freezesRemaining: number;
  },
  today: string,
): StreakUpdate {
  const { lastActiveDate } = previous;

  // Already counted today — studying more does not extend the streak further.
  if (lastActiveDate === today) {
    return {
      current: previous.current,
      longest: previous.longest,
      freezesRemaining: previous.freezesRemaining,
      freezeUsed: false,
    };
  }

  if (!lastActiveDate) {
    return {
      current: 1,
      longest: Math.max(previous.longest, 1),
      freezesRemaining: previous.freezesRemaining,
      freezeUsed: false,
    };
  }

  const gap = daysBetween(lastActiveDate, today);

  // Yesterday: a clean continuation.
  if (gap === 1) {
    const current = previous.current + 1;
    return {
      current,
      longest: Math.max(previous.longest, current),
      freezesRemaining: previous.freezesRemaining,
      freezeUsed: false,
    };
  }

  // A gap she can cover with freezes: spend one per missed day.
  const missedDays = gap - 1;
  if (gap > 1 && missedDays <= previous.freezesRemaining) {
    const current = previous.current + 1;
    return {
      current,
      longest: Math.max(previous.longest, current),
      freezesRemaining: previous.freezesRemaining - missedDays,
      freezeUsed: true,
    };
  }

  // Gap too long, or freezes exhausted: start again, with a fresh allowance.
  return {
    current: 1,
    longest: Math.max(previous.longest, 1),
    freezesRemaining: FREEZE_ALLOWANCE,
    freezeUsed: false,
  };
}

/**
 * Whether a stored streak has already ended: the gap since she last studied
 * is longer than her freezes can cover. The row still holds the old number
 * until she studies again, so reading it alone would show a dead streak.
 */
export function streakRanOut(
  stored: { current: number; lastActiveDate: string | null; freezesRemaining: number },
  today: string,
): boolean {
  if (!stored.lastActiveDate || stored.current < 1) return false;
  const missedDays = daysBetween(stored.lastActiveDate, today) - 1;
  return missedDays > stored.freezesRemaining;
}

/** Records study activity for today and returns the resulting streak. */
export async function recordActivity(
  tx: StreakDb,
  userId: string,
  timezone: string,
): Promise<StreakUpdate> {
  const today = localDate(timezone);

  const [existing] = await tx
    .select()
    .from(streaks)
    .where(eq(streaks.userId, userId))
    .limit(1);

  const previous = existing ?? {
    current: 0,
    longest: 0,
    lastActiveDate: null,
    freezesRemaining: FREEZE_ALLOWANCE,
  };

  const update = nextStreak(
    {
      current: previous.current,
      longest: previous.longest,
      lastActiveDate: previous.lastActiveDate,
      freezesRemaining: previous.freezesRemaining,
    },
    today,
  );

  await tx
    .insert(streaks)
    .values({
      userId,
      current: update.current,
      longest: update.longest,
      lastActiveDate: today,
      freezesRemaining: update.freezesRemaining,
      updatedAt: new Date(),
    })
    .onConflictDoUpdate({
      target: streaks.userId,
      set: {
        current: update.current,
        longest: update.longest,
        lastActiveDate: today,
        freezesRemaining: update.freezesRemaining,
        updatedAt: new Date(),
      },
    });

  return update;
}
