"use server";

import { z } from "zod";

import { id, parse, shortText, uuid } from "@/lib/limits";
import { revalidatePath } from "next/cache";
import { and, eq } from "drizzle-orm";

import { db } from "@/db";
import { caseSessions, type CaseTurn } from "@/db/schema";
import {
  askPatient,
  gradeEncounter,
  MAX_QUESTIONS,
} from "@/lib/ai/clinical-case";
import { loadTopicContext } from "@/lib/ai/curriculum-context";
import { AiError } from "@/lib/ai/errors";
import type { HistoryTurn } from "@/lib/ai/client";
import { activeSessionFor, loadSession } from "@/lib/cases/queries";
import { requireUser } from "@/lib/session";

/**
 * The history-taking encounter.
 *
 * Every action re-derives the user from the session cookie and scopes its
 * query by that id. A caseId or sessionId arriving from the client is treated
 * as a request, never as proof of ownership.
 */

/** Turns stored rows into the shape the model expects for conversation history. */
function toHistory(transcript: CaseTurn[]): HistoryTurn[] {
  return transcript.map((turn) => ({
    role: turn.role === "student" ? ("user" as const) : ("assistant" as const),
    text: turn.text,
  }));
}

export async function startCase(input: { caseId: string }) {
  const user = await requireUser();
  input = parse(z.object({ caseId: id }), input);

  // Resume rather than start again, so closing the tab mid-history does not
  // silently abandon twenty questions of work.
  const existing = await activeSessionFor(input.caseId, user.id);
  if (existing) return { ok: true as const, sessionId: existing };

  const [session] = await db
    .insert(caseSessions)
    .values({ userId: user.id, caseId: input.caseId })
    .returning({ id: caseSessions.id });

  revalidatePath("/cases");
  return { ok: true as const, sessionId: session.id };
}

export async function askQuestion(input: {
  sessionId: string;
  question: string;
}) {
  const user = await requireUser();
  input = parse(z.object({ sessionId: uuid, question: shortText(1_000) }), input);

  const question = input.question.trim();
  if (!question) return { ok: false as const, error: "Ask her something." };

  const row = await loadSession(input.sessionId, user.id);
  if (!row) return { ok: false as const, error: "Encounter not found" };
  if (row.session.status !== "active") {
    return { ok: false as const, error: "This encounter is already finished" };
  }
  if (row.session.questionsAsked >= MAX_QUESTIONS) {
    return {
      ok: false as const,
      error: `That is ${MAX_QUESTIONS} questions — time to present the case.`,
    };
  }

  const context = await loadTopicContext(row.topicId);
  if (!context) return { ok: false as const, error: "Topic not found" };

  let reply;
  try {
    const result = await askPatient({
      userId: user.id,
      context,
      patientCase: row.body,
      transcript: toHistory(row.session.transcript),
      question,
      cluesAlreadyRevealed: row.session.cluesRevealed,
    });
    reply = result.data;
  } catch (error) {
    // The budget ceiling and the model's own refusals both surface here, and
    // both are things she can act on — so they are shown, not swallowed.
    if (error instanceof AiError) {
      return { ok: false as const, error: error.message };
    }
    throw error;
  }

  const now = new Date().toISOString();
  const transcript: CaseTurn[] = [
    ...row.session.transcript,
    { role: "student", text: question, at: now },
    { role: "patient", text: reply.reply, at: now },
  ];

  // Union rather than replace: coverage and clues only ever accumulate, and a
  // turn that touches nothing new must not erase what earlier turns earned.
  const coverage = [
    ...new Set([...row.session.coverage, ...reply.sectionsTouched]),
  ];
  const cluesRevealed = [
    ...new Set([...row.session.cluesRevealed, ...reply.cluesRevealed]),
  ];

  await db
    .update(caseSessions)
    .set({
      transcript,
      coverage,
      cluesRevealed,
      questionsAsked: row.session.questionsAsked + 1,
    })
    .where(
      and(
        eq(caseSessions.id, input.sessionId),
        eq(caseSessions.userId, user.id),
      ),
    );

  return {
    ok: true as const,
    reply: reply.reply,
    coverage,
    questionsAsked: row.session.questionsAsked + 1,
    questionsLeft: MAX_QUESTIONS - (row.session.questionsAsked + 1),
  };
}

export async function presentCase(input: {
  sessionId: string;
  presentation: string;
}) {
  const user = await requireUser();
  input = parse(z.object({ sessionId: uuid, presentation: shortText(4_000) }), input);

  const presentation = input.presentation.trim();
  if (presentation.length < 20) {
    return {
      ok: false as const,
      error: "Present the case properly — a summary and your differential.",
    };
  }

  const row = await loadSession(input.sessionId, user.id);
  if (!row) return { ok: false as const, error: "Encounter not found" };
  if (row.session.status !== "active") {
    return { ok: false as const, error: "This encounter is already finished" };
  }

  const context = await loadTopicContext(row.topicId);
  if (!context) return { ok: false as const, error: "Topic not found" };

  let verdict;
  try {
    const result = await gradeEncounter({
      userId: user.id,
      context,
      patientCase: row.body,
      transcript: toHistory(row.session.transcript),
      presentation,
      sectionsCovered: row.session.coverage,
    });
    verdict = result.data;
  } catch (error) {
    if (error instanceof AiError) {
      return { ok: false as const, error: error.message };
    }
    throw error;
  }

  await db
    .update(caseSessions)
    .set({
      status: "presented",
      presentation,
      score: verdict.score,
      feedback: {
        diagnosisCorrect: verdict.diagnosisCorrect,
        strengths: verdict.strengths,
        missed: verdict.missed,
        verdict: verdict.verdict,
      },
      endedAt: new Date(),
    })
    .where(
      and(
        eq(caseSessions.id, input.sessionId),
        eq(caseSessions.userId, user.id),
      ),
    );

  revalidatePath("/cases");

  // The diagnosis is only safe to send now that the encounter is over.
  return {
    ok: true as const,
    score: verdict.score,
    diagnosisCorrect: verdict.diagnosisCorrect,
    strengths: verdict.strengths,
    missed: verdict.missed,
    verdict: verdict.verdict,
    diagnosis: row.body.diagnosis,
  };
}
