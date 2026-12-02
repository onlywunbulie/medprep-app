"use server";

import { z } from "zod";

import { id, parse, questionCount, shortText, uuid } from "@/lib/limits";
import { revalidatePath } from "next/cache";
import { and, count, countDistinct, eq, inArray, min } from "drizzle-orm";

import { db } from "@/db";
import {
  attempts,
  lessonProgress,
  questionFlags,
  questionOptions,
  questions,
  reviews,
  userProfile,
} from "@/db/schema";
import { explainDeeper } from "@/lib/ai/explain";
import { generateQuestions } from "@/lib/ai/generate-questions";
import { AiError } from "@/lib/ai/client";
import { topicAccess } from "@/lib/learning/access";
import { computeTopicPath } from "@/lib/learning/path";
import { requireUser } from "@/lib/session";
import {
  countQuestions,
  getTopicHeader,
  topicsForCourse,
} from "@/lib/quiz/queries";
import { gradeFromOutcome, newCardFields, schedule } from "@/lib/srs";
import { recordActivity } from "@/lib/srs/streak";

/**
 * Server actions for the quiz runner.
 *
 * Everything here re-derives the user from the session — an action is a public
 * HTTP endpoint, so a userId passed from the client would be forgeable.
 */

export interface SubmitAnswerResult {
  correct: boolean;
  correctOptionId: string;
  explanation: string;
  streak: { current: number; freezeUsed: boolean };
}

/**
 * Records an answer, advances the spaced-repetition schedule, and updates the
 * streak — in one transaction, so a crash cannot leave her credited with a
 * review that was never stored.
 */
export async function submitAnswer(input: {
  questionId: string;
  selectedOptionId: string;
  latencyMs: number | null;
}): Promise<SubmitAnswerResult> {
  const user = await requireUser();
  input = parse(z.object({ questionId: uuid, selectedOptionId: uuid, latencyMs: z.number().int().min(0).max(86_400_000).nullable() }), input);

  const [question] = await db
    .select({ id: questions.id, topicId: questions.topicId, explanation: questions.explanation, ownerUserId: questions.ownerUserId })
    .from(questions)
    .where(eq(questions.id, input.questionId))
    .limit(1);

  if (!question) throw new Error("Question not found");
  // A question generated from someone else's slides is not hers to answer.
  if (question.ownerUserId && question.ownerUserId !== user.id) {
    throw new Error("Question not found");
  }

  const options = await db
    .select()
    .from(questionOptions)
    .where(eq(questionOptions.questionId, input.questionId));

  const correctOption = options.find((o) => o.isCorrect);
  if (!correctOption) throw new Error("Question has no correct option");

  const selected = options.find((o) => o.id === input.selectedOptionId);
  if (!selected) throw new Error("Invalid option for this question");

  const correct = selected.isCorrect;
  const grade = gradeFromOutcome(correct, input.latencyMs);

  const [profile] = await db
    .select({ timezone: userProfile.timezone })
    .from(userProfile)
    .where(eq(userProfile.userId, user.id))
    .limit(1);
  const timezone = profile?.timezone ?? "Africa/Lagos";

  const streak = await db.transaction(async (tx) => {
    await tx.insert(attempts).values({
      userId: user.id,
      questionId: question.id,
      topicId: question.topicId,
      selectedOptionId: selected.id,
      score: correct ? 1 : 0,
      grade,
      latencyMs: input.latencyMs,
    });

    const [existing] = await tx
      .select()
      .from(reviews)
      .where(
        and(eq(reviews.userId, user.id), eq(reviews.questionId, question.id)),
      )
      .limit(1);

    const card = schedule(existing ?? null, grade);

    await tx
      .insert(reviews)
      .values({
        userId: user.id,
        questionId: question.id,
        ...newCardFields(),
        ...card,
        updatedAt: new Date(),
      })
      .onConflictDoUpdate({
        target: [reviews.userId, reviews.questionId],
        set: { ...card, updatedAt: new Date() },
      });

    return recordActivity(tx, user.id, timezone);
  });

  return {
    correct,
    correctOptionId: correctOption.id,
    explanation: question.explanation,
    streak: { current: streak.current, freezeUsed: streak.freezeUsed },
  };
}

/**
 * Flags a question as wrong or unclear.
 *
 * This exists from the first milestone rather than being retrofitted: the bank
 * is model-generated, and a confidently wrong explanation in a medical app is
 * the failure mode that matters most. Three flags retire the question from
 * circulation pending review.
 */
export async function flagQuestion(input: {
  questionId: string;
  reason: string;
  note?: string;
}) {
  const user = await requireUser();
  input = parse(z.object({ questionId: uuid, reason: shortText(50), note: shortText(500).optional() }), input);

  // One flag per account per question: repeating it changes nothing, so a
  // single person (or the shared account) cannot pull a question alone.
  const [already] = await db
    .select({ id: questionFlags.id })
    .from(questionFlags)
    .where(and(eq(questionFlags.questionId, input.questionId), eq(questionFlags.userId, user.id)))
    .limit(1);
  if (already) return { ok: true };

  await db
    .insert(questionFlags)
    .values({
      questionId: input.questionId,
      userId: user.id,
      reason: input.reason,
      note: input.note ?? null,
    });

  const [row] = await db
    .select({ n: countDistinct(questionFlags.userId) })
    .from(questionFlags)
    .where(eq(questionFlags.questionId, input.questionId));

  // Three different people complaining is enough signal to pull it from
  // rotation while it is reviewed, rather than keep teaching something wrong.
  if (row.n >= 3) {
    await db
      .update(questions)
      .set({ status: "flagged" })
      .where(eq(questions.id, input.questionId));
  }

  return { ok: true };
}

/**
 * What happens after a round: did the topic pass, and what is next.
 *
 * Read after the round rather than computed from its score, because passing
 * is a property of everything she has ever answered on the topic, not of the
 * ten questions just seen. Answers are already saved one at a time, so the
 * database is current by the time this runs.
 */
export async function roundOutcome(input: { topicId: string }) {
  const user = await requireUser();
  input = parse(z.object({ topicId: id }), input);

  const topic = await getTopicHeader(input.topicId);
  if (!topic) return { passed: false, mastered: false, next: null, course: null };

  const siblings = await topicsForCourse(topic.courseId, user.id);
  const path = computeTopicPath(siblings);
  const status = path.get(input.topicId)?.status;

  const index = siblings.findIndex((sibling) => sibling.id === input.topicId);
  const next = index >= 0 ? siblings[index + 1] : undefined;

  // Every topic in the course passed: the "course finished" moment, with the
  // numbers it counts up.
  const done = (id: string) => {
    const s = path.get(id)?.status;
    return s === "passed" || s === "mastered";
  };
  let course = null;
  if (siblings.length > 0 && siblings.every((t) => done(t.id))) {
    const ids = siblings.map((t) => t.id);
    const [lessons] = await db
      .select({ n: count(), first: min(lessonProgress.completedAt) })
      .from(lessonProgress)
      .where(and(eq(lessonProgress.userId, user.id), inArray(lessonProgress.topicId, ids)));
    const [answers] = await db
      .select({ first: min(attempts.createdAt) })
      .from(attempts)
      .where(and(eq(attempts.userId, user.id), inArray(attempts.topicId, ids)));
    const starts = [lessons?.first, answers?.first].filter(Boolean) as Date[];
    const began = starts.length ? Math.min(...starts.map((d) => d.getTime())) : Date.now();
    course = {
      name: topic.courseName,
      topics: siblings.length,
      lessons: lessons?.n ?? 0,
      days: Math.max(1, Math.ceil((Date.now() - began) / 86_400_000)),
    };
  }

  return {
    passed: status === "passed" || status === "mastered",
    mastered: status === "mastered",
    next: next ? { id: next.id, name: next.name, number: index + 2 } : null,
    course,
  };
}

/** On-demand deeper explanation for a question she is still stuck on. */
export async function requestExplanation(input: {
  questionId: string;
  selectedOptionId?: string | null;
  studentQuestion?: string;
}) {
  const user = await requireUser();
  input = parse(z.object({ questionId: uuid, selectedOptionId: uuid.nullable().optional(), studentQuestion: shortText(1_000).optional() }), input);

  try {
    return {
      ok: true as const,
      ...(await explainDeeper({ ...input, userId: user.id })),
    };
  } catch (error) {
    if (error instanceof AiError) {
      return { ok: false as const, error: error.message };
    }
    throw error;
  }
}

/**
 * Tops up a topic's question bank on demand.
 *
 * The bank starts empty — questions are generated the first time a topic is
 * opened, then reused. Returns how many now exist so the caller can tell her
 * why the round is short rather than showing an empty screen.
 */
export async function ensureQuestions(input: {
  topicId: string;
  minimum?: number;
}) {
  const user = await requireUser();
  input = parse(z.object({ topicId: id, minimum: questionCount.optional() }), input);
  const minimum = input.minimum ?? 10;

  // Gated here as well as on the page. The page check governs navigation; this
  // one governs spending, and a server action is callable directly with any
  // topic id regardless of what the UI chose to render.
  const access = await topicAccess(input.topicId, user.id);
  if (!access) return { ok: false as const, count: 0, error: "Unknown topic" };
  if (!access.allowed) {
    return {
      ok: false as const,
      count: 0,
      error: "That topic is still locked — finish the ones before it first.",
    };
  }

  const existing = await countQuestions(input.topicId, user.id);
  if (existing >= minimum) return { ok: true as const, count: existing };

  try {
    await generateQuestions({
      userId: user.id,
      topicId: input.topicId,
      type: "mcq",
      count: Math.max(minimum - existing, 5),
    });
  } catch (error) {
    if (error instanceof AiError) {
      return { ok: false as const, count: existing, error: error.message };
    }
    throw error;
  }

  const count = await countQuestions(input.topicId, user.id);
  revalidatePath(`/quiz/${input.topicId}`);
  return { ok: true as const, count };
}

/**
 * Writes a fresh batch of questions for a topic she has already practised.
 *
 * Unlike `ensureQuestions` this always spends, so it stays behind an explicit
 * request rather than firing on load. New questions are added to the bank
 * rather than replacing it — the old ones carry her review history, and
 * `buildQuizSet` shows unseen questions first, so the new batch is what she
 * gets next anyway.
 */
export async function regenerateQuestions(input: {
  topicId: string;
  count?: number;
}) {
  const user = await requireUser();
  input = parse(z.object({ topicId: id, count: questionCount.optional() }), input);

  const access = await topicAccess(input.topicId, user.id);
  if (!access) return { ok: false as const, error: "Unknown topic" };
  if (!access.allowed) {
    return {
      ok: false as const,
      error: "That topic is still locked — finish the ones before it first.",
    };
  }

  try {
    // Private to her, like questions from her own slides: one person asking
    // for more must not grow the bank every other student is drawn from.
    await generateQuestions({
      userId: user.id,
      topicId: input.topicId,
      type: "mcq",
      count: input.count ?? 10,
      ownerUserId: user.id,
    });
  } catch (error) {
    if (error instanceof AiError) {
      return { ok: false as const, error: error.message };
    }
    throw error;
  }

  revalidatePath(`/quiz/${input.topicId}`);
  return { ok: true as const };
}

/** Changes the student's year, which changes which courses she is offered. */
export async function setLevel(level: number) {
  const user = await requireUser();

  if (![100, 200, 300, 400, 500, 600].includes(level)) {
    throw new Error(`Invalid level: ${level}`);
  }

  await db
    .update(userProfile)
    .set({ level, updatedAt: new Date() })
    .where(eq(userProfile.userId, user.id));

  revalidatePath("/learn");
  return { ok: true };
}

/**
 * Sets how many answers a day count as keeping the streak alive.
 *
 * Currently has no UI: the daily-goal banner was replaced by the roadmap
 * header, which says what to do rather than how much. Kept because the column
 * is still populated and a settings screen is the obvious home for it — but
 * nothing calls this today, so treat it as unexercised.
 */
export async function setDailyGoal(dailyGoal: number) {
  const user = await requireUser();

  if (!Number.isInteger(dailyGoal) || dailyGoal < 1 || dailyGoal > 200) {
    throw new Error(`Invalid daily goal: ${dailyGoal}`);
  }

  await db
    .update(userProfile)
    .set({ dailyGoal, updatedAt: new Date() })
    .where(eq(userProfile.userId, user.id));

  revalidatePath("/learn");
  return { ok: true };
}
