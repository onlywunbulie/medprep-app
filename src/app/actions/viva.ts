"use server";

import { z } from "zod";

import { id, parse, shortText, uuid } from "@/lib/limits";
import { and, eq } from "drizzle-orm";

import { db } from "@/db";
import { userProfile, vivaSessions, type VivaTurn } from "@/db/schema";
import { AiError } from "@/lib/ai/client";
import { loadTopicContext } from "@/lib/ai/curriculum-context";
import { continueViva, openViva, type VivaExchange } from "@/lib/ai/viva";
import { topicAccess } from "@/lib/learning/access";
import { requireUser } from "@/lib/session";
import { recordActivity } from "@/lib/srs/streak";

/**
 * Server actions for the viva.
 *
 * The transcript is the source of truth and lives in the database, not in
 * client state — a viva can run for ten minutes on a phone, and a dropped
 * connection or a locked screen should not lose it.
 */

export interface VivaTurnResult {
  ok: true;
  sessionId: string;
  examinerReply: string;
  intent: VivaExchange["intent"];
  isComplete: boolean;
  score: number | null;
  summary: string | null;
  weakAreas: string[];
}

export interface VivaError {
  ok: false;
  error: string;
}

function now() {
  return new Date().toISOString();
}

/** Starts a viva on a topic and returns the examiner's opening question. */
export async function startViva(input: {
  topicId: string;
}): Promise<VivaTurnResult | VivaError> {
  const user = await requireUser();
  input = parse(z.object({ topicId: id }), input);

  // A viva is the most expensive thing in the app, so the lock is enforced on
  // the action and not only on the page that renders the link.
  const access = await topicAccess(input.topicId, user.id);
  if (!access) return { ok: false, error: "Unknown topic" };
  if (!access.allowed) {
    return {
      ok: false,
      error: "That topic is still locked — finish the ones before it first.",
    };
  }

  const context = await loadTopicContext(input.topicId);
  if (!context) return { ok: false, error: "Unknown topic" };

  let exchange: VivaExchange;
  try {
    exchange = await openViva(user.id, context);
  } catch (error) {
    if (error instanceof AiError) {
      return { ok: false, error: error.message };
    }
    throw error;
  }

  const transcript: VivaTurn[] = [
    { role: "examiner", text: exchange.examinerReply, at: now() },
  ];

  const [session] = await db
    .insert(vivaSessions)
    .values({
      userId: user.id,
      topicId: input.topicId,
      status: "active",
      transcript,
    })
    .returning({ id: vivaSessions.id });

  return {
    ok: true,
    sessionId: session.id,
    examinerReply: exchange.examinerReply,
    intent: exchange.intent,
    isComplete: false,
    score: null,
    summary: null,
    weakAreas: [],
  };
}

/**
 * Submits the candidate's answer and returns the examiner's next line.
 *
 * `answer` arrives already transcribed when she spoke it, or typed directly.
 * The examiner cannot tell which, and should not — a viva is judged on what
 * was said, not how it was entered.
 */
export async function answerViva(input: {
  sessionId: string;
  answer: string;
  /** Set when she taps "end the viva" rather than answering. */
  endNow?: boolean;
}): Promise<VivaTurnResult | VivaError> {
  const user = await requireUser();
  input = parse(z.object({ sessionId: uuid, answer: shortText(3_000), endNow: z.boolean().optional() }), input);

  const [session] = await db
    .select()
    .from(vivaSessions)
    .where(
      and(
        eq(vivaSessions.id, input.sessionId),
        eq(vivaSessions.userId, user.id),
      ),
    )
    .limit(1);

  if (!session) return { ok: false, error: "Viva session not found" };
  if (session.status !== "active") {
    return { ok: false, error: "This viva has already finished" };
  }

  const context = await loadTopicContext(session.topicId);
  if (!context) return { ok: false, error: "Unknown topic" };

  const answer = input.answer.trim();
  if (!answer && !input.endNow) {
    return { ok: false, error: "Say or type something first" };
  }

  let exchange: VivaExchange;
  try {
    exchange = await continueViva({
      userId: user.id,
      context,
      transcript: session.transcript,
      candidateAnswer: answer || "(no answer given)",
      endNow: input.endNow,
    });
  } catch (error) {
    if (error instanceof AiError) {
      return { ok: false, error: error.message };
    }
    throw error;
  }

  const transcript: VivaTurn[] = [
    ...session.transcript,
    { role: "candidate", text: answer, at: now() },
    { role: "examiner", text: exchange.examinerReply, at: now() },
  ];

  await db
    .update(vivaSessions)
    .set({
      transcript,
      status: exchange.isComplete ? "completed" : "active",
      score: exchange.score,
      summary: exchange.summary,
      endedAt: exchange.isComplete ? new Date() : null,
    })
    .where(eq(vivaSessions.id, session.id));

  // A completed viva counts as study for the day, the same as a quiz round.
  if (exchange.isComplete) {
    const [profile] = await db
      .select({ timezone: userProfile.timezone })
      .from(userProfile)
      .where(eq(userProfile.userId, user.id))
      .limit(1);

    await recordActivity(db, user.id, profile?.timezone ?? "Africa/Lagos");
  }

  return {
    ok: true,
    sessionId: session.id,
    examinerReply: exchange.examinerReply,
    intent: exchange.intent,
    isComplete: exchange.isComplete,
    score: exchange.score,
    summary: exchange.summary,
    weakAreas: exchange.weakAreas,
  };
}

/** Marks an abandoned viva so it stops appearing as in-progress. */
export async function abandonViva(input: { sessionId: string }) {
  const user = await requireUser();
  input = parse(z.object({ sessionId: uuid }), input);

  await db
    .update(vivaSessions)
    .set({ status: "abandoned", endedAt: new Date() })
    .where(
      and(
        eq(vivaSessions.id, input.sessionId),
        eq(vivaSessions.userId, user.id),
        eq(vivaSessions.status, "active"),
      ),
    );

  return { ok: true };
}
