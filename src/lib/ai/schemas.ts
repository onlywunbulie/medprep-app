import * as z from "zod/v4";

/**
 * Schemas the model is constrained to. Structured outputs guarantee the shape;
 * `validateGeneratedQuestion` below enforces the rules a JSON schema cannot
 * express (exactly one correct option, unique labels, a rationale per option).
 *
 * Note that structured outputs do not enforce numeric or string-length
 * constraints server-side — the SDK strips them and validates client-side. So
 * `.min()` here is a real check, but it runs after generation, not during it.
 */

export const generatedOptionSchema = z.object({
  /** "A".."E" for MCQ, "True"/"False" for true/false questions. */
  label: z.string(),
  text: z.string().min(1),
  isCorrect: z.boolean(),
  /**
   * Why this option is right or wrong. Ruling out the near-misses is most of
   * the learning in exam practice, so this is required on every option, not
   * just the wrong ones.
   */
  rationale: z.string().min(10),
});

export const generatedQuestionSchema = z.object({
  stem: z.string().min(10),
  options: z.array(generatedOptionSchema),
  /** Shown after answering, whether she got it right or wrong. */
  explanation: z.string().min(40),
  /** 1 = recall, 5 = synthesis under exam pressure. */
  difficulty: z.number().int().min(1).max(5),
  /**
   * Zero-based index into the objectives supplied in the prompt, so each
   * question can be traced back to the syllabus point it tests.
   */
  objectiveIndex: z.number().int().min(0),
});

export const generatedQuestionBatchSchema = z.object({
  questions: z.array(generatedQuestionSchema),
});

export type GeneratedOption = z.infer<typeof generatedOptionSchema>;
export type GeneratedQuestion = z.infer<typeof generatedQuestionSchema>;

/** Rubric-graded theory questions carry a model answer instead of options. */
export const generatedTheoryQuestionSchema = z.object({
  stem: z.string().min(10),
  modelAnswer: z.string().min(40),
  rubric: z
    .array(
      z.object({
        criterion: z.string().min(3),
        marks: z.number().int().min(1),
      }),
    )
    .min(2),
  explanation: z.string().min(40),
  difficulty: z.number().int().min(1).max(5),
  objectiveIndex: z.number().int().min(0),
});

export const generatedTheoryBatchSchema = z.object({
  questions: z.array(generatedTheoryQuestionSchema),
});

export type GeneratedTheoryQuestion = z.infer<
  typeof generatedTheoryQuestionSchema
>;

/** A deeper, misconception-targeted explanation requested on demand. */
export const deeperExplanationSchema = z.object({
  /** Directly addresses why the answer she chose is wrong, if she chose one. */
  addressesMisconception: z.string().min(20),
  explanation: z.string().min(60),
  /** A short memory hook or clinical pearl, when one genuinely helps. */
  mnemonic: z.string().nullable(),
});

export type DeeperExplanation = z.infer<typeof deeperExplanationSchema>;

export class GeneratedQuestionInvalid extends Error {
  constructor(message: string) {
    super(message);
    this.name = "GeneratedQuestionInvalid";
  }
}

/**
 * Rules a JSON schema cannot express. Returns the reason a question is
 * unusable, or null if it is sound. Callers drop bad questions rather than
 * failing the whole batch — one malformed item should not waste the other
 * nine.
 */
export function findQuestionDefect(
  question: GeneratedQuestion,
  expectedLabels: string[] | null,
  objectiveCount: number,
): string | null {
  const correct = question.options.filter((o) => o.isCorrect);
  if (correct.length !== 1) {
    return `expected exactly 1 correct option, got ${correct.length}`;
  }

  const labels = question.options.map((o) => o.label);
  if (new Set(labels).size !== labels.length) {
    return `duplicate option labels: ${labels.join(", ")}`;
  }

  if (expectedLabels) {
    const expected = [...expectedLabels].sort().join(",");
    const actual = [...labels].sort().join(",");
    if (expected !== actual) {
      return `expected labels ${expected}, got ${actual}`;
    }
  }

  if (question.objectiveIndex >= objectiveCount) {
    return `objectiveIndex ${question.objectiveIndex} is out of range (${objectiveCount} objectives)`;
  }

  // A distractor identical to the answer makes the question unanswerable.
  const texts = question.options.map((o) => o.text.trim().toLowerCase());
  if (new Set(texts).size !== texts.length) {
    return "two options have identical text";
  }

  return null;
}
