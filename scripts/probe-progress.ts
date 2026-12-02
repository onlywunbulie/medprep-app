/**
 * Runs the progress-dashboard queries against the real database.
 *
 * They lean on hand-written SQL — a HAVING clause, a timezone-shifted
 * `to_char` grouping, `make_interval` — none of which typecheck can vouch for.
 *
 *   npx tsx --env-file=.env.local scripts/probe-progress.ts [userId]
 */
import { sql } from "drizzle-orm";

import { closePool, db } from "../src/db";
import {
  dailyActivity,
  progressSummary,
  topicAccuracy,
} from "../src/lib/learning/progress";

/**
 * Defaults to whoever has answered the most, because an account with no
 * attempts exercises none of the aggregation this script exists to check.
 */
async function busiestUser(): Promise<string | null> {
  const result = await db.execute<{ user_id: string }>(
    sql`select user_id from attempts group by user_id order by count(*) desc limit 1`,
  );
  return result.rows[0]?.user_id ?? null;
}

async function main() {
  const userId = process.argv[2] ?? (await busiestUser());
  if (!userId) {
    console.log("No attempts recorded yet — nothing to aggregate.");
    return;
  }
  console.log(`user: ${userId}\n`);

  console.log("summary:", await progressSummary(userId));

  const weak = await topicAccuracy(userId);
  console.log(`\ntopic accuracy rows: ${weak.length}`);
  for (const topic of weak.slice(0, 10)) {
    console.log(
      `  ${topic.topicName.slice(0, 40).padEnd(42)} ` +
        `n=${topic.attemptCount} acc=${topic.accuracy.toFixed(2)}`,
    );
  }

  const activity = await dailyActivity(userId, "Africa/Lagos", 28);
  console.log(`\nactive days in last 28: ${activity.length}`);
  console.log(activity.slice(0, 5));
}

main()
  .then(closePool)
  .catch((error) => {
    console.error(error);
    process.exit(1);
  });
