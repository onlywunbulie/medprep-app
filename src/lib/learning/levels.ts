import { sql } from "drizzle-orm";

import { phases, topics } from "@/db/schema";

/**
 * Whether a topic is taught at a university level.
 *
 * A topic's own levels win when set (200L and 300L split one phase's topics;
 * 500L and 600L split its courses); otherwise every level of its phase.
 * Needs `topics` and `phases` in the query.
 */
export function taughtAt(level: number) {
  return sql`${level} = ANY(coalesce(${topics.levels}, ${phases.levels}))`;
}
