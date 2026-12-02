import { relations } from "drizzle-orm";
import {
  integer,
  pgTable,
  real,
  text,
  timestamp,
  unique,
  uuid,
} from "drizzle-orm/pg-core";

import { user } from "./auth";
import { courses } from "./curriculum";

/**
 * Skipping a course by examination.
 *
 * The roadmap is strictly sequential, which is right for material she has not
 * met — and wrong for material she already knows. A final-year student
 * repeating Internal Medicine to reach Surgery would abandon the app, so there
 * is a way past: sit a harder, longer paper on the course and, if she clears
 * it, move on.
 *
 * Recorded as its own fact rather than by marking every topic passed. Those
 * are different claims — "she demonstrated command of this course in one
 * sitting" is not "she worked through all twenty-three topics" — and
 * conflating them would corrupt her weak-area statistics and her review
 * schedule with topics she never actually studied.
 */
export const courseChallenges = pgTable(
  "course_challenges",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    userId: text("user_id")
      .notNull()
      .references(() => user.id, { onDelete: "cascade" }),
    courseId: text("course_id")
      .notNull()
      .references(() => courses.id, { onDelete: "cascade" }),

    /** 0..1 on the attempt that decided it. */
    score: real("score").notNull(),
    questionCount: integer("question_count").notNull(),
    /** Null while an attempt is in progress; set when she clears it. */
    passedAt: timestamp("passed_at"),
    attemptedAt: timestamp("attempted_at").defaultNow().notNull(),
  },
  // One row per attempt would be a fuller record, but the only question the
  // roadmap asks is "has she cleared this course", so the latest attempt wins.
  (t) => [unique("course_challenges_user_course_uq").on(t.userId, t.courseId)],
);

export const courseChallengesRelations = relations(
  courseChallenges,
  ({ one }) => ({
    user: one(user, {
      fields: [courseChallenges.userId],
      references: [user.id],
    }),
    course: one(courses, {
      fields: [courseChallenges.courseId],
      references: [courses.id],
    }),
  }),
);
