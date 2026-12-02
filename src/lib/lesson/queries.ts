import { and, asc, eq, inArray, ne } from "drizzle-orm";

import { db } from "@/db";
import {
  lessonCardFlags,
  lessonCards,
  lessonProgress,
  lessons,
  objectives,
  topics,
  type LessonCardPayload,
} from "@/db/schema";

/** A card as the runner needs it. */
export interface LessonCard {
  id: string;
  objectiveIndex: number;
  payload: LessonCardPayload;
  /** True when this student has already reported it. */
  flaggedByYou: boolean;
}

/**
 * A topic's lesson, in teaching order.
 *
 * Retired cards are excluded: three students flagging a card is enough signal
 * that it is wrong, and wrong teaching is worse than a short lesson.
 *
 * `objectiveIndex` narrows it to the cards for one objective, which is what a
 * single lesson node on the path shows.
 */
export async function lessonForTopic(
  topicId: string,
  userId: string,
  objectiveIndex?: number,
): Promise<LessonCard[]> {
  const rows = await db
    .select({
      id: lessonCards.id,
      objectiveIndex: lessonCards.objectiveIndex,
      payload: lessonCards.payload,
    })
    .from(lessonCards)
    .innerJoin(lessons, eq(lessonCards.lessonId, lessons.id))
    .where(
      and(
        eq(lessons.topicId, topicId),
        ne(lessonCards.status, "retired"),
        objectiveIndex === undefined
          ? undefined
          : eq(lessonCards.objectiveIndex, objectiveIndex),
      ),
    )
    .orderBy(asc(lessonCards.orderIndex));

  if (rows.length === 0) return [];

  const flagged = await db
    .select({ cardId: lessonCardFlags.cardId })
    .from(lessonCardFlags)
    .where(
      and(
        eq(lessonCardFlags.userId, userId),
        inArray(
          lessonCardFlags.cardId,
          rows.map((r) => r.id),
        ),
      ),
    );

  const mine = new Set(flagged.map((f) => f.cardId));

  return rows.map((row) => ({ ...row, flaggedByYou: mine.has(row.id) }));
}

/** Objective indices this student has already worked through, for a topic. */
export async function completedObjectives(
  topicId: string,
  userId: string,
): Promise<Set<number>> {
  const rows = await db
    .select({ objectiveIndex: lessonProgress.objectiveIndex })
    .from(lessonProgress)
    .where(
      and(
        eq(lessonProgress.userId, userId),
        eq(lessonProgress.topicId, topicId),
      ),
    );

  return new Set(rows.map((row) => row.objectiveIndex));
}

/** A topic's objectives, in teaching order. Drives the shape of the path. */
export async function objectivesForTopic(topicId: string): Promise<string[]> {
  const rows = await db
    .select({ text: objectives.text })
    .from(objectives)
    .where(eq(objectives.topicId, topicId))
    .orderBy(asc(objectives.orderIndex));

  return rows.map((row) => row.text);
}

/**
 * Objectives for every topic in a course, keyed by topic.
 *
 * One query rather than one per topic: the course path draws a unit per pair
 * of objectives across all 23 topics, and doing that with a round trip each
 * would be the slowest page in the app.
 */
export async function objectivesForCourse(
  courseId: string,
): Promise<Map<string, string[]>> {
  const rows = await db
    .select({ topicId: objectives.topicId, text: objectives.text })
    .from(objectives)
    .innerJoin(topics, eq(objectives.topicId, topics.id))
    .where(eq(topics.courseId, courseId))
    .orderBy(asc(topics.orderIndex), asc(objectives.orderIndex));

  const byTopic = new Map<string, string[]>();
  for (const row of rows) {
    const list = byTopic.get(row.topicId) ?? [];
    list.push(row.text);
    byTopic.set(row.topicId, list);
  }
  return byTopic;
}

/** Which objectives she has finished, for every topic in a course. */
export async function completedObjectivesForCourse(
  courseId: string,
  userId: string,
): Promise<Map<string, Set<number>>> {
  const rows = await db
    .select({
      topicId: lessonProgress.topicId,
      objectiveIndex: lessonProgress.objectiveIndex,
    })
    .from(lessonProgress)
    .innerJoin(topics, eq(lessonProgress.topicId, topics.id))
    .where(
      and(eq(lessonProgress.userId, userId), eq(topics.courseId, courseId)),
    );

  const byTopic = new Map<string, Set<number>>();
  for (const row of rows) {
    const set = byTopic.get(row.topicId) ?? new Set<number>();
    set.add(row.objectiveIndex);
    byTopic.set(row.topicId, set);
  }
  return byTopic;
}

/** Whether a topic has any teaching content yet. */
export async function hasLesson(topicId: string): Promise<boolean> {
  const [row] = await db
    .select({ id: lessons.id })
    .from(lessons)
    .where(eq(lessons.topicId, topicId))
    .limit(1);

  return Boolean(row);
}
