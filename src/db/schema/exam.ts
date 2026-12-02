import { relations } from "drizzle-orm";
import {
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

/**
 * A mock professional examination: four papers, one verdict.
 *
 * Modelled as a session with components rather than four independent quizzes,
 * because the thing being practised is the aggregate. Nigerian professional
 * exams are passed or failed on the whole sitting, and a student who does not
 * know that a strong MCQ paper can carry a weak viva is missing something
 * about the exam she is preparing for.
 *
 * Each component is timed separately and marked immediately, so she learns
 * where she stands paper by paper — but the pass is only computed when all
 * four are done.
 */

export const examComponentKind = pgEnum("exam_component_kind", [
  "mcq",
  "theory",
  "practical",
  "viva",
]);

export const examSessionStatus = pgEnum("exam_session_status", [
  "in_progress",
  "completed",
  "abandoned",
]);

export const examSessions = pgTable(
  "exam_sessions",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    userId: text("user_id")
      .notNull()
      .references(() => user.id, { onDelete: "cascade" }),
    /** The year she sat it at, since the paper is drawn from that level. */
    level: integer("level").notNull(),

    status: examSessionStatus("status").default("in_progress").notNull(),
    /** Weighted aggregate, 0..1. Null until every component is marked. */
    score: real("score"),

    startedAt: timestamp("started_at").defaultNow().notNull(),
    completedAt: timestamp("completed_at"),
  },
  (t) => [index("exam_sessions_user_idx").on(t.userId, t.startedAt)],
);

export const examComponents = pgTable(
  "exam_components",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    sessionId: uuid("session_id")
      .notNull()
      .references(() => examSessions.id, { onDelete: "cascade" }),
    kind: examComponentKind("kind").notNull(),

    /**
     * When she opened the paper. The clock is enforced against this rather
     * than against anything the browser reports, so closing the tab and
     * coming back does not buy extra time.
     */
    startedAt: timestamp("started_at"),
    completedAt: timestamp("completed_at"),

    /** 0..1 on this paper alone. Null until it is marked. */
    score: real("score"),
    /** What she was asked and what she answered, for review afterwards. */
    detail: jsonb("detail").$type<ComponentDetail>(),
  },
  (t) => [unique("exam_components_session_kind_uq").on(t.sessionId, t.kind)],
);

/** Per-item record, so a finished paper can be read back rather than just scored. */
export interface ComponentDetail {
  items: {
    prompt: string;
    answer: string;
    /** 0..1 for this item. */
    score: number;
    /** What the marker said, where there is a marker. */
    feedback?: string;
  }[];
  /** Set when the clock ran out rather than her submitting. */
  timedOut?: boolean;
  /** MCQ paper: the question ids she was given, saved when it opened. */
  paper?: string[];
}

export const examSessionsRelations = relations(
  examSessions,
  ({ one, many }) => ({
    user: one(user, { fields: [examSessions.userId], references: [user.id] }),
    components: many(examComponents),
  }),
);

export const examComponentsRelations = relations(examComponents, ({ one }) => ({
  session: one(examSessions, {
    fields: [examComponents.sessionId],
    references: [examSessions.id],
  }),
}));
