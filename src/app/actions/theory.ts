"use server";

import { z } from "zod";

import { id, parse, shortText, uuid } from "@/lib/limits";
import { and, asc, desc, eq, isNull, or, sql } from "drizzle-orm";

import { db } from "@/db";
import {
  attempts,
  questions,
  userProfile,
  type GradedCriterion,
  type RubricCriterion,
} from "@/db/schema";
import { AiError } from "@/lib/ai/client";
import { loadTopicContext } from "@/lib/ai/curriculum-context";
import {
  gradeTheoryAnswer,
  generateTheoryQuestions,
} from "@/lib/ai/grade-theory";
import { MODEL } from "@/lib/ai/client";
import { topicAccess } from "@/lib/learning/access";
import { requireUser } from "@/lib/session";
import { recordActivity } from "@/lib/srs/streak";

/** Server actions for short-answer and essay practice. */

export interface TheoryQuestion {
  id: string;
  stem: string;
  type: string;
  totalMarks: number;
}

/**
 * Returns a theory question for the topic, generating a set on first use.
 * Prefers one she has not attempted, so repeat sessions are not repeats.
 */
export async function nextTheoryQuestion(input: {
  topicId: string;
  type?: "saq" | "essay";
}): Promise<
  { ok: true; question: TheoryQuestion } | { ok: false; error: string }
> {
  const user = await requireUser();
  input = parse(z.object({ topicId: id, type: z.enum(["saq", "essay"]).optional() }), input);
  const type = input.type ?? "saq";

  const access = await topicAccess(input.topicId, user.id);
  if (!access) return { ok: false, error: "Unknown topic" };
  if (!access.allowed) {
    return {
      ok: false,
      error: "That topic is still locked — finish the ones before it first.",
    };
  }

  const existing = await findUnattempted(input.topicId, user.id, type);
  if (existing) return { ok: true, question: existing };

  const context = await loadTopicContext(input.topicId);
  if (!context) return { ok: false, error: "Unknown topic" };

  const stems = await db
    .select({ stem: questions.stem })
    .from(questions)
    .where(
      and(eq(questions.topicId, input.topicId), eq(questions.type, type)),
    )
    .orderBy(desc(questions.createdAt))
    .limit(20);

  try {
    const generated = await generateTheoryQuestions({
      userId: user.id,
      context,
      type,
      count: 4,
      existingStems: stems.map((s) => s.stem),
    });

    if (generated.length === 0) {
      return { ok: false, error: "Could not write usable questions. Try again." };
    }

    await db.insert(questions).values(
      generated.map((question) => ({
        topicId: context.topicId,
        objectiveId: context.objectives[question.objectiveIndex]?.id ?? null,
        type,
        source: "generated" as const,
        stem: question.stem,
        explanation: question.explanation,
        modelAnswer: question.modelAnswer,
        rubric: question.rubric,
        difficulty: question.difficulty,
        generatedByModel: MODEL,
      })),
    );
  } catch (error) {
    if (error instanceof AiError) {
      return { ok: false, error: error.message };
    }
    throw error;
  }

  const fresh = await findUnattempted(input.topicId, user.id, type);
  return fresh
    ? { ok: true, question: fresh }
    : { ok: false, error: "No questions available for this topic yet." };
}

async function findUnattempted(
  topicId: string,
  userId: string,
  type: "saq" | "essay",
): Promise<TheoryQuestion | null> {
  // Joined and grouped rather than a correlated subquery — see the note in
  // buildQuizSet; ordering by a select alias fails on Postgres here.
  const timesSeen = sql<number>`count(${attempts.id})`;

  const [row] = await db
    .select({
      id: questions.id,
      stem: questions.stem,
      type: questions.type,
      rubric: questions.rubric,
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
        eq(questions.type, type),
        eq(questions.status, "active"),
        or(
          isNull(questions.ownerUserId),
          eq(questions.ownerUserId, userId),
        ),
      ),
    )
    .groupBy(questions.id)
    .orderBy(asc(timesSeen), sql`random()`)
    .limit(1);

  if (!row) return null;

  const rubric = (row.rubric ?? []) as RubricCriterion[];
  return {
    id: row.id,
    stem: row.stem,
    type: row.type,
    totalMarks: rubric.reduce((sum, c) => sum + c.marks, 0),
  };
}

export interface TheoryFeedback {
  ok: true;
  score: number;
  awardedMarks: number;
  totalMarks: number;
  criteria: GradedCriterion[];
  overall: string;
  missed: string[];
  errors: string[];
  modelAnswer: string;
}

/** Marks a written answer and records the attempt. */
export async function submitTheoryAnswer(input: {
  questionId: string;
  answer: string;
}): Promise<TheoryFeedback | { ok: false; error: string }> {
  const user = await requireUser();
  input = parse(z.object({ questionId: uuid, answer: shortText(6_000) }), input);

  const answer = input.answer.trim();
  if (answer.length < 10) {
    return { ok: false, error: "Write a fuller answer before submitting." };
  }

  const [question] = await db
    .select()
    .from(questions)
    .where(eq(questions.id, input.questionId))
    .limit(1);

  if (!question) return { ok: false, error: "Question not found" };
  if (question.ownerUserId && question.ownerUserId !== user.id) {
    return { ok: false, error: "Question not found" };
  }
  if (!question.modelAnswer || !question.rubric) {
    return { ok: false, error: "This question has no marking scheme." };
  }

  const context = await loadTopicContext(question.topicId);
  if (!context) return { ok: false, error: "Unknown topic" };

  let grade;
  try {
    grade = await gradeTheoryAnswer({
      userId: user.id,
      context,
      stem: question.stem,
      modelAnswer: question.modelAnswer,
      rubric: question.rubric,
      studentAnswer: answer,
    });
  } catch (error) {
    if (error instanceof AiError) {
      return { ok: false, error: error.message };
    }
    throw error;
  }

  const [profile] = await db
    .select({ timezone: userProfile.timezone })
    .from(userProfile)
    .where(eq(userProfile.userId, user.id))
    .limit(1);

  await db.transaction(async (tx) => {
    await tx.insert(attempts).values({
      userId: user.id,
      questionId: question.id,
      topicId: question.topicId,
      responseText: answer,
      score: grade.score,
      feedback: grade.criteria,
    });

    await recordActivity(tx, user.id, profile?.timezone ?? "Africa/Lagos");
  });

  return {
    ok: true,
    score: grade.score,
    awardedMarks: grade.awardedMarks,
    totalMarks: grade.totalMarks,
    criteria: grade.criteria,
    overall: grade.overall,
    missed: grade.missed,
    errors: grade.errors,
    modelAnswer: question.modelAnswer,
  };
}
