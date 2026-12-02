import { asc, eq } from "drizzle-orm";

import { db } from "@/db";
import { questionOptions, questions } from "@/db/schema";
import { callStructured } from "./client";
import { buildCachedSystem, loadTopicContext } from "./curriculum-context";
import { deeperExplanationSchema, type DeeperExplanation } from "./schemas";

/**
 * On-demand deeper explanation.
 *
 * Every question already ships with an explanation written at generation time,
 * so she never waits on a model call for the basics. This is the "I still
 * don't get it" path: it knows which option she picked, so it can address the
 * specific misconception rather than restating the same paragraph louder.
 */
export async function explainDeeper(args: {
  /** Billed and rate-limited to this account. */
  userId: string;
  questionId: string;
  /** The option she chose, if she chose one. */
  selectedOptionId?: string | null;
  /** Anything she typed about what is confusing her. */
  studentQuestion?: string;
}): Promise<DeeperExplanation> {
  const { userId, questionId, selectedOptionId, studentQuestion } = args;

  const [question] = await db
    .select()
    .from(questions)
    .where(eq(questions.id, questionId))
    .limit(1);

  if (!question) throw new Error(`Unknown question: ${questionId}`);
  // A question written from someone's own slides is theirs alone.
  if (question.ownerUserId && question.ownerUserId !== userId) {
    throw new Error(`Unknown question: ${questionId}`);
  }

  const options = await db
    .select()
    .from(questionOptions)
    .where(eq(questionOptions.questionId, questionId))
    .orderBy(asc(questionOptions.orderIndex));

  const context = await loadTopicContext(question.topicId);
  if (!context) throw new Error(`Unknown topic: ${question.topicId}`);

  const correct = options.find((o) => o.isCorrect);
  const selected = selectedOptionId
    ? options.find((o) => o.id === selectedOptionId)
    : undefined;

  const parts = [
    "A student wants a fuller explanation of this question. Teach the underlying principle so she can answer a different question on the same idea — do not simply restate the explanation she has already read.",
    "",
    "## The question",
    "",
    question.stem,
    "",
    options.length
      ? options
          .map(
            (o) =>
              `${o.label}. ${o.text}${o.isCorrect ? "   [correct answer]" : ""}`,
          )
          .join("\n")
      : "(free-text question)",
    "",
    "## The explanation she has already seen",
    "",
    question.explanation,
  ];

  if (selected && correct) {
    parts.push(
      "",
      "## What she chose",
      "",
      selected.isCorrect
        ? `She chose ${selected.label}, which is correct — she wants to understand it more deeply rather than having an error corrected.`
        : `She chose ${selected.label} ("${selected.text}") instead of ${correct.label}. Work out what someone would have to believe to choose that, and address that belief directly.`,
    );
  }

  if (studentQuestion) {
    parts.push("", "## What she asked", "", studentQuestion);
  }

  const result = await callStructured({
    userId,
    label: `explain:${question.topicId}`,
    cachedSystem: buildCachedSystem(context),
    prompt: parts.join("\n"),
    schema: deeperExplanationSchema,
    // Medium, not high. This elaborates on an explanation that already exists
    // and was already checked at generation time — it is not grading, and the
    // extra 12k thinking tokens tripled the price of a button she may press
    // several times on one question.
    effort: "medium",
    maxTokens: 8_000,
  });

  return result.data;
}
