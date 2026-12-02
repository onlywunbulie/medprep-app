import { relations } from "drizzle-orm";
import {
  index,
  integer,
  jsonb,
  pgEnum,
  pgTable,
  text,
  timestamp,
  unique,
  uuid,
} from "drizzle-orm/pg-core";

import { user } from "./auth";
import { topics } from "./curriculum";

/**
 * Teaching content — the half of the app that builds knowledge rather than
 * testing it.
 *
 * Everything here is model-written, and that is a sharper risk than it is for
 * questions. A wrong question gets caught: there is a correct answer, an
 * explanation, and a student who notices the two disagree. Teaching prose has
 * no answer key. If a card states the wrong dose, she learns the wrong dose.
 *
 * So three things are structural rather than optional: every card is
 * attributable to a curriculum objective, every card can be flagged in one
 * tap, and enough flags retire it automatically — the same correction loop the
 * question bank uses, for content where being wrong matters more.
 */

export const lessonCardType = pgEnum("lesson_card_type", [
  /** A short passage that states the thing to be learnt. */
  "teach",
  /** A term with its meaning hidden until tapped. Recognition before recall. */
  "reveal",
  /** Four pairs to connect. Association practice. */
  "match",
]);

export const lessonCardStatus = pgEnum("lesson_card_status", [
  "active",
  "flagged",
  "retired",
]);

/** One lesson per topic, holding that topic's cards in order. */
export const lessons = pgTable("lessons", {
  id: uuid("id").primaryKey().defaultRandom(),
  topicId: text("topic_id")
    .notNull()
    .unique()
    .references(() => topics.id, { onDelete: "cascade" }),
  /** Which model wrote it, so a bad batch can be traced to its source. */
  model: text("model").notNull(),
  createdAt: timestamp("created_at").defaultNow().notNull(),
});

export const lessonCards = pgTable(
  "lesson_cards",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    lessonId: uuid("lesson_id")
      .notNull()
      .references(() => lessons.id, { onDelete: "cascade" }),

    /** Position within the lesson. Teaching order is not arbitrary. */
    orderIndex: integer("order_index").notNull(),
    /**
     * Which of the topic's objectives this card teaches. This is what lets a
     * unit be built from objectives rather than from an arbitrary card count,
     * and what makes "where did this claim come from" answerable.
     */
    objectiveIndex: integer("objective_index").notNull(),

    type: lessonCardType("type").notNull(),
    /** Shape depends on `type`. See `LessonCardPayload`. */
    payload: jsonb("payload").$type<LessonCardPayload>().notNull(),

    status: lessonCardStatus("status").default("active").notNull(),
    createdAt: timestamp("created_at").defaultNow().notNull(),
  },
  (t) => [index("lesson_cards_lesson_idx").on(t.lessonId, t.orderIndex)],
);

/** A student reporting a card as wrong or unclear. Three retire it. */
export const lessonCardFlags = pgTable(
  "lesson_card_flags",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    cardId: uuid("card_id")
      .notNull()
      .references(() => lessonCards.id, { onDelete: "cascade" }),
    userId: text("user_id")
      .notNull()
      .references(() => user.id, { onDelete: "cascade" }),
    reason: text("reason"),
    createdAt: timestamp("created_at").defaultNow().notNull(),
  },
  // One flag per person per card, so a single frustrated student cannot
  // retire content on their own.
  (t) => [unique("lesson_card_flags_card_user_uq").on(t.cardId, t.userId)],
);

/**
 * Which parts of a lesson a student has worked through.
 *
 * Keyed on the objective rather than on card ids, deliberately. Cards are
 * model-written and get replaced wholesale when a lesson is regenerated;
 * objectives are seeded, curated and stable. Recording "she has done
 * objective 2 of this topic" therefore survives a regeneration, where a list
 * of finished card ids would silently reset her progress.
 */
export const lessonProgress = pgTable(
  "lesson_progress",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    userId: text("user_id")
      .notNull()
      .references(() => user.id, { onDelete: "cascade" }),
    topicId: text("topic_id")
      .notNull()
      .references(() => topics.id, { onDelete: "cascade" }),
    /** Position of the objective within the topic. */
    objectiveIndex: integer("objective_index").notNull(),
    completedAt: timestamp("completed_at").defaultNow().notNull(),
  },
  (t) => [
    unique("lesson_progress_user_topic_objective_uq").on(
      t.userId,
      t.topicId,
      t.objectiveIndex,
    ),
    index("lesson_progress_user_topic_idx").on(t.userId, t.topicId),
  ],
);

/** A passage that states what is to be learnt. */
export interface TeachCard {
  kind: "teach";
  heading: string;
  body: string;
  /** The one sentence worth remembering, if there is one. */
  keyPoint: string | null;
}

/**
 * A term whose meaning is hidden until tapped.
 *
 * The recognition step: seeing the term and retrieving the meaning before it
 * is shown is a weak act of recall, which is what makes it stick better than
 * reading the pair together.
 */
export interface RevealCard {
  kind: "reveal";
  /** Sets the scene: "In a child with severe malaria…". */
  prompt: string;
  term: string;
  meaning: string;
  note: string | null;
}

/** Four pairs to connect — drugs to mechanisms, organisms to diseases. */
export interface MatchCard {
  kind: "match";
  instruction: string;
  pairs: { left: string; right: string }[];
}

export type LessonCardPayload = TeachCard | RevealCard | MatchCard;

export const lessonsRelations = relations(lessons, ({ one, many }) => ({
  topic: one(topics, { fields: [lessons.topicId], references: [topics.id] }),
  cards: many(lessonCards),
}));

export const lessonCardsRelations = relations(lessonCards, ({ one, many }) => ({
  lesson: one(lessons, {
    fields: [lessonCards.lessonId],
    references: [lessons.id],
  }),
  flags: many(lessonCardFlags),
}));

export const lessonCardFlagsRelations = relations(lessonCardFlags, ({ one }) => ({
  card: one(lessonCards, {
    fields: [lessonCardFlags.cardId],
    references: [lessonCards.id],
  }),
  user: one(user, { fields: [lessonCardFlags.userId], references: [user.id] }),
}));
