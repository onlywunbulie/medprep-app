import { asc, eq, sql } from "drizzle-orm";

import { db } from "@/db";
import { courses, objectives, phases, topics } from "@/db/schema";

/**
 * Builds the cached prefix for every AI call about a topic.
 *
 * This block must be byte-identical across calls for the same topic, or the
 * prompt cache never hits and the cost lever is lost. That means: no
 * timestamps, no request IDs, no user names, no randomised ordering. The
 * objectives are read back in `orderIndex` order for exactly this reason.
 */

export interface TopicContext {
  topicId: string;
  topicName: string;
  topicDescription: string | null;
  courseId: string;
  courseName: string;
  phaseName: string;
  exam: string;
  levels: number[];
  objectives: { id: string; text: string; index: number }[];
}

const EXAM_NAMES: Record<string, string> = {
  first_mb: "1st MB",
  second_mb: "2nd MB (Part I Professional Examination)",
  third_mb: "3rd MB (Part II Professional Examination)",
  final_mb: "Final MB",
};

export async function loadTopicContext(
  topicId: string,
): Promise<TopicContext | null> {
  const [row] = await db
    .select({
      topicId: topics.id,
      topicName: topics.name,
      topicDescription: topics.description,
      courseId: courses.id,
      courseName: courses.name,
      phaseName: phases.name,
      exam: phases.exam,
      // The topic's own years when it has them, else its phase's.
      levels: sql<number[]>`coalesce(${topics.levels}, ${phases.levels})`,
    })
    .from(topics)
    .innerJoin(courses, eq(topics.courseId, courses.id))
    .innerJoin(phases, eq(courses.phaseId, phases.id))
    .where(eq(topics.id, topicId))
    .limit(1);

  if (!row) return null;

  const objectiveRows = await db
    .select({ id: objectives.id, text: objectives.text })
    .from(objectives)
    .where(eq(objectives.topicId, topicId))
    .orderBy(asc(objectives.orderIndex));

  return {
    ...row,
    objectives: objectiveRows.map((o, index) => ({ ...o, index })),
  };
}

/**
 * House rules shared by every generation call.
 *
 * Kept as one constant so it is identical across topics, which lets the cache
 * prefix match as far as possible before the topic-specific part diverges.
 */
const EXAMINER_BRIEF = `You are an experienced examiner in a Nigerian medical school, writing practice material for an MBBS student.

Context that shapes everything you write:

- Nigerian professional examinations (2nd MB, 3rd MB, Final MB) test each subject by written paper, practical or OSCE/OSPE, and oral viva voce. Written papers use single-best-answer MCQs, true/false items, short-answer questions and essays.
- The disease burden is West African. Malaria, tuberculosis, HIV, sickle cell disease, typhoid, Lassa fever, obstetric haemorrhage, eclampsia, obstructed labour and protein-energy malnutrition are common and are examined heavily. Conditions that are rare in Nigeria should be rare in your questions.
- Management answers must reflect what is actually available and recommended in Nigerian practice and national guidelines. Do not build a question around a drug, device or investigation that a Nigerian teaching hospital would not have.
- Use British spelling and SI units, as the curriculum and examiners do.
- Use generic drug names, never brand names.

How to write a good question:

- Test understanding and clinical reasoning, not recall of a sentence. A question that can be answered by recognising a phrase from a textbook is a weak question.
- Write clinical vignettes where the topic allows: a patient, an age, a presenting complaint, relevant findings. Give only the information an examiner would give.
- Distractors must be plausible to a student who has half-learned the topic. An obviously absurd option teaches nothing and wastes the item.
- Never write "all of the above", "none of the above", or negatively-phrased stems ("which is NOT...") unless the topic genuinely calls for exclusion.
- Every option needs a rationale — for the correct answer, why it is right; for each distractor, the specific misconception that would lead a student to pick it.
- The explanation should teach the underlying principle, not restate the correct option. Assume she got it wrong and wants to understand why.
- Be accurate. A confidently wrong explanation is worse than no explanation at all. If you are not certain of a fact, write a question that does not depend on it.`;

/**
 * The cacheable system block: fixed house rules followed by the topic's place
 * in the curriculum and its learning objectives.
 */
export function buildCachedSystem(context: TopicContext): string {
  const objectiveList = context.objectives
    .map((o) => `${o.index}. ${o.text}`)
    .join("\n");

  return `${EXAMINER_BRIEF}

## The topic you are writing about

Phase: ${context.phaseName}
Examination: ${EXAM_NAMES[context.exam] ?? context.exam}
University level: ${context.levels.join(" and ")}
Course: ${context.courseName}
Topic: ${context.topicName}${
    context.topicDescription ? `\nNote: ${context.topicDescription}` : ""
  }

## Learning objectives for this topic

Every question must test one of these, and must report which one by its number.

${objectiveList}`;
}
