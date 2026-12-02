/**
 * Generates a real lesson and prints it, so the teaching can be judged by a
 * human before anyone learns from it.
 *
 * This matters more than the equivalent script for questions. A wrong question
 * is caught by its own answer key; wrong teaching is simply absorbed. Read the
 * output.
 *
 *   npx tsx --env-file=.env.local scripts/try-lesson.ts [topicId]
 */
import { closePool, db } from "../src/db";
import { user } from "../src/db/schema";
import { generateLesson } from "../src/lib/ai/generate-lesson";
import { lessonForTopic } from "../src/lib/lesson/queries";

const topicId = process.argv[2] ?? "clinical.medicine.malaria";

async function main() {
  const [account] = await db.select({ id: user.id }).from(user).limit(1);
  if (!account) {
    console.error("No accounts exist yet — sign up in the app first.");
    process.exit(1);
  }

  console.log(`Writing the lesson for ${topicId}…\n`);
  const started = Date.now();

  const result = await generateLesson({ userId: account.id, topicId });

  console.log(
    `${result.inserted} cards kept, ${result.rejected.length} rejected, ` +
      `cache ${result.cacheHit ? "hit" : "miss"}, ` +
      `${Math.round((Date.now() - started) / 1000)}s\n`,
  );

  for (const rejection of result.rejected) {
    console.log(`  rejected: ${rejection.reason}`);
  }

  const cards = await lessonForTopic(topicId, account.id);

  for (const [index, card] of cards.entries()) {
    const p = card.payload;
    console.log(`\n─── ${index + 1}. ${p.kind}  (objective ${card.objectiveIndex})`);

    if (p.kind === "teach") {
      console.log(`  ${p.heading}`);
      console.log(`  ${p.body}`);
      if (p.keyPoint) console.log(`  KEY: ${p.keyPoint}`);
    } else if (p.kind === "reveal") {
      console.log(`  ${p.prompt}`);
      console.log(`  ${p.term}  ->  ${p.meaning}`);
      if (p.note) console.log(`  note: ${p.note}`);
    } else {
      console.log(`  ${p.instruction}`);
      for (const pair of p.pairs) {
        console.log(`    ${pair.left.padEnd(34)} = ${pair.right}`);
      }
    }
  }
}

main()
  .then(closePool)
  .catch((error) => {
    console.error(error);
    process.exit(1);
  });
