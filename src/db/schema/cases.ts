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
  uuid,
} from "drizzle-orm/pg-core";

import { user } from "./auth";
import { topics } from "./curriculum";

/**
 * Simulated patients, for practising history taking.
 *
 * Cases are written ahead of time and shared, exactly like lesson cards and
 * for the same reason: writing one live is twenty seconds to two minutes of a
 * spinner, and she puts the phone down. A stored case also makes each turn of
 * the interview cheap, since the expensive part — inventing a consistent
 * patient — has already been paid for once.
 *
 * The case body is deliberately not shown to her. It is the answer key, and
 * every query that reaches these rows on her behalf must select around it: the
 * only field safe to render before she finishes is the presenting complaint.
 */
export const clinicalCases = pgTable(
  "clinical_cases",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    topicId: text("topic_id")
      .notNull()
      .references(() => topics.id, { onDelete: "cascade" }),
    /** The opening line she sees in the list, before starting. */
    presentingComplaint: text("presenting_complaint").notNull(),
    /** Shown alongside it, so a case is recognisable: "32, petty trader". */
    patientSummary: text("patient_summary").notNull(),
    /** The whole hidden case, as written by the model. Never sent to a client. */
    body: jsonb("body").notNull(),
    /** Which model wrote it, so a weak batch can be found and regenerated. */
    model: text("model").notNull(),
    createdAt: timestamp("created_at").defaultNow().notNull(),
  },
  (t) => [index("clinical_cases_topic_idx").on(t.topicId)],
);

export const caseSessionStatus = pgEnum("case_session_status", [
  "active",
  "presented",
  "abandoned",
]);

/**
 * One attempt at one case.
 *
 * Coverage and revealed clues are accumulated turn by turn rather than worked
 * out at the end. Recomputing them from the transcript would mean re-reading
 * the whole conversation through the model on every render, and they are
 * needed on every render — the coverage panel is live.
 */
export const caseSessions = pgTable(
  "case_sessions",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    userId: text("user_id")
      .notNull()
      .references(() => user.id, { onDelete: "cascade" }),
    caseId: uuid("case_id")
      .notNull()
      .references(() => clinicalCases.id, { onDelete: "cascade" }),
    status: caseSessionStatus("status").default("active").notNull(),
    /** Full turn history: [{ role, text, at }]. */
    transcript: jsonb("transcript").$type<CaseTurn[]>().default([]).notNull(),
    /** Section keys she has reached. Drives the live coverage panel. */
    coverage: jsonb("coverage").$type<string[]>().default([]).notNull(),
    /** Clues surfaced so far, so the patient does not re-reveal one. */
    cluesRevealed: jsonb("clues_revealed").$type<string[]>().default([]).notNull(),
    /** How many questions she has asked, against the per-encounter ceiling. */
    questionsAsked: integer("questions_asked").default(0).notNull(),
    /** Her written summary and differential, once she presents. */
    presentation: text("presentation"),
    /** 0..1, written when the encounter is marked. */
    score: real("score"),
    /** The examiner's verdict and the specific misses. */
    feedback: jsonb("feedback").$type<CaseFeedback | null>(),
    startedAt: timestamp("started_at").defaultNow().notNull(),
    endedAt: timestamp("ended_at"),
  },
  (t) => [index("case_sessions_user_idx").on(t.userId, t.startedAt)],
);

export type CaseTurn = {
  role: "student" | "patient";
  text: string;
  at: string;
};

export type CaseFeedback = {
  diagnosisCorrect: boolean;
  strengths: string[];
  missed: string[];
  verdict: string;
};

export const clinicalCasesRelations = relations(clinicalCases, ({ one }) => ({
  topic: one(topics, {
    fields: [clinicalCases.topicId],
    references: [topics.id],
  }),
}));

export const caseSessionsRelations = relations(caseSessions, ({ one }) => ({
  user: one(user, { fields: [caseSessions.userId], references: [user.id] }),
  clinicalCase: one(clinicalCases, {
    fields: [caseSessions.caseId],
    references: [clinicalCases.id],
  }),
}));
