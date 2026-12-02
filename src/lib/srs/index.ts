import {
  createEmptyCard,
  fsrs,
  generatorParameters,
  Rating,
  State,
  type Card,
  type Grade,
} from "ts-fsrs";

import type { reviews } from "@/db/schema";

/**
 * Spaced repetition scheduling, wrapping ts-fsrs.
 *
 * FSRS is used rather than SM-2 because it schedules from a fitted memory
 * model instead of fixed multipliers, which matters over a long revision
 * period where SM-2 tends to over-review easy material.
 *
 * This module owns the mapping between the library's `Card` and our `reviews`
 * row, so column names and enum spellings live in exactly one place.
 */

const scheduler = fsrs(
  generatorParameters({
    // Aim to recall 90% of due cards. Higher means more reviews per day; for
    // exam preparation the extra repetition is the point.
    request_retention: 0.9,
    // Spread due dates slightly so a big generation batch does not all fall
    // due on the same evening.
    enable_fuzz: true,
  }),
);

export type ReviewRow = typeof reviews.$inferSelect;
export type AnswerGrade = "again" | "hard" | "good" | "easy";

const GRADE_TO_RATING: Record<AnswerGrade, Grade> = {
  again: Rating.Again,
  hard: Rating.Hard,
  good: Rating.Good,
  easy: Rating.Easy,
};

const STATE_TO_DB: Record<State, ReviewRow["state"]> = {
  [State.New]: "new",
  [State.Learning]: "learning",
  [State.Review]: "review",
  [State.Relearning]: "relearning",
};

const DB_TO_STATE: Record<ReviewRow["state"], State> = {
  new: State.New,
  learning: State.Learning,
  review: State.Review,
  relearning: State.Relearning,
};

/** The card fields we persist, ready to spread into an insert or update. */
export interface CardFields {
  due: Date;
  stability: number;
  difficulty: number;
  elapsedDays: number;
  scheduledDays: number;
  learningSteps: number;
  reps: number;
  lapses: number;
  state: ReviewRow["state"];
  lastReview: Date | null;
}

export function toCardFields(card: Card): CardFields {
  return {
    due: card.due,
    stability: card.stability,
    difficulty: card.difficulty,
    elapsedDays: card.elapsed_days,
    scheduledDays: card.scheduled_days,
    learningSteps: card.learning_steps,
    reps: card.reps,
    lapses: card.lapses,
    state: STATE_TO_DB[card.state],
    lastReview: card.last_review ?? null,
  };
}

function toCard(row: ReviewRow): Card {
  return {
    due: row.due,
    stability: row.stability,
    difficulty: row.difficulty,
    elapsed_days: row.elapsedDays,
    scheduled_days: row.scheduledDays,
    learning_steps: row.learningSteps,
    reps: row.reps,
    lapses: row.lapses,
    state: DB_TO_STATE[row.state],
    last_review: row.lastReview ?? undefined,
  };
}

/** A brand new card, due immediately. */
export function newCardFields(now = new Date()): CardFields {
  return toCardFields(createEmptyCard(now));
}

/** Applies a grade to an existing card (or a new one) and returns the next state. */
export function schedule(
  row: ReviewRow | null,
  grade: AnswerGrade,
  now = new Date(),
): CardFields {
  const card = row ? toCard(row) : createEmptyCard(now);
  const { card: next } = scheduler.next(card, now, GRADE_TO_RATING[grade]);
  return toCardFields(next);
}

/**
 * Turns a selection-question outcome into an FSRS grade.
 *
 * Speed is used as a proxy for confidence: a correct answer that took a long
 * time signals recall that was effortful and should come back sooner. The
 * threshold is deliberately generous — reading a clinical vignette takes time
 * that has nothing to do with how well the fact is known.
 */
export function gradeFromOutcome(
  correct: boolean,
  latencyMs: number | null,
): AnswerGrade {
  if (!correct) return "again";
  if (latencyMs === null) return "good";
  if (latencyMs < 8_000) return "easy";
  if (latencyMs > 45_000) return "hard";
  return "good";
}
