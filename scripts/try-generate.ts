import { closePool, db } from "../src/db";
import { questionOptions, questions, user } from "../src/db/schema";
import { generateQuestions } from "../src/lib/ai/generate-questions";
import { eq } from "drizzle-orm";

/**
 * Generates a real question set and prints it, so the output can be judged by
 * a human before anyone relies on it.
 *
 *   npx tsx --env-file=.env.local scripts/try-generate.ts [topicId]
 */
const topicId = process.argv[2] ?? "clinical.medicine.malaria";

async function main() {
  // Generation is metered against an account, so the script bills itself to a
  // real one rather than inventing an id — that keeps the ledger honest and
  // exercises the same budget path the app uses.
  const [account] = await db.select({ id: user.id }).from(user).limit(1);
  if (!account) {
    console.error("No accounts exist yet — sign up in the app first.");
    process.exit(1);
  }

  console.log(`Generating for ${topicId}…\n`);
  const started = Date.now();

  const result = await generateQuestions({
    userId: account.id,
    topicId,
    type: "mcq",
    count: 3,
  });

  console.log(
    `\nInserted ${result.inserted}, rejected ${result.rejected.length}, ` +
      `cache ${result.cacheHit ? "hit" : "miss"}, ${Math.round((Date.now() - started) / 1000)}s\n`,
  );

  for (const rejection of result.rejected) {
    console.log(`  REJECTED (${rejection.reason}): ${rejection.stem}`);
  }

  const rows = await db
    .select()
    .from(questions)
    .where(eq(questions.topicId, topicId))
    .limit(3);

  for (const question of rows) {
    console.log("─".repeat(72));
    console.log(`[difficulty ${question.difficulty}] ${question.stem}\n`);

    const options = await db
      .select()
      .from(questionOptions)
      .where(eq(questionOptions.questionId, question.id));

    for (const option of options.sort((a, b) => a.orderIndex - b.orderIndex)) {
      console.log(
        `  ${option.label}. ${option.text}${option.isCorrect ? "   <-- correct" : ""}`,
      );
      console.log(`     ${option.rationale}`);
    }

    console.log(`\n  EXPLANATION: ${question.explanation}`);
  }
}

main()
  .then(closePool)
  .then(() => process.exit(0))
  .catch(async (error) => {
    console.error("\nFAILED:", error);
    await closePool();
    process.exit(1);
  });
