/**
 * Probes the clinical-case schema against the live model.
 *
 * Written before anything is built on top of it, because Gemini rejects
 * schemas whose shape it dislikes with a flat 400 that says only
 * INVALID_ARGUMENT — and the only reliable way to learn that a schema is too
 * complex is to send it. Cheaper to find out now than after the tables, the
 * actions and the UI all assume it works.
 *
 *   npx tsx --env-file=.env.local scripts/probe-case.ts [topicId]
 */
import { closePool, db } from "../src/db";
import { user } from "../src/db/schema";
import { generateCase } from "../src/lib/ai/clinical-case";
import { loadTopicContext } from "../src/lib/ai/curriculum-context";
import { topics } from "../src/db/schema";
import { eq } from "drizzle-orm";

async function main() {
  const [account] = await db.select({ id: user.id }).from(user).limit(1);
  if (!account) {
    console.error("No accounts exist yet — sign up in the app first.");
    process.exit(1);
  }

  const wanted = process.argv[2];
  const [topic] = wanted
    ? await db.select().from(topics).where(eq(topics.id, wanted)).limit(1)
    : await db.select().from(topics).limit(1);

  if (!topic) {
    console.error("No topic found.");
    process.exit(1);
  }

  const context = await loadTopicContext(topic.id);
  if (!context) {
    console.error("Could not load context for " + topic.id);
    process.exit(1);
  }

  console.log("topic:  " + context.topicName);
  console.log("course: " + context.courseName);
  console.log("generating…\n");

  const started = Date.now();
  const { data, usage } = await generateCase({ userId: account.id, context });
  const seconds = Math.round((Date.now() - started) / 1000);

  console.log("── " + data.patientName + ", " + data.age + ", " + data.sex);
  console.log("   " + data.occupation + " — " + data.residence);
  console.log("   " + data.background);
  console.log("   manner: " + data.manner);
  console.log("\ncomplaint:  " + data.presentingComplaint);
  console.log("diagnosis:  " + data.diagnosis + "   [hidden from her]");
  console.log("\nhistory:\n" + data.historyOfComplaint);
  console.log("\npast medical and drugs:\n" + data.pastMedicalAndDrugs);
  console.log("\nfamily and social:\n" + data.familyAndSocial);
  console.log("\nsystemic review:\n" + data.systemicReview);
  console.log("\nclues:");
  for (const clue of data.discriminatingClues) console.log("  - " + clue);
  console.log("\n" + seconds + "s, " + JSON.stringify(usage));
}

main()
  .catch((error) => {
    console.error("\nFAILED:", error instanceof Error ? error.message : error);
    process.exitCode = 1;
  })
  .finally(closePool);
