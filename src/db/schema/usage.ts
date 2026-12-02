import { relations } from "drizzle-orm";
import {
  bigint,
  date,
  index,
  integer,
  pgTable,
  text,
  timestamp,
  unique,
  uuid,
} from "drizzle-orm/pg-core";

import { user } from "./auth";

/**
 * What each account has spent on model calls, per day, per feature.
 *
 * This exists to make runaway spend impossible rather than unlikely. Every
 * model call in the app is metered here before and after it runs, so a retry
 * loop, a stuck client, or a browser tab left open on the viva screen hits a
 * ceiling instead of a credit card.
 *
 * Kept per (user, day, feature) rather than one row per call: it is enough to
 * enforce a budget and enough to answer "what is expensive", without turning
 * into an unbounded log nobody prunes.
 */
export const aiUsage = pgTable(
  "ai_usage",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    userId: text("user_id")
      .notNull()
      .references(() => user.id, { onDelete: "cascade" }),

    /**
     * UTC calendar day. Deliberately not her local day — a budget is an
     * operational guard, and it resetting at a predictable moment matters
     * more than it lining up with her sense of "today".
     */
    day: date("day").notNull(),

    /** The `label` passed to `callStructured`, minus its variable suffix. */
    feature: text("feature").notNull(),

    calls: integer("calls").default(0).notNull(),
    inputTokens: bigint("input_tokens", { mode: "number" })
      .default(0)
      .notNull(),
    outputTokens: bigint("output_tokens", { mode: "number" })
      .default(0)
      .notNull(),
    cachedTokens: bigint("cached_tokens", { mode: "number" })
      .default(0)
      .notNull(),

    /**
     * Estimated spend in millionths of a US dollar. Integer arithmetic
     * because floating-point money accumulated over thousands of rows drifts,
     * and this number gates access.
     */
    costMicros: bigint("cost_micros", { mode: "number" }).default(0).notNull(),

    updatedAt: timestamp("updated_at").defaultNow().notNull(),
  },
  (t) => [
    unique("ai_usage_user_day_feature_uq").on(t.userId, t.day, t.feature),
    // The budget check is "everything this user spent today".
    index("ai_usage_user_day_idx").on(t.userId, t.day),
  ],
);

export const aiUsageRelations = relations(aiUsage, ({ one }) => ({
  user: one(user, { fields: [aiUsage.userId], references: [user.id] }),
}));
