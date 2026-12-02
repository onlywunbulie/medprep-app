import { and, desc, eq, isNull, or } from "drizzle-orm";

import { db } from "@/db";
import { questionOptions, questions } from "@/db/schema";
import { callStructured, MODEL } from "./client";
import { buildCachedSystem, loadTopicContext } from "./curriculum-context";
import {
  findQuestionDefect,
  generatedQuestionBatchSchema,
  type GeneratedQuestion,
} from "./schemas";

export type SelectionQuestionType = "mcq" | "true_false";

export interface GenerateOptions {
  topicId: string;
  type: SelectionQuestionType;
  /** How many to ask for. The model may return fewer after validation. */
  count?: number;
  /**
   * Who to bill and rate-limit. Distinct from `ownerUserId`: a shared
   * question set has no owner but is still requested by someone, and that
   * someone's budget is what pays for it.
   */
  userId: string;
  /**
   * Set for questions generated from a student's own upload. Scopes the
   * question to that user so it is never served to anyone else.
   */
  ownerUserId?: string;
  uploadId?: string;
  /** Slide text or other material the questions should be grounded in. */
  sourceMaterial?: string;
}

export interface GenerateResult {
  inserted: number;
  rejected: { reason: string; stem: string }[];
  cacheHit: boolean;
}

const MCQ_LABELS = ["A", "B", "C", "D", "E"];
const TRUE_FALSE_LABELS = ["True", "False"];

/**
 * Generates a batch of questions for a topic and writes the sound ones to the
 * bank.
 *
 * Questions that fail validation are dropped and reported rather than failing
 * the batch — one malformed item should not waste the other nine. The caller
 * decides whether the shortfall is worth a retry.
 */
export async function generateQuestions(
  options: GenerateOptions,
): Promise<GenerateResult> {
  const {
    topicId,
    type,
    count = 8,
    userId,
    ownerUserId,
    uploadId,
    sourceMaterial,
  } = options;

  const context = await loadTopicContext(topicId);
  if (!context) throw new Error(`Unknown topic: ${topicId}`);
  if (context.objectives.length === 0) {
    throw new Error(`Topic ${topicId} has no objectives to generate from`);
  }

  const existingStems = await recentStems(topicId, ownerUserId);

  const result = await callStructured({
    userId,
    label: `generate:${type}:${topicId}`,
    cachedSystem: buildCachedSystem(context),
    prompt: buildPrompt({ type, count, existingStems, sourceMaterial }),
    schema: generatedQuestionBatchSchema,
    // Generation is a volume operation; medium is the cost/quality sweet spot.
    effort: "medium",
    maxTokens: 24_000,
  });

  const expectedLabels = type === "true_false" ? TRUE_FALSE_LABELS : null;
  const rejected: GenerateResult["rejected"] = [];
  const accepted: GeneratedQuestion[] = [];

  for (const question of result.data.questions) {
    const defect = findQuestionDefect(
      question,
      expectedLabels,
      context.objectives.length,
    );
    if (defect) {
      rejected.push({ reason: defect, stem: question.stem.slice(0, 80) });
      continue;
    }
    if (type === "mcq" && !question.options.every((o) => MCQ_LABELS.includes(o.label))) {
      rejected.push({
        reason: "MCQ options must be labelled A to E",
        stem: question.stem.slice(0, 80),
      });
      continue;
    }
    accepted.push(question);
  }

  await persist({ accepted, context, type, ownerUserId, uploadId });

  if (rejected.length) {
    console.warn(
      `[ai:generate] dropped ${rejected.length}/${result.data.questions.length} ` +
        `question(s) for ${topicId}: ${rejected.map((r) => r.reason).join("; ")}`,
    );
  }

  return {
    inserted: accepted.length,
    rejected,
    cacheHit: result.usage.cachedTokens > 0,
  };
}

/**
 * The stems already in the bank, so the model does not rewrite the same
 * question. Volatile by nature, so this goes in the prompt (after the cache
 * breakpoint), never in the cached system block.
 *
 * Scope matches what the student will actually be served: the shared bank,
 * plus her own upload-derived questions when generating for her.
 */
async function recentStems(topicId: string, ownerUserId?: string) {
  const visible = ownerUserId
    ? or(isNull(questions.ownerUserId), eq(questions.ownerUserId, ownerUserId))
    : isNull(questions.ownerUserId);

  const rows = await db
    .select({ stem: questions.stem })
    .from(questions)
    .where(and(eq(questions.topicId, topicId), visible))
    .orderBy(desc(questions.createdAt))
    .limit(40);

  return rows.map((r) => r.stem);
}

function buildPrompt(args: {
  type: SelectionQuestionType;
  count: number;
  existingStems: string[];
  sourceMaterial?: string;
}): string {
  const { type, count, existingStems, sourceMaterial } = args;

  const format =
    type === "mcq"
      ? `Write single-best-answer multiple choice questions with exactly five options labelled A, B, C, D and E. Exactly one option is correct.`
      : `Write true/false questions. Each has exactly two options, labelled "True" and "False", of which exactly one is correct. The stem is a clinical statement to be judged.`;

  const parts = [
    `Write ${count} ${type === "mcq" ? "MCQ" : "true/false"} questions on this topic.`,
    "",
    format,
    "",
    `Spread them across the learning objectives rather than clustering on one, and vary the difficulty from 1 (recall) to 5 (synthesis). Report the objective each question tests as its zero-based number from the list above.`,
  ];

  if (sourceMaterial) {
    parts.push(
      "",
      "## Source material",
      "",
      "These questions are for a student revising from her own lecture slides. Ground every question in the material below — test what this lecturer actually taught and emphasised, not the topic in general. If the material contradicts standard teaching, follow the material but note the discrepancy in the explanation.",
      "",
      sourceMaterial,
    );
  }

  if (existingStems.length) {
    parts.push(
      "",
      "## Questions already in the bank",
      "",
      "Do not duplicate these, or write a trivially reworded version of one. Cover different angles on the objectives instead.",
      "",
      existingStems.map((s) => `- ${s}`).join("\n"),
    );
  }

  return parts.join("\n");
}

async function persist(args: {
  accepted: GeneratedQuestion[];
  context: NonNullable<Awaited<ReturnType<typeof loadTopicContext>>>;
  type: SelectionQuestionType;
  ownerUserId?: string;
  uploadId?: string;
}) {
  const { accepted, context, type, ownerUserId, uploadId } = args;
  if (accepted.length === 0) return;

  await db.transaction(async (tx) => {
    for (const question of accepted) {
      const objective = context.objectives[question.objectiveIndex];

      const [row] = await tx
        .insert(questions)
        .values({
          topicId: context.topicId,
          objectiveId: objective?.id ?? null,
          type,
          source: uploadId ? "user_upload" : "generated",
          ownerUserId: ownerUserId ?? null,
          uploadId: uploadId ?? null,
          stem: question.stem,
          explanation: question.explanation,
          difficulty: question.difficulty,
          generatedByModel: MODEL,
        })
        .returning({ id: questions.id });

      await tx.insert(questionOptions).values(
        question.options.map((option, index) => ({
          questionId: row.id,
          label: option.label,
          text: option.text,
          isCorrect: option.isCorrect,
          rationale: option.rationale,
          orderIndex: index,
        })),
      );
    }
  });
}
