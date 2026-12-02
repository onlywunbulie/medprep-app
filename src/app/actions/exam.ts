"use server";

import { z } from "zod";

import { parse, uuid } from "@/lib/limits";
import { revalidatePath } from "next/cache";
import { and, eq, inArray, isNull } from "drizzle-orm";

import { db } from "@/db";
import {
  examComponents,
  examSessions,
  questionOptions,
  questions,
  userProfile,
  type ComponentDetail,
} from "@/db/schema";
import { type ComponentKind } from "@/lib/exam/config";
import { aggregateScore, currentExam } from "@/lib/exam/queries";
import { requireUser } from "@/lib/session";

/**
 * Starts a mock exam, or returns the one already in progress.
 *
 * Only one at a time, deliberately. Two open sittings would let her cherry-pick
 * the better mark from each paper, which defeats the point of practising an
 * aggregate she cannot game.
 */
export async function startExam() {
  const user = await requireUser();

  const existing = await currentExam(user.id);
  if (existing) return { ok: true as const, sessionId: existing.sessionId };

  const [profile] = await db
    .select({ level: userProfile.level })
    .from(userProfile)
    .where(eq(userProfile.userId, user.id))
    .limit(1);

  const [session] = await db
    .insert(examSessions)
    .values({ userId: user.id, level: profile?.level ?? 500 })
    .returning();

  revalidatePath("/exam");
  return { ok: true as const, sessionId: session.id };
}

const FinishInput = z.object({
  sessionId: uuid,
  kind: z.enum(["mcq", "theory", "practical", "viva"]),
  /** Theory, practical and viva: the mark their grader gave. Ignored for MCQ. */
  score: z.number().min(0).max(1).optional(),
  detail: z
    .custom<ComponentDetail>((v) => JSON.stringify(v ?? null).length <= 100_000)
    .optional(),
  /** MCQ: question id → chosen option id. Marked here, never by the browser. */
  answers: z.record(uuid, uuid).refine((a) => Object.keys(a).length <= 200).optional(),
  timedOut: z.boolean().optional(),
});

/** Marks the MCQ paper against the questions saved when it opened. */
async function markMcq(sessionId: string, answers: Record<string, string>, timedOut: boolean) {
  const [row] = await db
    .select({ detail: examComponents.detail })
    .from(examComponents)
    .where(and(eq(examComponents.sessionId, sessionId), eq(examComponents.kind, "mcq")))
    .limit(1);
  const paper = row?.detail?.paper ?? [];
  if (paper.length === 0) return null;

  const [stems, options] = await Promise.all([
    db.select({ id: questions.id, stem: questions.stem }).from(questions).where(inArray(questions.id, paper)),
    db
      .select({ id: questionOptions.id, questionId: questionOptions.questionId, text: questionOptions.text, isCorrect: questionOptions.isCorrect })
      .from(questionOptions)
      .where(inArray(questionOptions.questionId, paper)),
  ]);
  const stemOf = new Map(stems.map((s) => [s.id, s.stem]));

  const items = paper.map((questionId) => {
    // Only an option that belongs to this question counts.
    const chosen = options.find((o) => o.id === answers[questionId] && o.questionId === questionId);
    return {
      prompt: stemOf.get(questionId) ?? "",
      answer: chosen?.text ?? "(not answered)",
      score: chosen?.isCorrect ? 1 : 0,
    };
  });
  const correct = items.filter((item) => item.score === 1).length;
  return { score: correct / paper.length, detail: { items, timedOut, paper } satisfies ComponentDetail };
}

/**
 * Marks a paper and, if it was the last one, decides the exam.
 *
 * The MCQ paper is marked here, from her chosen options, against the paper
 * saved when it opened; the browser never has the answers. Theory, practical
 * and viva arrive with the mark their grader gave. A paper already handed in
 * cannot be handed in again.
 */
export async function finishComponent(input: z.input<typeof FinishInput>) {
  const user = await requireUser();
  const parsed = parse(FinishInput, input);

  const [session] = await db
    .select()
    .from(examSessions)
    .where(
      and(
        eq(examSessions.id, parsed.sessionId),
        eq(examSessions.userId, user.id),
      ),
    )
    .limit(1);

  if (!session) return { ok: false as const, error: "Exam not found" };

  let score: number;
  let detail: ComponentDetail;
  if (parsed.kind === "mcq") {
    const marked = await markMcq(parsed.sessionId, parsed.answers ?? {}, parsed.timedOut ?? false);
    if (!marked) return { ok: false as const, error: "This paper was never opened" };
    ({ score, detail } = marked);
  } else {
    score = parsed.score ?? 0;
    detail = parsed.detail ?? { items: [] };
  }

  // Only a paper still open can be handed in, so a mark cannot be replaced.
  const updated = await db
    .update(examComponents)
    .set({ score, detail, completedAt: new Date() })
    .where(
      and(
        eq(examComponents.sessionId, parsed.sessionId),
        eq(examComponents.kind, parsed.kind as ComponentKind),
        isNull(examComponents.completedAt),
      ),
    )
    .returning({ id: examComponents.id });
  if (updated.length === 0) {
    return { ok: false as const, error: "You have already handed this paper in" };
  }

  // Re-read rather than reason about what was just written: the aggregate is
  // the thing the pass depends on, and it should come from the database.
  const state = await currentExam(user.id);
  const aggregate = state ? aggregateScore(state.components) : null;

  if (aggregate !== null) {
    await db
      .update(examSessions)
      .set({
        score: aggregate,
        status: "completed",
        completedAt: new Date(),
      })
      .where(eq(examSessions.id, parsed.sessionId));
  }

  revalidatePath("/exam");
  return { ok: true as const, score, aggregate };
}

/** Abandons a sitting so a fresh one can be started. */
export async function abandonExam(input: { sessionId: string }) {
  const user = await requireUser();
  input = parse(z.object({ sessionId: uuid }), input);

  await db
    .update(examSessions)
    .set({ status: "abandoned", completedAt: new Date() })
    .where(
      and(
        eq(examSessions.id, input.sessionId),
        eq(examSessions.userId, user.id),
      ),
    );

  revalidatePath("/exam");
  return { ok: true as const };
}
