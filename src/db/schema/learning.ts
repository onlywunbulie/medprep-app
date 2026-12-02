import { relations } from "drizzle-orm";
import {
  date,
  index,
  integer,
  jsonb,
  pgEnum,
  pgTable,
  real,
  text,
  timestamp,
  unique,
  uuid,
} from "drizzle-orm/pg-core";

import { user } from "./auth";
import { courses, topics } from "./curriculum";
import { questions, type RubricCriterion } from "./content";

/** Per-user settings that shape what she is shown and quizzed on. */
export const userProfile = pgTable("user_profile", {
  userId: text("user_id")
    .primaryKey()
    .references(() => user.id, { onDelete: "cascade" }),
  /** University level: 100 through 600. Selectable and changeable at any time. */
  level: integer("level").default(500).notNull(),
  school: text("school"),
  /** How many reviews a day counts as keeping the streak alive. */
  dailyGoal: integer("daily_goal").default(20).notNull(),
  timezone: text("timezone").default("Africa/Lagos").notNull(),
  createdAt: timestamp("created_at").defaultNow().notNull(),
  updatedAt: timestamp("updated_at").defaultNow().notNull(),
});

/** Courses she has opted into, which drives her review queue and topic paths. */
export const enrolments = pgTable(
  "enrolments",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    userId: text("user_id")
      .notNull()
      .references(() => user.id, { onDelete: "cascade" }),
    courseId: text("course_id")
      .notNull()
      .references(() => courses.id, { onDelete: "cascade" }),
    createdAt: timestamp("created_at").defaultNow().notNull(),
  },
  (t) => [unique("enrolments_user_course_uq").on(t.userId, t.courseId)],
);

export const fsrsState = pgEnum("fsrs_state", [
  "new",
  "learning",
  "review",
  "relearning",
]);

/**
 * FSRS scheduling state, one row per (user, question). Column names mirror the
 * `ts-fsrs` Card fields so the mapping in `src/lib/srs/` stays mechanical.
 */
export const reviews = pgTable(
  "reviews",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    userId: text("user_id")
      .notNull()
      .references(() => user.id, { onDelete: "cascade" }),
    questionId: uuid("question_id")
      .notNull()
      .references(() => questions.id, { onDelete: "cascade" }),

    due: timestamp("due").notNull(),
    stability: real("stability").default(0).notNull(),
    difficulty: real("difficulty").default(0).notNull(),
    elapsedDays: integer("elapsed_days").default(0).notNull(),
    scheduledDays: integer("scheduled_days").default(0).notNull(),
    /** FSRS v5 tracks progress through the learning steps on the card. */
    learningSteps: integer("learning_steps").default(0).notNull(),
    reps: integer("reps").default(0).notNull(),
    lapses: integer("lapses").default(0).notNull(),
    state: fsrsState("state").default("new").notNull(),
    lastReview: timestamp("last_review"),

    createdAt: timestamp("created_at").defaultNow().notNull(),
    updatedAt: timestamp("updated_at").defaultNow().notNull(),
  },
  (t) => [
    unique("reviews_user_question_uq").on(t.userId, t.questionId),
    // The review queue is "my cards, due before now, soonest first".
    index("reviews_user_due_idx").on(t.userId, t.due),
  ],
);

export const attemptGrade = pgEnum("attempt_grade", [
  "again",
  "hard",
  "good",
  "easy",
]);

/**
 * Every answer she gives, kept permanently. This is what the weak-area
 * dashboard reads, and what makes "quiz me on what I keep getting wrong"
 * a query rather than a guess.
 */
export const attempts = pgTable(
  "attempts",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    userId: text("user_id")
      .notNull()
      .references(() => user.id, { onDelete: "cascade" }),
    questionId: uuid("question_id")
      .notNull()
      .references(() => questions.id, { onDelete: "cascade" }),
    topicId: text("topic_id")
      .notNull()
      .references(() => topics.id, { onDelete: "cascade" }),

    /** Selected option id for mcq/true_false; free text for theory and viva. */
    selectedOptionId: uuid("selected_option_id"),
    responseText: text("response_text"),

    /** 0..1. Binary for selection questions, fractional for rubric grading. */
    score: real("score").notNull(),
    /** How she rated recall, fed into FSRS. */
    grade: attemptGrade("grade"),
    /** Milliseconds from question shown to answer submitted. */
    latencyMs: integer("latency_ms"),

    /** Per-criterion marks and comments from the theory grader. */
    feedback: jsonb("feedback").$type<GradedCriterion[]>(),

    createdAt: timestamp("created_at").defaultNow().notNull(),
  },
  (t) => [
    index("attempts_user_created_idx").on(t.userId, t.createdAt),
    index("attempts_user_topic_idx").on(t.userId, t.topicId),
  ],
);

export type GradedCriterion = RubricCriterion & {
  awarded: number;
  comment: string;
};

/**
 * Streaks. `freezesRemaining` implements the two-day grace allowance — a
 * missed day on a ward rotation should not erase two months of consistency.
 */
export const streaks = pgTable("streaks", {
  userId: text("user_id")
    .primaryKey()
    .references(() => user.id, { onDelete: "cascade" }),
  current: integer("current").default(0).notNull(),
  longest: integer("longest").default(0).notNull(),
  /** Local date, not a timestamp — "did she study today" is a calendar question. */
  lastActiveDate: date("last_active_date"),
  freezesRemaining: integer("freezes_remaining").default(2).notNull(),
  freezesRefreshedAt: date("freezes_refreshed_at"),
  updatedAt: timestamp("updated_at").defaultNow().notNull(),
});

export const vivaSessionStatus = pgEnum("viva_session_status", [
  "active",
  "completed",
  "abandoned",
]);

/** A viva is a conversation, so it gets a session row plus a transcript. */
export const vivaSessions = pgTable(
  "viva_sessions",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    userId: text("user_id")
      .notNull()
      .references(() => user.id, { onDelete: "cascade" }),
    topicId: text("topic_id")
      .notNull()
      .references(() => topics.id, { onDelete: "cascade" }),
    status: vivaSessionStatus("status").default("active").notNull(),
    /** Full turn history: [{ role, text, audioKey? }]. */
    transcript: jsonb("transcript").$type<VivaTurn[]>().default([]).notNull(),
    /** 0..1, written once the examiner closes the session. */
    score: real("score"),
    /** The examiner's closing verdict, in the register a real examiner uses. */
    summary: text("summary"),
    startedAt: timestamp("started_at").defaultNow().notNull(),
    endedAt: timestamp("ended_at"),
  },
  (t) => [index("viva_sessions_user_idx").on(t.userId, t.startedAt)],
);

export type VivaTurn = {
  role: "examiner" | "candidate";
  text: string;
  /** R2 key of the recorded audio, when the turn was spoken rather than typed. */
  audioKey?: string;
  at: string;
};

export const userProfileRelations = relations(userProfile, ({ one }) => ({
  user: one(user, { fields: [userProfile.userId], references: [user.id] }),
}));

export const enrolmentsRelations = relations(enrolments, ({ one }) => ({
  user: one(user, { fields: [enrolments.userId], references: [user.id] }),
  course: one(courses, {
    fields: [enrolments.courseId],
    references: [courses.id],
  }),
}));

export const reviewsRelations = relations(reviews, ({ one }) => ({
  user: one(user, { fields: [reviews.userId], references: [user.id] }),
  question: one(questions, {
    fields: [reviews.questionId],
    references: [questions.id],
  }),
}));

export const attemptsRelations = relations(attempts, ({ one }) => ({
  user: one(user, { fields: [attempts.userId], references: [user.id] }),
  question: one(questions, {
    fields: [attempts.questionId],
    references: [questions.id],
  }),
  topic: one(topics, { fields: [attempts.topicId], references: [topics.id] }),
}));

export const vivaSessionsRelations = relations(vivaSessions, ({ one }) => ({
  user: one(user, { fields: [vivaSessions.userId], references: [user.id] }),
  topic: one(topics, {
    fields: [vivaSessions.topicId],
    references: [topics.id],
  }),
}));
