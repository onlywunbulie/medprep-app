"use server";

import { revalidatePath } from "next/cache";
import { and, eq, inArray, isNull, or } from "drizzle-orm";
import { z } from "zod";

import { db } from "@/db";
import { courseChallenges, questionOptions, questions, topics } from "@/db/schema";
import { id, parse, uuid } from "@/lib/limits";
import { computeTopicPath } from "@/lib/learning/path";
import { CHALLENGE_LENGTH, CHALLENGE_MINIMUM, CHALLENGE_PASS } from "@/lib/quiz/challenge-config";
import { topicsForCourse } from "@/lib/quiz/queries";
import { requireUser } from "@/lib/session";

/**
 * Marks a jump paper and records the outcome.
 *
 * Marked here, from the options she chose: the paper is sent to the browser
 * without its answers, and this is the one action that unlocks a whole
 * course, so no score is taken from the client. Only questions from this
 * course count, and a paper shorter than the minimum is refused.
 */
export async function submitChallenge(input: {
  courseId: string;
  /** Question id → chosen option id. */
  answers: Record<string, string>;
}) {
  const user = await requireUser();
  input = parse(
    z.object({
      courseId: id,
      answers: z.record(uuid, uuid).refine((a) => Object.keys(a).length <= CHALLENGE_LENGTH),
    }),
    input,
  );

  const questionIds = Object.keys(input.answers);
  const valid = questionIds.length
    ? await db
        .select({ id: questions.id })
        .from(questions)
        .innerJoin(topics, eq(questions.topicId, topics.id))
        .where(
          and(
            inArray(questions.id, questionIds),
            eq(topics.courseId, input.courseId),
            eq(questions.status, "active"),
            or(isNull(questions.ownerUserId), eq(questions.ownerUserId, user.id)),
          ),
        )
    : [];
  if (valid.length < CHALLENGE_MINIMUM) {
    return { ok: false as const, passed: false, score: 0, skipped: [] as string[] };
  }

  const right = await db
    .select({ questionId: questionOptions.questionId, optionId: questionOptions.id })
    .from(questionOptions)
    .where(
      and(
        inArray(questionOptions.questionId, valid.map((q) => q.id)),
        eq(questionOptions.isCorrect, true),
      ),
    );
  const correct = right.filter((o) => input.answers[o.questionId] === o.optionId).length;

  const score = correct / valid.length;
  const passed = score >= CHALLENGE_PASS;

  await db
    .insert(courseChallenges)
    .values({
      userId: user.id,
      courseId: input.courseId,
      score,
      questionCount: valid.length,
      passedAt: passed ? new Date() : null,
    })
    .onConflictDoUpdate({
      target: [courseChallenges.userId, courseChallenges.courseId],
      set: {
        score,
        questionCount: valid.length,
        // A failed re-sit must not erase a pass she already holds.
        ...(passed ? { passedAt: new Date() } : {}),
        attemptedAt: new Date(),
      },
    });

  // The topics the pass lets her skip, for the jump-paper moment.
  let skipped: string[] = [];
  if (passed) {
    const topics = await topicsForCourse(input.courseId, user.id);
    const path = computeTopicPath(topics);
    skipped = topics
      .map((t, i) => ({ name: `Topic ${i + 1}: ${t.name}`, status: path.get(t.id)?.status }))
      .filter((t) => t.status !== "passed" && t.status !== "mastered")
      .map((t) => t.name);
  }

  revalidatePath("/learn");
  return { ok: true as const, passed, score, skipped };
}
