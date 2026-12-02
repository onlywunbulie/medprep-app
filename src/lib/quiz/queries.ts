import { and, asc, eq, gte, inArray, isNull, lte, or, sql } from "drizzle-orm";

import { db } from "@/db";
import {
  attempts,
  courses,
  phases,
  questionOptions,
  questions,
  reviews,
  topics,
} from "@/db/schema";
import { taughtAt } from "@/lib/learning/levels";
import { MASTERY_STABILITY_DAYS } from "@/lib/learning/path";

/**
 * Read paths for the quiz experience.
 *
 * Every query that touches `questions` must respect ownership: a question with
 * a non-null `ownerUserId` was generated from that student's own uploaded
 * slides and must never be served to anyone else. `visibleToUser` is the one
 * place that rule is expressed.
 */

function visibleToUser(userId: string) {
  return or(
    isNull(questions.ownerUserId),
    eq(questions.ownerUserId, userId),
  );
}

export interface CourseSummary {
  id: string;
  name: string;
  shortName: string | null;
  description: string | null;
  phaseName: string;
  exam: string;
  topicCount: number;
}

/** Courses belonging to the phase that contains the student's level. */
export async function coursesForLevel(level: number): Promise<CourseSummary[]> {
  return db
    .select({
      id: courses.id,
      name: courses.name,
      shortName: courses.shortName,
      description: courses.description,
      phaseName: phases.name,
      exam: phases.exam,
      topicCount: sql<number>`count(${topics.id})::int`,
    })
    .from(courses)
    .innerJoin(phases, eq(courses.phaseId, phases.id))
    .innerJoin(topics, eq(topics.courseId, courses.id))
    .where(taughtAt(level))
    .groupBy(
      courses.id,
      courses.name,
      courses.shortName,
      courses.description,
      courses.orderIndex,
      phases.name,
      phases.exam,
    )
    .orderBy(asc(courses.orderIndex));
}

export interface TopicSummary {
  id: string;
  name: string;
  description: string | null;
  questionCount: number;
  attemptedCount: number;
  /** Mean score across every attempt on the topic, 0..1. Null if untouched. */
  averageScore: number | null;
  /** Distinct questions whose FSRS stability has passed the mastery bar. */
  masteredCount: number;
}

/**
 * Topics in a course, with everything the progression gate needs: how big the
 * bank is, how much of it she has answered, how well, and how much has since
 * held up. `computeTopicPath` turns those numbers into open/locked/passed.
 *
 * The reviews join cannot fan out — `reviews` is unique per (user, question) —
 * so the average over attempts stays correct despite three joins deep.
 */
export async function topicsForCourse(
  courseId: string,
  userId: string,
): Promise<TopicSummary[]> {
  return db
    .select({
      id: topics.id,
      name: topics.name,
      description: topics.description,
      questionCount: sql<number>`count(distinct ${questions.id})::int`,
      attemptedCount: sql<number>`count(distinct ${attempts.questionId})::int`,
      averageScore: sql<number | null>`avg(${attempts.score})::real`,
      masteredCount: sql<number>`count(distinct case
        when ${reviews.state} = 'review'
         and ${reviews.stability} >= ${MASTERY_STABILITY_DAYS}
        then ${reviews.questionId} end)::int`,
    })
    .from(topics)
    .leftJoin(
      questions,
      and(
        eq(questions.topicId, topics.id),
        eq(questions.status, "active"),
        visibleToUser(userId),
      ),
    )
    .leftJoin(
      attempts,
      and(
        eq(attempts.questionId, questions.id),
        eq(attempts.userId, userId),
      ),
    )
    .leftJoin(
      reviews,
      and(eq(reviews.questionId, questions.id), eq(reviews.userId, userId)),
    )
    .where(eq(topics.courseId, courseId))
    .groupBy(topics.id, topics.name, topics.description, topics.orderIndex)
    .orderBy(asc(topics.orderIndex));
}

export interface LevelTopicRow extends TopicSummary {
  courseId: string;
  courseName: string;
  courseShortName: string | null;
  courseOrder: number;
}

/**
 * Every topic in every course at a level, with the same progress aggregates
 * as `topicsForCourse`.
 *
 * One query rather than one per course, because the dashboard has to know how
 * far she is through *all* of them to work out which course is current. A
 * level is at most a few hundred rows, and the alternative — computing "has
 * this course been passed" in SQL — would duplicate the gate's rules outside
 * `computeTopicPath`, where they would drift.
 */
export async function topicsForLevel(
  level: number,
  userId: string,
): Promise<LevelTopicRow[]> {
  return db
    .select({
      id: topics.id,
      name: topics.name,
      description: topics.description,
      courseId: courses.id,
      courseName: courses.name,
      courseShortName: courses.shortName,
      courseOrder: courses.orderIndex,
      questionCount: sql<number>`count(distinct ${questions.id})::int`,
      attemptedCount: sql<number>`count(distinct ${attempts.questionId})::int`,
      averageScore: sql<number | null>`avg(${attempts.score})::real`,
      masteredCount: sql<number>`count(distinct case
        when ${reviews.state} = 'review'
         and ${reviews.stability} >= ${MASTERY_STABILITY_DAYS}
        then ${reviews.questionId} end)::int`,
    })
    .from(topics)
    .innerJoin(courses, eq(topics.courseId, courses.id))
    .innerJoin(phases, eq(courses.phaseId, phases.id))
    .leftJoin(
      questions,
      and(
        eq(questions.topicId, topics.id),
        eq(questions.status, "active"),
        visibleToUser(userId),
      ),
    )
    .leftJoin(
      attempts,
      and(eq(attempts.questionId, questions.id), eq(attempts.userId, userId)),
    )
    .leftJoin(
      reviews,
      and(eq(reviews.questionId, questions.id), eq(reviews.userId, userId)),
    )
    .where(taughtAt(level))
    .groupBy(
      topics.id,
      topics.name,
      topics.description,
      topics.orderIndex,
      courses.id,
      courses.name,
      courses.shortName,
      courses.orderIndex,
    )
    .orderBy(asc(courses.orderIndex), asc(topics.orderIndex));
}

export interface QuizOption {
  id: string;
  label: string;
  text: string;
  isCorrect: boolean;
  rationale: string | null;
}

/**
 * A question as a paper shows it: no answer key, no explanations. Papers
 * (the jump paper, the mock exam) are marked on the server, so the browser
 * never holds the answers.
 */
export interface PaperQuestion {
  id: string;
  type: string;
  stem: string;
  options: { id: string; label: string; text: string }[];
}

export function toPaper(question: QuizQuestion): PaperQuestion {
  return {
    id: question.id,
    type: question.type,
    stem: question.stem,
    options: question.options.map(({ id, label, text }) => ({ id, label, text })),
  };
}

export interface QuizQuestion {
  id: string;
  type: string;
  stem: string;
  explanation: string;
  difficulty: number;
  options: QuizOption[];
}

/**
 * Builds a quiz set for a topic.
 *
 * Unseen questions come first so she is not re-shown the same ten items every
 * session; the remainder is topped up with previously-attempted ones so a
 * small bank still yields a full round.
 */
export async function buildQuizSet(args: {
  topicId: string;
  userId: string;
  limit?: number;
}): Promise<QuizQuestion[]> {
  const { topicId, userId, limit = 10 } = args;

  // Counted via a join rather than a correlated subquery, and ordered by the
  // same expression rather than by its select alias — Postgres will not
  // resolve an alias inside an ORDER BY list built from raw SQL.
  const timesSeen = sql<number>`count(${attempts.id})`;

  const rows = await db
    .select({
      id: questions.id,
      type: questions.type,
      stem: questions.stem,
      explanation: questions.explanation,
      difficulty: questions.difficulty,
    })
    .from(questions)
    .leftJoin(
      attempts,
      and(
        eq(attempts.questionId, questions.id),
        eq(attempts.userId, userId),
      ),
    )
    .where(
      and(
        eq(questions.topicId, topicId),
        eq(questions.status, "active"),
        inArray(questions.type, ["mcq", "true_false"]),
        visibleToUser(userId),
      ),
    )
    .groupBy(questions.id)
    // Unseen first, then varied within each group so repeat rounds differ.
    .orderBy(asc(timesSeen), sql`random()`)
    .limit(limit);

  if (rows.length === 0) return [];

  const options = await db
    .select()
    .from(questionOptions)
    .where(
      inArray(
        questionOptions.questionId,
        rows.map((r) => r.id),
      ),
    )
    .orderBy(asc(questionOptions.orderIndex));

  const byQuestion = new Map<string, QuizOption[]>();
  for (const option of options) {
    const list = byQuestion.get(option.questionId) ?? [];
    list.push({
      id: option.id,
      label: option.label,
      text: option.text,
      isCorrect: option.isCorrect,
      rationale: option.rationale,
    });
    byQuestion.set(option.questionId, list);
  }

  return rows.map((row) => ({
    id: row.id,
    type: row.type,
    stem: row.stem,
    explanation: row.explanation,
    difficulty: row.difficulty,
    options: byQuestion.get(row.id) ?? [],
  }));
}

/** How many active questions exist for a topic, respecting ownership. */
export async function countQuestions(topicId: string, userId: string) {
  const [row] = await db
    .select({ n: sql<number>`count(*)::int` })
    .from(questions)
    .where(
      and(
        eq(questions.topicId, topicId),
        eq(questions.status, "active"),
        inArray(questions.type, ["mcq", "true_false"]),
        visibleToUser(userId),
      ),
    );
  return row?.n ?? 0;
}

/**
 * Cards that are due, across every topic she has ever practised.
 *
 * This is the queue that makes the app a habit rather than a place you visit
 * when you remember to. Ordered by how overdue a card is, so the things
 * closest to being forgotten come back first.
 */
export async function dueReviewQuestions(args: {
  userId: string;
  limit?: number;
  now?: Date;
}): Promise<QuizQuestion[]> {
  const { userId, limit = 20, now = new Date() } = args;

  const rows = await db
    .select({
      id: questions.id,
      type: questions.type,
      stem: questions.stem,
      explanation: questions.explanation,
      difficulty: questions.difficulty,
    })
    .from(reviews)
    .innerJoin(questions, eq(reviews.questionId, questions.id))
    .where(
      and(
        eq(reviews.userId, userId),
        lte(reviews.due, now),
        eq(questions.status, "active"),
        inArray(questions.type, ["mcq", "true_false"]),
        visibleToUser(userId),
      ),
    )
    .orderBy(asc(reviews.due))
    .limit(limit);

  if (rows.length === 0) return [];

  const options = await db
    .select()
    .from(questionOptions)
    .where(
      inArray(
        questionOptions.questionId,
        rows.map((r) => r.id),
      ),
    )
    .orderBy(asc(questionOptions.orderIndex));

  const byQuestion = new Map<string, QuizOption[]>();
  for (const option of options) {
    const list = byQuestion.get(option.questionId) ?? [];
    list.push({
      id: option.id,
      label: option.label,
      text: option.text,
      isCorrect: option.isCorrect,
      rationale: option.rationale,
    });
    byQuestion.set(option.questionId, list);
  }

  return rows.map((row) => ({
    ...row,
    options: byQuestion.get(row.id) ?? [],
  }));
}

/** How many cards are due now, for the dashboard badge. */
export async function dueReviewCount(userId: string, now = new Date()) {
  const [row] = await db
    .select({ n: sql<number>`count(*)::int` })
    .from(reviews)
    .innerJoin(questions, eq(reviews.questionId, questions.id))
    .where(
      and(
        eq(reviews.userId, userId),
        lte(reviews.due, now),
        eq(questions.status, "active"),
        visibleToUser(userId),
      ),
    );
  return row?.n ?? 0;
}

/** Answers recorded today, measured against her daily goal. */
export async function answeredToday(userId: string, since: Date) {
  const [row] = await db
    .select({ n: sql<number>`count(*)::int` })
    .from(attempts)
    .where(and(eq(attempts.userId, userId), gte(attempts.createdAt, since)));
  return row?.n ?? 0;
}

export async function getTopicHeader(topicId: string) {
  const [row] = await db
    .select({
      id: topics.id,
      name: topics.name,
      description: topics.description,
      courseId: courses.id,
      courseName: courses.name,
      phaseName: phases.name,
    })
    .from(topics)
    .innerJoin(courses, eq(topics.courseId, courses.id))
    .innerJoin(phases, eq(courses.phaseId, phases.id))
    .where(eq(topics.id, topicId))
    .limit(1);

  return row ?? null;
}

export async function getCourseHeader(courseId: string) {
  const [row] = await db
    .select({
      id: courses.id,
      name: courses.name,
      description: courses.description,
      phaseName: phases.name,
      exam: phases.exam,
    })
    .from(courses)
    .innerJoin(phases, eq(courses.phaseId, phases.id))
    .where(eq(courses.id, courseId))
    .limit(1);

  return row ?? null;
}
