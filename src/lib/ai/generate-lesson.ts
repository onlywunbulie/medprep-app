import { eq } from "drizzle-orm";
import * as z from "zod/v4";

import { db } from "@/db";
import { lessonCards, lessons } from "@/db/schema";
import { callStructured } from "@/lib/ai/client";
import {
  buildCachedSystem,
  loadTopicContext,
  type TopicContext,
} from "@/lib/ai/curriculum-context";
import type { LessonCardPayload } from "@/db/schema";

/**
 * Writes the teaching content for a topic.
 *
 * This is the acquisition half of the app. Everything else — MCQs, theory,
 * viva — checks knowledge she already has; this is what puts it there, so the
 * brief below is about explaining rather than examining.
 *
 * Generated once per topic and shared by every student, which is what makes it
 * affordable: a topic costs one call ever, not one per learner.
 */

/**
 * Three small arrays rather than one array of wide cards.
 *
 * This shape is dictated by the model, not by taste. Gemini rejects a response
 * schema past a certain complexity with a bare `INVALID_ARGUMENT` that names
 * nothing — probing found the wall at roughly eight properties on an object
 * nested inside an array, which the natural "one card, all fields" shape blows
 * straight through. A discriminated union is worse still: Zod emits `oneOf`
 * and the subset accepts only `anyOf`.
 *
 * So each card type gets its own list, every object stays small, and `order`
 * carries the reading sequence that a single list would have given for free.
 * `scripts/probe-lesson-schema.ts` reproduces the wall if this needs revisiting.
 */
const common = {
  /** Index into the topic's objectives, so every claim has a provenance. */
  objectiveIndex: z.number().int().min(0),
  /** Position in the finished lesson. Cards from all three lists interleave. */
  order: z.number().int().min(0),
};

const teachItem = z.object({
  ...common,
  heading: z.string(),
  /** Kept short on purpose: a wall of text is the thing this replaces. */
  body: z.string(),
  /** Empty string when there is no single line worth pulling out. */
  keyPoint: z.string(),
});

const revealItem = z.object({
  ...common,
  prompt: z.string(),
  term: z.string(),
  meaning: z.string(),
  note: z.string(),
});

const matchItem = z.object({
  ...common,
  instruction: z.string(),
  pairs: z.array(
    z.object({ left: z.string(), right: z.string() }),
  ),
});

export const lessonSchema = z.object({
  teach: z.array(teachItem),
  reveal: z.array(revealItem),
  match: z.array(matchItem),
});

export interface DraftCard {
  objectiveIndex: number;
  order: number;
  payload: LessonCardPayload;
}

/**
 * Length limits, enforced by trimming rather than by rejecting.
 *
 * These used to be `.max()` on the schema above, which meant Zod threw when
 * the model overran by a word — and that threw away the *entire* lesson.
 * A twenty-card lesson on Principles of Surgery was lost because one field
 * was slightly too long, which is a ridiculous trade.
 *
 * The brief still asks for short cards and the model largely complies; this
 * is the backstop for when it does not.
 */
const LIMITS = {
  heading: 80,
  body: 700,
  keyPoint: 200,
  prompt: 200,
  term: 80,
  meaning: 300,
  note: 200,
  instruction: 120,
  left: 60,
  right: 90,
} as const;

/** Trims to a word boundary where it can, so text does not end mid-word. */
function clamp(text: string, limit: keyof typeof LIMITS): string {
  const trimmed = text.trim();
  const max = LIMITS[limit];
  if (trimmed.length <= max) return trimmed;

  const cut = trimmed.slice(0, max - 1);
  const lastSpace = cut.lastIndexOf(" ");
  return `${(lastSpace > max * 0.6 ? cut.slice(0, lastSpace) : cut).trimEnd()}…`;
}

/**
 * Flattens the three lists into one ordered sequence, dropping anything
 * unusable.
 *
 * Absent optional text arrives as an empty string rather than null, because
 * nullable fields cost an `anyOf` block each and the schema has no room to
 * spare.
 */
export function collectCards(
  data: z.infer<typeof lessonSchema>,
  objectiveCount: number,
): { cards: DraftCard[]; rejected: { reason: string }[] } {
  const cards: DraftCard[] = [];
  const rejected: { reason: string }[] = [];

  const inRange = (objectiveIndex: number) => {
    if (objectiveIndex < objectiveCount) return true;
    rejected.push({ reason: `objectiveIndex ${objectiveIndex} is out of range` });
    return false;
  };

  for (const item of data.teach) {
    if (!inRange(item.objectiveIndex)) continue;
    if (!item.heading.trim() || !item.body.trim()) {
      rejected.push({ reason: "teach card is missing its heading or body" });
      continue;
    }
    cards.push({
      objectiveIndex: item.objectiveIndex,
      order: item.order,
      payload: {
        kind: "teach",
        heading: clamp(item.heading, "heading"),
        body: clamp(item.body, "body"),
        keyPoint: clamp(item.keyPoint, "keyPoint") || null,
      },
    });
  }

  for (const item of data.reveal) {
    if (!inRange(item.objectiveIndex)) continue;
    if (!item.prompt.trim() || !item.term.trim() || !item.meaning.trim()) {
      rejected.push({ reason: "reveal card is missing prompt, term or meaning" });
      continue;
    }
    if (item.term.trim().toLowerCase() === item.meaning.trim().toLowerCase()) {
      rejected.push({ reason: "reveal card gives the term as its own meaning" });
      continue;
    }
    cards.push({
      objectiveIndex: item.objectiveIndex,
      order: item.order,
      payload: {
        kind: "reveal",
        prompt: clamp(item.prompt, "prompt"),
        term: clamp(item.term, "term"),
        meaning: clamp(item.meaning, "meaning"),
        note: clamp(item.note, "note") || null,
      },
    });
  }

  for (const item of data.match) {
    if (!inRange(item.objectiveIndex)) continue;

    const pairs = item.pairs.map((p) => ({
      left: clamp(p.left, "left"),
      right: clamp(p.right, "right"),
    }));

    if (!item.instruction.trim() || pairs.length !== 4) {
      rejected.push({ reason: "match card needs an instruction and four pairs" });
      continue;
    }

    const lefts = pairs.map((p) => p.left.toLowerCase());
    const rights = pairs.map((p) => p.right.toLowerCase());

    if (new Set(lefts).size !== lefts.length) {
      rejected.push({ reason: "match card repeats an item on the left" });
      continue;
    }
    if (new Set(rights).size !== rights.length) {
      // Duplicated answers make the exercise unanswerable rather than hard.
      rejected.push({ reason: "match card repeats an answer on the right" });
      continue;
    }
    if (pairs.some((p) => p.left === p.right)) {
      rejected.push({ reason: "match card pairs an item with itself" });
      continue;
    }

    cards.push({
      objectiveIndex: item.objectiveIndex,
      order: item.order,
      payload: {
        kind: "match",
        instruction: clamp(item.instruction, "instruction"),
        pairs,
      },
    });
  }

  // Ties broken by objective so the sequence stays teachable when the model
  // reuses an order value.
  cards.sort((a, b) => a.order - b.order || a.objectiveIndex - b.objectiveIndex);

  return { cards, rejected };
}

const LESSON_BRIEF = `You are writing a short lesson for a Nigerian medical student, to be read on a phone before she is tested on the material.

You are teaching, not examining. Do not ask questions with a right answer; that happens elsewhere in the app.

Write each card to be read in under thirty seconds. Assume she is intelligent and time-poor: no throat-clearing, no "it is important to note that", no restating the objective back at her.

Ground everything in Nigerian practice. Where a drug, protocol or presentation differs from what a British or American textbook would say, say what is done in Nigeria and name the national guideline where you know it. Use the diseases she will actually meet: malaria, tuberculosis, HIV, sickle cell disease, typhoid, Lassa fever, and the obstetric emergencies.

Use generic drug names. Give doses only where a dose is the thing being taught, and give it exactly.

Card types, and when each earns its place:

- "teach": a short passage stating something she needs to know. Use it to introduce, to explain a mechanism, or to give a definition that the other card types cannot carry. Two to four sentences.
- "reveal": a flashcard. "prompt" is a question she should try to answer from memory; "term" is the short answer to that question; "meaning" explains it. Both term and meaning stay hidden until she chooses to check, so the prompt must be answerable on its own and must not contain the answer. Use for anything that is fundamentally a pair — a sign and what it indicates, a drug and its mechanism, a finding and its significance.
- "match": four pairs to connect. Use where four related items contrast usefully — four antimalarials and their mechanisms, four murmurs and their lesions. The four right-hand items must be genuinely confusable with each other, or the exercise teaches nothing.

Vary the types. A lesson that is six "teach" cards in a row is a wall of text with extra steps. Within each objective, aim for roughly half "teach" and half "reveal" or "match", so that reading alternates with doing.

Order the cards so that each one is comprehensible given only the ones before it.

Set objectiveIndex to the objective each card teaches, using the numbering given below.

Return three lists — teach, reveal and match — rather than one mixed list. Give every card an "order" giving its place in the finished lesson, counting from 0 across all three lists together, so that they interleave into a sensible reading sequence. Two cards must not share an order.

Where a field does not apply, return an empty string rather than omitting it. A teach card with no single line worth pulling out gets keyPoint: "".

Keep within these lengths — anything longer is trimmed, which can cut a sentence in half:
- heading: 80 characters. body: 700. keyPoint: 200.
- prompt: 200. term: 80. meaning: 300. note: 200.
- instruction: 120. Each pair: 60 characters on the left, 90 on the right.`;

export interface LessonResult {
  inserted: number;
  rejected: { reason: string }[];
  cacheHit: boolean;
}

function buildPrompt(context: TopicContext): string {
  return [
    `Write the lesson for "${context.topicName}".`,
    "",
    "Cover these objectives, and only these:",
    "",
    ...context.objectives.map((o, index) => `${index}. ${o.text}`),
    "",
    // Each objective becomes one lesson node on the path, so the card count
    // per objective *is* the length of a lesson. Two or three made a lesson
    // that ended before it started.
    `Write four to six cards for each objective — ${context.objectives.length * 4} to ${context.objectives.length * 6} in total. Every objective must get its own cards; do not skip one.`,
  ].join("\n");
}

export async function generateLesson(args: {
  userId: string;
  topicId: string;
  /**
   * Overrides the configured model. Used by the bulk script, which rotates
   * models as each one's daily free-tier quota runs out. The model that
   * actually wrote a lesson is stored on the row, so a bad batch can be
   * traced back to its source.
   */
  model?: string;
}): Promise<LessonResult> {
  const context = await loadTopicContext(args.topicId);
  if (!context) throw new Error(`Unknown topic: ${args.topicId}`);
  if (context.objectives.length === 0) {
    throw new Error(`Topic ${args.topicId} has no objectives to teach`);
  }

  const result = await callStructured({
    userId: args.userId,
    label: `lesson:${context.topicId}`,
    cachedSystem: buildCachedSystem(context),
    system: LESSON_BRIEF,
    prompt: buildPrompt(context),
    schema: lessonSchema,
    // Medium, not high. High cost roughly half a minute of extra latency per
    // lesson, spent on a task the model is not actually reasoning hard about —
    // it is writing explanation of material it knows, not solving something.
    // The safeguards that matter for teaching are the validation below and
    // the one-tap flag in the UI, not a larger thinking budget.
    effort: "medium",
    maxTokens: 16_000,
    model: args.model,
  });

  const { cards: accepted, rejected } = collectCards(
    result.data,
    context.objectives.length,
  );

  if (accepted.length === 0) {
    throw new Error(
      `Every card generated for ${args.topicId} was rejected: ` +
        rejected.map((r) => r.reason).join("; "),
    );
  }

  const inserted = await db.transaction(async (tx) => {
    const [lesson] = await tx
      .insert(lessons)
      .values({ topicId: context.topicId, model: result.model })
      .onConflictDoUpdate({
        target: lessons.topicId,
        set: { model: result.model },
      })
      .returning();

    // Replace rather than append. Unlike questions, a lesson is a sequence
    // meant to be read in order — appending a second attempt would leave her
    // reading the same material twice with no way to tell which is current.
    await tx.delete(lessonCards).where(eq(lessonCards.lessonId, lesson.id));

    await tx.insert(lessonCards).values(
      accepted.map((entry, index) => ({
        lessonId: lesson.id,
        orderIndex: index,
        objectiveIndex: entry.objectiveIndex,
        type: entry.payload.kind,
        payload: entry.payload,
      })),
    );

    return accepted.length;
  });

  return { inserted, rejected, cacheHit: result.usage.cachedTokens > 0 };
}
