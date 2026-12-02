import { and, asc, count, desc, eq, gte, sql } from "drizzle-orm";

import { db } from "@/db";
import { attempts, courses, reviews, topics } from "@/db/schema";
import { MASTERY_STABILITY_DAYS } from "@/lib/learning/path";

/**
 * Read paths for the progress dashboard.
 *
 * The point of this screen is to answer one question honestly: what is she
 * worst at? Revision time is scarce before a professional exam, and the
 * instinct is to revise what already feels comfortable. Ranking topics by
 * measured accuracy is the correction.
 */

/**
 * Below this many answers, a topic's accuracy is noise. Three questions can
 * be missed by bad luck; being told a topic is a weakness on that basis would
 * send her revising the wrong thing.
 */
export const MIN_ATTEMPTS_FOR_SIGNAL = 4;

/** Accuracy at or under this counts as needing work. */
export const WEAK_ACCURACY = 0.7;

export interface TopicAccuracy {
  topicId: string;
  topicName: string;
  courseName: string;
  attemptCount: number;
  /** 0..1 across every answer she has given on the topic. */
  accuracy: number;
  lastAttemptAt: Date;
}

/**
 * Every topic she has practised enough for the number to mean something,
 * weakest first.
 */
export async function topicAccuracy(userId: string): Promise<TopicAccuracy[]> {
  const rows = await db
    .select({
      topicId: attempts.topicId,
      topicName: topics.name,
      courseName: courses.name,
      attemptCount: count(attempts.id),
      accuracy: sql<number>`avg(${attempts.score})::real`,
      lastAttemptAt: sql<Date>`max(${attempts.createdAt})`,
    })
    .from(attempts)
    .innerJoin(topics, eq(attempts.topicId, topics.id))
    .innerJoin(courses, eq(topics.courseId, courses.id))
    .where(eq(attempts.userId, userId))
    .groupBy(attempts.topicId, topics.name, courses.name)
    .having(gte(count(attempts.id), MIN_ATTEMPTS_FOR_SIGNAL))
    .orderBy(asc(sql`avg(${attempts.score})`), desc(count(attempts.id)));

  return rows.map((row) => ({
    ...row,
    lastAttemptAt: new Date(row.lastAttemptAt),
  }));
}

export interface ProgressSummary {
  totalAnswered: number;
  overallAccuracy: number | null;
  topicsTouched: number;
  /** Questions whose FSRS stability says they should survive a week. */
  masteredQuestions: number;
}

export async function progressSummary(
  userId: string,
): Promise<ProgressSummary> {
  const [totals] = await db
    .select({
      totalAnswered: count(attempts.id),
      overallAccuracy: sql<number | null>`avg(${attempts.score})::real`,
      topicsTouched: sql<number>`count(distinct ${attempts.topicId})::int`,
    })
    .from(attempts)
    .where(eq(attempts.userId, userId));

  const [mastered] = await db
    .select({ n: count(reviews.id) })
    .from(reviews)
    .where(
      and(
        eq(reviews.userId, userId),
        eq(reviews.state, "review"),
        gte(reviews.stability, MASTERY_STABILITY_DAYS),
      ),
    );

  return {
    totalAnswered: totals?.totalAnswered ?? 0,
    overallAccuracy: totals?.overallAccuracy ?? null,
    topicsTouched: totals?.topicsTouched ?? 0,
    masteredQuestions: mastered?.n ?? 0,
  };
}

export interface DailyActivity {
  date: string;
  answered: number;
}

/**
 * Answers per day over a window, for the activity strip.
 *
 * Grouped in her own timezone rather than UTC, so a late-night session in
 * Lagos does not land on tomorrow's square.
 */
export async function dailyActivity(
  userId: string,
  timezone: string,
  days = 30,
): Promise<DailyActivity[]> {
  const rows = await db
    .select({
      date: sql<string>`to_char(${attempts.createdAt} at time zone ${timezone}, 'YYYY-MM-DD')`,
      answered: count(attempts.id),
    })
    .from(attempts)
    .where(
      and(
        eq(attempts.userId, userId),
        gte(attempts.createdAt, sql`now() - make_interval(days => ${days})`),
      ),
    )
    .groupBy(sql`1`)
    .orderBy(asc(sql`1`));

  return rows;
}
