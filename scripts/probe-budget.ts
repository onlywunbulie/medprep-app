/**
 * Exercises the spend guard against the real database, without spending
 * anything: writes synthetic usage, checks the ceiling trips, then cleans up.
 *
 * Worth running after any change to `budget.ts`. The guard is the thing
 * standing between a bug and a bill, and its logic lives in SQL aggregation
 * that typecheck cannot vouch for.
 *
 *   npx tsx --env-file=.env.local scripts/probe-budget.ts
 */
import { and, eq } from "drizzle-orm";

import { closePool, db } from "../src/db";
import { aiUsage, user } from "../src/db/schema";
import {
  assertWithinBudget,
  estimateCostMicros,
  featureOf,
  recordUsage,
  spentToday,
} from "../src/lib/ai/budget";
import { BudgetExceededError } from "../src/lib/ai/errors";

const FEATURE = "probe-budget";

async function main() {
  const [account] = await db.select({ id: user.id }).from(user).limit(1);
  if (!account) {
    console.error("No accounts exist yet — sign up in the app first.");
    process.exit(1);
  }

  console.log(`billing account: ${account.id}\n`);

  console.log(
    "cost of a typical viva turn (1.5k in, 17k out):",
    `$${(estimateCostMicros({ inputTokens: 1_500, outputTokens: 17_000 }) / 1_000_000).toFixed(4)}`,
  );
  console.log("featureOf('explain:clinical.medicine.malaria') =", featureOf("explain:clinical.medicine.malaria"));

  const before = await spentToday(account.id);
  console.log(
    `\nspent today: $${(before.spentMicros / 1_000_000).toFixed(4)} ` +
      `of $${(before.ceilingMicros / 1_000_000).toFixed(2)}`,
  );

  console.log("\nrecording two synthetic calls…");
  await recordUsage(account.id, FEATURE, {
    inputTokens: 1_000,
    outputTokens: 2_000,
    cachedTokens: 0,
  });
  await recordUsage(account.id, FEATURE, {
    inputTokens: 1_000,
    outputTokens: 2_000,
    cachedTokens: 0,
  });

  const [row] = await db
    .select()
    .from(aiUsage)
    .where(and(eq(aiUsage.userId, account.id), eq(aiUsage.feature, FEATURE)));

  console.log(
    `  ledger row: calls=${row?.calls} in=${row?.inputTokens} ` +
      `out=${row?.outputTokens} cost=$${((row?.costMicros ?? 0) / 1_000_000).toFixed(4)}`,
  );
  console.log(
    `  upsert accumulated correctly: ${row?.calls === 2 && row?.outputTokens === 4_000 ? "yes" : "NO"}`,
  );

  // Push the account over the ceiling and confirm the guard actually refuses.
  console.log("\nrecording a call that exceeds the daily ceiling…");
  await recordUsage(account.id, FEATURE, {
    inputTokens: 0,
    outputTokens: 1_000_000,
    cachedTokens: 0,
  });

  try {
    await assertWithinBudget(account.id, "probe");
    console.log("  guard did NOT refuse — the ceiling is not working");
  } catch (error) {
    console.log(
      error instanceof BudgetExceededError
        ? `  guard refused, as it should:\n    "${error.message}"`
        : `  refused with an unexpected error: ${error}`,
    );
  }

  await db
    .delete(aiUsage)
    .where(and(eq(aiUsage.userId, account.id), eq(aiUsage.feature, FEATURE)));
  console.log("\ncleaned up synthetic rows.");
}

main()
  .then(closePool)
  .catch((error) => {
    console.error(error);
    process.exit(1);
  });
