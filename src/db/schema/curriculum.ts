import { relations } from "drizzle-orm";
import {
  index,
  integer,
  pgEnum,
  pgTable,
  text,
  timestamp,
} from "drizzle-orm/pg-core";

/**
 * The curriculum tree: phase -> course -> topic -> objective.
 *
 * IDs are deterministic dotted slugs ("clinical.medicine.cardiology") rather
 * than random UUIDs so that re-running the seed is idempotent and so that
 * foreign keys are readable when debugging a query by eye.
 */

/** The four professional-exam checkpoints of the Nigerian MBBS. */
export const examLevel = pgEnum("exam_level", [
  "first_mb",
  "second_mb",
  "third_mb",
  "final_mb",
]);

export const phases = pgTable("phases", {
  id: text("id").primaryKey(),
  name: text("name").notNull(),
  /** The professional exam this phase terminates in. */
  exam: examLevel("exam").notNull(),
  /** University levels covered, e.g. [500, 600] for the clinical phase. */
  levels: integer("levels").array().notNull(),
  description: text("description"),
  orderIndex: integer("order_index").notNull(),
});

export const courses = pgTable(
  "courses",
  {
    id: text("id").primaryKey(),
    phaseId: text("phase_id")
      .notNull()
      .references(() => phases.id, { onDelete: "cascade" }),
    name: text("name").notNull(),
    /** Short label for dense UI, e.g. "O&G". */
    shortName: text("short_name"),
    description: text("description"),
    orderIndex: integer("order_index").notNull(),
  },
  (t) => [index("courses_phase_idx").on(t.phaseId)],
);

export const topics = pgTable(
  "topics",
  {
    id: text("id").primaryKey(),
    courseId: text("course_id")
      .notNull()
      .references(() => courses.id, { onDelete: "cascade" }),
    name: text("name").notNull(),
    description: text("description"),
    /**
     * Position in the course's learning path. The Duolingo-style path unlocks
     * topics in this order as retention thresholds are met.
     */
    orderIndex: integer("order_index").notNull(),
    /**
     * University levels this topic is taught at, when narrower than its
     * phase: 200L and 300L share one phase but split its topics. Null means
     * every level of the phase.
     */
    levels: integer("levels").array(),
    createdAt: timestamp("created_at").defaultNow().notNull(),
  },
  (t) => [index("topics_course_idx").on(t.courseId)],
);

/**
 * Learning objectives are what question generation is actually grounded in —
 * a generated question cites the objective it tests, which is what keeps the
 * bank aligned to the syllabus instead of drifting into trivia.
 */
export const objectives = pgTable(
  "objectives",
  {
    id: text("id").primaryKey(),
    topicId: text("topic_id")
      .notNull()
      .references(() => topics.id, { onDelete: "cascade" }),
    text: text("text").notNull(),
    orderIndex: integer("order_index").notNull(),
  },
  (t) => [index("objectives_topic_idx").on(t.topicId)],
);

export const phasesRelations = relations(phases, ({ many }) => ({
  courses: many(courses),
}));

export const coursesRelations = relations(courses, ({ one, many }) => ({
  phase: one(phases, { fields: [courses.phaseId], references: [phases.id] }),
  topics: many(topics),
}));

export const topicsRelations = relations(topics, ({ one, many }) => ({
  course: one(courses, { fields: [topics.courseId], references: [courses.id] }),
  objectives: many(objectives),
}));

export const objectivesRelations = relations(objectives, ({ one }) => ({
  topic: one(topics, { fields: [objectives.topicId], references: [topics.id] }),
}));
