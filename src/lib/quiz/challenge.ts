import { and, desc, eq, inArray, isNull, or, sql } from "drizzle-orm";

import { db } from "@/db";
import {
  courseChallenges,
  questionOptions,
  questions,
  topics,
} from "@/db/schema";
import type { QuizQuestion } from "@/lib/quiz/queries";
import { CHALLENGE_LENGTH } from "@/lib/quiz/challenge-config";

export {
  CHALLENGE_LENGTH,
  CHALLENGE_MINIMUM,
  CHALLENGE_PASS,
} from "@/lib/quiz/challenge-config";

/**
 * The jump-ahead paper: sit one exam on a whole course and skip it.
 *
 * Deliberately harder than the quiz at the end of a topic. That one asks
 * "did the lesson land"; this one asks "do you already know this course well
 * enough that working through it would waste your time" — a much stronger
 * claim, so it takes more questions, favours the difficult ones, and needs a
 * higher mark.
 */


function visibleToUser(userId: string) {
  return or(isNull(questions.ownerUserId), eq(questions.ownerUserId, userId));
}

/** How many questions a course could supply for a jump paper. */
export async function challengeBankSize(
  courseId: string,
  userId: string,
): Promise<number> {
  const [row] = await db
    .select({ n: sql<number>`count(*)::int` })
    .from(questions)
    .innerJoin(topics, eq(questions.topicId, topics.id))
    .where(
      and(
        eq(topics.courseId, courseId),
        eq(questions.status, "active"),
        inArray(questions.type, ["mcq", "true_false"]),
        visibleToUser(userId),
      ),
    );

  return row?.n ?? 0;
}

/**
 * Builds the paper: the hardest questions the course can offer, spread across
 * its topics rather than clustered in the two she happens to have practised.
 */
export async function buildChallengeSet(args: {
  courseId: string;
  userId: string;
  limit?: number;
}): Promise<QuizQuestion[]> {
  const { courseId, userId, limit = CHALLENGE_LENGTH } = args;

  // Ranked within each topic so no single topic can fill the paper, then the
  // hardest taken across the course. A jump paper that happened to be twenty
  // questions on malaria would prove nothing about the course.
  const ranked = db
    .select({
      id: questions.id,
      type: questions.type,
      stem: questions.stem,
      explanation: questions.explanation,
      difficulty: questions.difficulty,
      rank: sql<number>`row_number() over (
        partition by ${questions.topicId}
        order by ${questions.difficulty} desc, random()
      )`.as("rank"),
    })
    .from(questions)
    .innerJoin(topics, eq(questions.topicId, topics.id))
    .where(
      and(
        eq(topics.courseId, courseId),
        eq(questions.status, "active"),
        inArray(questions.type, ["mcq", "true_false"]),
        visibleToUser(userId),
      ),
    )
    .as("ranked");

  const rows = await db
    .select({
      id: ranked.id,
      type: ranked.type,
      stem: ranked.stem,
      explanation: ranked.explanation,
      difficulty: ranked.difficulty,
    })
    .from(ranked)
    .orderBy(sql`${ranked.rank} asc`, desc(ranked.difficulty))
    .limit(limit);

  if (rows.length === 0) return [];

  const options = await db
    .select()
    .from(questionOptions)
    .where(
      inArray(
        questionOptions.questionId,
        rows.map((row) => row.id),
      ),
    )
    .orderBy(questionOptions.orderIndex);

  const byQuestion = new Map<string, QuizQuestion["options"]>();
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

/** Courses this student has cleared by examination rather than by working through. */
export async function challengedCourses(userId: string): Promise<Set<string>> {
  const rows = await db
    .select({ courseId: courseChallenges.courseId })
    .from(courseChallenges)
    .where(
      and(
        eq(courseChallenges.userId, userId),
        sql`${courseChallenges.passedAt} is not null`,
      ),
    );

  return new Set(rows.map((row) => row.courseId));
}
