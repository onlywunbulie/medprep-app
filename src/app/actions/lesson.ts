"use server";

import { z } from "zod";

import { id, parse, shortText, uuid } from "@/lib/limits";
import { revalidatePath } from "next/cache";
import { and, count, eq } from "drizzle-orm";

import { db } from "@/db";
import {
  lessonCardFlags,
  lessonCards,
  lessonProgress,
  userProfile,
} from "@/db/schema";
import { AiError } from "@/lib/ai/client";
import { generateLesson } from "@/lib/ai/generate-lesson";
import { topicAccess } from "@/lib/learning/access";
import { hasLesson } from "@/lib/lesson/queries";
import { getTopicHeader, topicsForCourse } from "@/lib/quiz/queries";
import { requireUser } from "@/lib/session";
import { recordActivity } from "@/lib/srs/streak";

/** Flags at which a card is hidden from everyone. */
const RETIRE_AT = 3;

/**
 * Writes a topic's lesson if it does not have one yet.
 *
 * Same shape as `ensureQuestions`: generated once, then shared by everyone, so
 * the cost is per topic rather than per student. Gated on the roadmap for the
 * same reason — an ungated action spends money outside the progression.
 */
export async function ensureLesson(input: { topicId: string }) {
  const user = await requireUser();
  input = parse(z.object({ topicId: id }), input);

  const access = await topicAccess(input.topicId, user.id);
  if (!access) return { ok: false as const, error: "Unknown topic" };
  if (!access.allowed) {
    return {
      ok: false as const,
      error: "That topic is still locked — finish the ones before it first.",
    };
  }

  if (await hasLesson(input.topicId)) return { ok: true as const };

  try {
    await generateLesson({ userId: user.id, topicId: input.topicId });
  } catch (error) {
    if (error instanceof AiError) {
      return { ok: false as const, error: error.message };
    }
    throw error;
  }

  revalidatePath(`/lesson/${input.topicId}`);
  return { ok: true as const };
}

/**
 * Writes the *next* topic's lesson while she is working through this one.
 *
 * Pre-generation via `scripts/generate-lessons.ts` covers everything written
 * ahead of time; this covers the rest. Strict gating means the next topic is
 * never ambiguous, so by the time she reaches it the lesson is already there
 * and the node opens instantly.
 *
 * Deliberately fire-and-forget from the caller's point of view: it must never
 * make her wait, and a failure here costs nothing — the on-demand path still
 * runs when she arrives.
 */
export async function warmNextTopic(input: { topicId: string }) {
  const user = await requireUser();
  input = parse(z.object({ topicId: id }), input);

  // Only from a topic she can actually open: that keeps pre-writing to the
  // one topic just past where she is, not any topic anyone names.
  const access = await topicAccess(input.topicId, user.id);
  if (!access?.allowed) return { ok: false as const };

  const topic = await getTopicHeader(input.topicId);
  if (!topic) return { ok: false as const };

  const siblings = await topicsForCourse(topic.courseId, user.id);
  const index = siblings.findIndex((s) => s.id === input.topicId);
  const next = index >= 0 ? siblings[index + 1] : undefined;
  if (!next) return { ok: false as const };

  if (await hasLesson(next.id)) return { ok: true as const };

  try {
    await generateLesson({ userId: user.id, topicId: next.id });
    return { ok: true as const };
  } catch {
    // Silent by design. She is mid-lesson on a different topic and there is
    // nothing useful to tell her; the on-demand loader will try again when
    // she actually gets there.
    return { ok: false as const };
  }
}

/**
 * Records that she has worked through one objective's lesson.
 *
 * This is what advances the path: the node turns green and the next one
 * opens. Idempotent, because finishing a lesson she has already done — which
 * the "Read it again" button invites — must not be an error.
 */
export async function completeObjective(input: {
  topicId: string;
  objectiveIndex: number;
}) {
  const user = await requireUser();
  input = parse(z.object({ topicId: id, objectiveIndex: z.number().int().min(0).max(500) }), input);

  const access = await topicAccess(input.topicId, user.id);
  if (!access?.allowed) return { ok: false as const };

  await db
    .insert(lessonProgress)
    .values({
      userId: user.id,
      topicId: input.topicId,
      objectiveIndex: input.objectiveIndex,
    })
    .onConflictDoNothing();

  // Reading a lesson is studying, and should keep the streak alive on a day
  // when she has no questions due.
  const [profile] = await db
    .select({ timezone: userProfile.timezone })
    .from(userProfile)
    .where(eq(userProfile.userId, user.id))
    .limit(1);

  await recordActivity(db, user.id, profile?.timezone ?? "Africa/Lagos");

  revalidatePath("/learn");
  return { ok: true as const };
}

/**
 * Reports a card as wrong or unclear.
 *
 * The correction loop matters more here than on questions. A wrong question is
 * caught by its own answer key; wrong teaching is simply absorbed. Three
 * independent reports retire a card rather than one, so a single student who
 * disagrees cannot delete content for everyone.
 */
export async function flagLessonCard(input: {
  cardId: string;
  reason?: string;
}) {
  const user = await requireUser();
  input = parse(z.object({ cardId: uuid, reason: shortText(500).optional() }), input);

  await db
    .insert(lessonCardFlags)
    .values({
      cardId: input.cardId,
      userId: user.id,
      reason: input.reason?.slice(0, 500) ?? null,
    })
    .onConflictDoNothing();

  const [tally] = await db
    .select({ n: count() })
    .from(lessonCardFlags)
    .where(eq(lessonCardFlags.cardId, input.cardId));

  if ((tally?.n ?? 0) >= RETIRE_AT) {
    await db
      .update(lessonCards)
      .set({ status: "retired" })
      .where(eq(lessonCards.id, input.cardId));
  } else {
    await db
      .update(lessonCards)
      .set({ status: "flagged" })
      .where(
        and(eq(lessonCards.id, input.cardId), eq(lessonCards.status, "active")),
      );
  }

  return { ok: true as const };
}
