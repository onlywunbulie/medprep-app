import { relations } from "drizzle-orm";
import {
  boolean,
  index,
  integer,
  jsonb,
  pgEnum,
  pgTable,
  text,
  timestamp,
  uuid,
} from "drizzle-orm/pg-core";

import { user } from "./auth";
import { objectives, topics } from "./curriculum";
import { uploads } from "./uploads";

/**
 * The question bank. Question types mirror the formats Nigerian professional
 * exams actually use: single-best-answer and true/false on the written paper,
 * short-answer and essay on the theory paper, image identification for
 * OSPE/OSCE stations, and viva prompts for the oral.
 */

export const questionType = pgEnum("question_type", [
  "mcq",
  "true_false",
  "saq",
  "essay",
  "viva",
  "image_id",
]);

export const questionSource = pgEnum("question_source", [
  "generated",
  "user_upload",
]);

export const questionStatus = pgEnum("question_status", [
  "active",
  "flagged",
  "retired",
]);

/**
 * Openly-licensed medical illustrations (Servier Medical Art CC-BY 4.0,
 * Wikimedia Commons). Licence and attribution are non-nullable because the
 * UI renders a credit line under every image — that is the licence condition,
 * not a nicety.
 */
export const diagrams = pgTable(
  "diagrams",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    title: text("title").notNull(),
    /** R2 key for a mirrored copy; we do not hotlink third-party servers. */
    storageKey: text("storage_key").notNull(),
    /** Where it came from, e.g. "Servier Medical Art". */
    source: text("source").notNull(),
    sourceUrl: text("source_url").notNull(),
    licence: text("licence").notNull(),
    licenceUrl: text("licence_url").notNull(),
    attribution: text("attribution").notNull(),
    topicId: text("topic_id").references(() => topics.id, {
      onDelete: "set null",
    }),
    /** Free-text labels for lookup during question generation. */
    tags: text("tags").array().default([]).notNull(),
    createdAt: timestamp("created_at").defaultNow().notNull(),
  },
  (t) => [index("diagrams_topic_idx").on(t.topicId)],
);

export const questions = pgTable(
  "questions",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    topicId: text("topic_id")
      .notNull()
      .references(() => topics.id, { onDelete: "cascade" }),
    objectiveId: text("objective_id").references(() => objectives.id, {
      onDelete: "set null",
    }),
    type: questionType("type").notNull(),
    source: questionSource("source").notNull(),
    status: questionStatus("status").default("active").notNull(),

    /**
     * Null means the question is part of the shared bank. Set means it was
     * generated from that user's own upload and only they may ever see it.
     */
    ownerUserId: text("owner_user_id").references(() => user.id, {
      onDelete: "cascade",
    }),
    uploadId: uuid("upload_id").references(() => uploads.id, {
      onDelete: "cascade",
    }),

    stem: text("stem").notNull(),
    /**
     * Written at generation time, not on demand — she should never wait for a
     * model call to find out why she got something wrong.
     */
    explanation: text("explanation").notNull(),
    /** Expected answer for saq/essay/viva; null for selection questions. */
    modelAnswer: text("model_answer"),
    /** Marking criteria for theory grading: [{ criterion, marks }]. */
    rubric: jsonb("rubric").$type<RubricCriterion[]>(),
    /** 1 (recall) to 5 (synthesis under exam pressure). */
    difficulty: integer("difficulty").default(3).notNull(),
    diagramId: uuid("diagram_id").references(() => diagrams.id, {
      onDelete: "set null",
    }),

    /** Which model wrote it, so a bad batch can be traced and retired. */
    generatedByModel: text("generated_by_model"),
    createdAt: timestamp("created_at").defaultNow().notNull(),
  },
  (t) => [
    index("questions_topic_idx").on(t.topicId),
    index("questions_owner_idx").on(t.ownerUserId),
    index("questions_type_status_idx").on(t.type, t.status),
  ],
);

export type RubricCriterion = {
  criterion: string;
  marks: number;
};

export const questionOptions = pgTable(
  "question_options",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    questionId: uuid("question_id")
      .notNull()
      .references(() => questions.id, { onDelete: "cascade" }),
    /** "A".."E" for MCQ; "True"/"False" for true_false. */
    label: text("label").notNull(),
    text: text("text").notNull(),
    isCorrect: boolean("is_correct").default(false).notNull(),
    /**
     * Why this distractor is wrong. Shown after answering — for exam prep,
     * ruling out the near-misses is most of the learning.
     */
    rationale: text("rationale"),
    orderIndex: integer("order_index").notNull(),
  },
  (t) => [index("question_options_question_idx").on(t.questionId)],
);

/**
 * The correction loop. AI-generated medical content can be confidently wrong,
 * so flagging exists from the first milestone rather than being retrofitted.
 */
export const questionFlags = pgTable(
  "question_flags",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    questionId: uuid("question_id")
      .notNull()
      .references(() => questions.id, { onDelete: "cascade" }),
    userId: text("user_id")
      .notNull()
      .references(() => user.id, { onDelete: "cascade" }),
    reason: text("reason").notNull(),
    note: text("note"),
    createdAt: timestamp("created_at").defaultNow().notNull(),
    resolvedAt: timestamp("resolved_at"),
  },
  (t) => [index("question_flags_question_idx").on(t.questionId)],
);

export const questionsRelations = relations(questions, ({ one, many }) => ({
  topic: one(topics, { fields: [questions.topicId], references: [topics.id] }),
  objective: one(objectives, {
    fields: [questions.objectiveId],
    references: [objectives.id],
  }),
  diagram: one(diagrams, {
    fields: [questions.diagramId],
    references: [diagrams.id],
  }),
  upload: one(uploads, {
    fields: [questions.uploadId],
    references: [uploads.id],
  }),
  options: many(questionOptions),
  flags: many(questionFlags),
}));

export const questionOptionsRelations = relations(
  questionOptions,
  ({ one }) => ({
    question: one(questions, {
      fields: [questionOptions.questionId],
      references: [questions.id],
    }),
  }),
);

export const questionFlagsRelations = relations(questionFlags, ({ one }) => ({
  question: one(questions, {
    fields: [questionFlags.questionId],
    references: [questions.id],
  }),
  user: one(user, { fields: [questionFlags.userId], references: [user.id] }),
}));
