import { relations } from "drizzle-orm";
import {
  date,
  index,
  integer,
  pgEnum,
  pgTable,
  text,
  timestamp,
  unique,
  uuid,
} from "drizzle-orm/pg-core";

import { user } from "./auth";

/**
 * Social features are deferred out of v1 — no UI, no API routes, no privacy
 * controls yet. The tables ship now so that adding them later is an additive
 * migration rather than a reshaping of live user data.
 */

export const friendshipStatus = pgEnum("friendship_status", [
  "pending",
  "accepted",
  "blocked",
]);

export const friendships = pgTable(
  "friendships",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    requesterId: text("requester_id")
      .notNull()
      .references(() => user.id, { onDelete: "cascade" }),
    addresseeId: text("addressee_id")
      .notNull()
      .references(() => user.id, { onDelete: "cascade" }),
    status: friendshipStatus("status").default("pending").notNull(),
    createdAt: timestamp("created_at").defaultNow().notNull(),
    respondedAt: timestamp("responded_at"),
  },
  (t) => [
    unique("friendships_pair_uq").on(t.requesterId, t.addresseeId),
    index("friendships_addressee_idx").on(t.addresseeId, t.status),
  ],
);

export const achievements = pgTable(
  "achievements",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    userId: text("user_id")
      .notNull()
      .references(() => user.id, { onDelete: "cascade" }),
    /** Stable identifier, e.g. "streak_30" or "course_complete.medicine". */
    kind: text("kind").notNull(),
    title: text("title").notNull(),
    description: text("description").notNull(),
    earnedAt: timestamp("earned_at").defaultNow().notNull(),
  },
  (t) => [unique("achievements_user_kind_uq").on(t.userId, t.kind)],
);

export const leaderboardPeriod = pgEnum("leaderboard_period", [
  "daily",
  "weekly",
  "all_time",
]);

export const leaderboardEntries = pgTable(
  "leaderboard_entries",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    userId: text("user_id")
      .notNull()
      .references(() => user.id, { onDelete: "cascade" }),
    period: leaderboardPeriod("period").notNull(),
    /** First day of the period, in the user's timezone. */
    periodStart: date("period_start").notNull(),
    points: integer("points").default(0).notNull(),
    updatedAt: timestamp("updated_at").defaultNow().notNull(),
  },
  (t) => [
    unique("leaderboard_user_period_uq").on(t.userId, t.period, t.periodStart),
    index("leaderboard_ranking_idx").on(t.period, t.periodStart, t.points),
  ],
);

export const friendshipsRelations = relations(friendships, ({ one }) => ({
  requester: one(user, {
    fields: [friendships.requesterId],
    references: [user.id],
  }),
  addressee: one(user, {
    fields: [friendships.addresseeId],
    references: [user.id],
  }),
}));

export const achievementsRelations = relations(achievements, ({ one }) => ({
  user: one(user, { fields: [achievements.userId], references: [user.id] }),
}));
