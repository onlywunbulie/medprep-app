import { and, asc, eq, inArray } from "drizzle-orm";

import { db } from "@/db";
import { questionOptions, questions, uploads } from "@/db/schema";
import type { QuizQuestion } from "@/lib/quiz/queries";

/**
 * Questions written from one of her own uploads.
 *
 * Deliberately outside the roadmap gate. That gate sequences the *curriculum*
 * — it exists so she meets heart failure before she meets cardiomyopathy. A
 * deck her lecturer handed out last week is not part of that sequence: she has
 * been taught it, she is being examined on it, and telling her she has not
 * reached it yet is the app arguing with her timetable.
 *
 * Ownership is still enforced. These questions carry `ownerUserId`, and this
 * query matches on both the upload and the owner, so one student's material
 * can never surface in another's practice.
 */
export async function questionsFromUpload(
  uploadId: string,
  userId: string,
): Promise<QuizQuestion[]> {
  const rows = await db
    .select({
      id: questions.id,
      type: questions.type,
      stem: questions.stem,
      explanation: questions.explanation,
      difficulty: questions.difficulty,
    })
    .from(questions)
    .where(
      and(
        eq(questions.uploadId, uploadId),
        eq(questions.ownerUserId, userId),
        eq(questions.status, "active"),
      ),
    )
    .orderBy(asc(questions.createdAt));

  if (rows.length === 0) return [];

  const options = await db
    .select()
    .from(questionOptions)
    .where(
      inArray(
        questionOptions.questionId,
        rows.map((row) => row.id),
      ),
    )
    .orderBy(asc(questionOptions.orderIndex));

  const byQuestion = new Map<string, QuizQuestion["options"]>();
  for (const option of options) {
    const list = byQuestion.get(option.questionId) ?? [];
    list.push({
      id: option.id,
      label: option.label,
      text: option.text,
      isCorrect: option.isCorrect,
      rationale: option.rationale,
    });
    byQuestion.set(option.questionId, list);
  }

  return rows.map((row) => ({
    ...row,
    options: byQuestion.get(row.id) ?? [],
  }));
}

/** One of her uploads, with its summary. Null if it is not hers. */
export async function getUpload(uploadId: string, userId: string) {
  const [row] = await db
    .select({
      id: uploads.id,
      filename: uploads.filename,
      summary: uploads.summary,
      status: uploads.status,
      topicId: uploads.matchedTopicId,
      createdAt: uploads.createdAt,
    })
    .from(uploads)
    .where(and(eq(uploads.id, uploadId), eq(uploads.userId, userId)))
    .limit(1);

  return row ?? null;
}
