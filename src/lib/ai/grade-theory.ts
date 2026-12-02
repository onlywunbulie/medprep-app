import * as z from "zod/v4";

import type { RubricCriterion } from "@/db/schema";
import { callStructured } from "./client";
import { buildCachedSystem, type TopicContext } from "./curriculum-context";
import {
  generatedTheoryBatchSchema,
  type GeneratedTheoryQuestion,
} from "./schemas";

/**
 * Theory grading for short-answer and essay questions.
 *
 * Graded per criterion rather than as a single score, because that is how
 * Nigerian theory papers are actually marked and because "6/10" teaches
 * nothing. Knowing she lost both marks on mechanism and none on management
 * tells her exactly what to revise.
 */

export const gradedCriterionSchema = z.object({
  criterion: z.string(),
  marks: z.number(),
  awarded: z.number(),
  /** What she wrote that earned or lost the mark. Specific, not generic. */
  comment: z.string().min(10),
});

export const theoryGradeSchema = z.object({
  criteria: z.array(gradedCriterionSchema).min(1),
  /** What an examiner would say in one or two sentences. */
  overall: z.string().min(20),
  /** Points in the model answer she omitted entirely. */
  missed: z.array(z.string()),
  /** Anything she wrote that is factually wrong, as distinct from missing. */
  errors: z.array(z.string()),
});

export type TheoryGrade = z.infer<typeof theoryGradeSchema>;

export interface TheoryGradeResult extends TheoryGrade {
  /** 0 to 1, computed from the marks rather than asked for separately. */
  score: number;
  awardedMarks: number;
  totalMarks: number;
}

const GRADER_BRIEF = `You are marking a written answer in a Nigerian medical school theory paper.

Mark the way a fair, experienced examiner marks:

- Award each criterion on its own merits, against the mark allocation given. Partial marks are normal.
- Credit correct content wherever it appears in her answer, even if it is out of order or phrased differently from the model answer. Do not penalise style, handwriting conventions, or the absence of a heading.
- Do not award marks for content that is not there. A generous mark she did not earn will cost her in the real examination.
- Distinguish clearly between something she omitted and something she got wrong. They need different remedies, so they go in different lists.
- Comments must quote or paraphrase what she actually wrote. "Good answer" and "needs more detail" are useless to her; "you identified the vector but not the sporogonic stage in the mosquito" is what she can act on.
- Where she is wrong, say what the correct position is, briefly.
- Be honest about a weak answer. Encouragement that misleads her about her readiness is a disservice.`;

/** Marks a written answer against the question's rubric. */
export async function gradeTheoryAnswer(args: {
  /** Billed and rate-limited to this account. */
  userId: string;
  context: TopicContext;
  stem: string;
  modelAnswer: string;
  rubric: RubricCriterion[];
  studentAnswer: string;
}): Promise<TheoryGradeResult> {
  const { userId, context, stem, modelAnswer, rubric, studentAnswer } = args;

  const totalMarks = rubric.reduce((sum, c) => sum + c.marks, 0);

  const prompt = [
    "## Question",
    "",
    stem,
    "",
    "## Model answer",
    "",
    modelAnswer,
    "",
    "## Marking scheme",
    "",
    rubric.map((c) => `- ${c.criterion} (${c.marks} marks)`).join("\n"),
    "",
    "## The student's answer",
    "",
    studentAnswer,
    "",
    "---",
    `Mark it. Return one entry per criterion above, in the same order, with the marks awarded out of that criterion's allocation. Total available: ${totalMarks} marks.`,
  ].join("\n");

  const result = await callStructured({
    userId,
    label: `grade:${context.topicId}`,
    cachedSystem: buildCachedSystem(context),
    system: GRADER_BRIEF,
    prompt,
    schema: theoryGradeSchema,
    // A wrong mark is worse than a slow one.
    effort: "high",
    // Must clear the 16,384-token thinking budget with room for the marks
    // themselves, or the call bills in full and returns nothing.
    maxTokens: 20_500,
  });

  // Clamp rather than trust: an awarded mark above the allocation would make
  // the percentage exceed 100 and quietly corrupt her progress statistics.
  const criteria = result.data.criteria.map((graded, index) => {
    const allocation = rubric[index]?.marks ?? graded.marks;
    return {
      ...graded,
      marks: allocation,
      awarded: Math.max(0, Math.min(graded.awarded, allocation)),
    };
  });

  const awardedMarks = criteria.reduce((sum, c) => sum + c.awarded, 0);

  return {
    ...result.data,
    criteria,
    awardedMarks,
    totalMarks,
    score: totalMarks > 0 ? awardedMarks / totalMarks : 0,
  };
}

/** Generates short-answer or essay questions with model answers and rubrics. */
export async function generateTheoryQuestions(args: {
  /** Billed and rate-limited to this account. */
  userId: string;
  context: TopicContext;
  type: "saq" | "essay";
  count: number;
  existingStems: string[];
}): Promise<GeneratedTheoryQuestion[]> {
  const { userId, context, type, count, existingStems } = args;

  const shape =
    type === "saq"
      ? "Short-answer questions, each answerable in a few sentences or a short list, worth 5 to 10 marks."
      : "Essay questions, each requiring a structured answer of several paragraphs, worth 15 to 25 marks.";

  const parts = [
    `Write ${count} ${type === "saq" ? "short-answer" : "essay"} questions on this topic.`,
    "",
    shape,
    "",
    "For each, give the model answer an examiner would mark against, and a marking scheme breaking the marks down by point. The scheme must add up to the total for the question, and each criterion must be independently assessable — a marker should be able to award it without reading the others.",
    "",
    "Spread the questions across the learning objectives and report which one each tests by its zero-based number.",
  ];

  if (existingStems.length) {
    parts.push(
      "",
      "## Already in the bank — do not duplicate these",
      "",
      existingStems.map((s) => `- ${s}`).join("\n"),
    );
  }

  const result = await callStructured({
    userId,
    label: `generate:${type}:${context.topicId}`,
    cachedSystem: buildCachedSystem(context),
    prompt: parts.join("\n"),
    schema: generatedTheoryBatchSchema,
    effort: "medium",
    maxTokens: 24_000,
  });

  // A rubric whose criteria do not sum to a sensible total makes the
  // percentage meaningless, so drop those rather than mark against them.
  return result.data.questions.filter((question) => {
    const total = question.rubric.reduce((sum, c) => sum + c.marks, 0);
    const valid =
      total > 0 && question.objectiveIndex < context.objectives.length;
    if (!valid) {
      console.warn(
        `[ai:generate:${type}] dropped a question with an unusable rubric: ` +
          question.stem.slice(0, 80),
      );
    }
    return valid;
  });
}
