/**
 * Writes clinical cases ahead of time.
 *
 * Cases are generated in bulk and stored, never on demand — a case takes
 * twenty seconds to two minutes to write, which is far too long to sit in
 * front of. The per-account spend ceiling applies here exactly as it does in
 * the app, so raise AI_DAILY_CEILING_MICROS for a long run.
 *
 *   npx tsx --env-file=.env.local scripts/generate-cases.ts            # 1 each
 *   npx tsx --env-file=.env.local scripts/generate-cases.ts --per 3    # 3 each
 *   npx tsx --env-file=.env.local scripts/generate-cases.ts --course "Internal Medicine"
 */
import { eq, sql } from "drizzle-orm";

import { closePool, db } from "../src/db";
import { clinicalCases, courses, topics, user } from "../src/db/schema";
import { generateCase } from "../src/lib/ai/clinical-case";
import { loadTopicContext } from "../src/lib/ai/curriculum-context";
import { BudgetExceededError } from "../src/lib/ai/errors";

/**
 * Only clinical courses get cases.
 *
 * A history-taking patient for "Cell Structure and Function" is a category
 * error — there is no patient to take a history from. The first probe of this
 * feature generated exactly that, which is what put this filter here.
 */
const CLINICAL = /Medicine|Surgery|Obstetric|Gynaec|Paediatric|Psychiatry|Community/i;

/** Nudges, so three cases for one topic are not three versions of one patient. */
const VARIATIONS = [
  "",
  "An atypical or late presentation, in an older patient.",
  "A younger patient, or one whose illness is complicated by pregnancy, HIV or malnutrition.",
  "A presentation confounded by a common differential that must be argued against.",
];

function arg(name: string): string | undefined {
  const index = process.argv.indexOf(name);
  return index === -1 ? undefined : process.argv[index + 1];
}

async function main() {
  const [account] = await db.select({ id: user.id }).from(user).limit(1);
  if (!account) {
    console.error("No accounts exist yet — sign up in the app first.");
    process.exit(1);
  }

  const perTopic = Number(arg("--per") ?? 1);
  const courseFilter = arg("--course");

  const rows = await db
    .select({
      id: topics.id,
      name: topics.name,
      course: courses.name,
      existing: sql<number>`(
        select count(*)::int from clinical_cases c where c.topic_id = ${topics.id}
      )`,
    })
    .from(topics)
    .innerJoin(courses, eq(topics.courseId, courses.id));

  const todo = rows.filter(
    (row) =>
      CLINICAL.test(row.course) &&
      (!courseFilter || row.course === courseFilter) &&
      row.existing < perTopic,
  );

  console.log(
    `${todo.length} topics need cases (target ${perTopic} each).\n`,
  );

  let written = 0;
  let lastCourse = "";

  for (const topic of todo) {
    if (topic.course !== lastCourse) {
      lastCourse = topic.course;
      console.log(`\n── ${topic.course}`);
    }

    const context = await loadTopicContext(topic.id);
    if (!context) continue;

    for (let n = topic.existing; n < perTopic; n += 1) {
      const started = Date.now();
      try {
        const { data, model } = await generateCase({
          userId: account.id,
          context,
          variation: VARIATIONS[n % VARIATIONS.length] || undefined,
        });

        await db.insert(clinicalCases).values({
          topicId: topic.id,
          presentingComplaint: data.presentingComplaint,
          patientSummary: `${data.age}, ${data.sex}, ${data.occupation}`,
          body: data,
          model,
        });

        written += 1;
        console.log(
          `  ${topic.name.slice(0, 44).padEnd(46)} ${data.diagnosis.slice(0, 34).padEnd(36)} ` +
            `${Math.round((Date.now() - started) / 1000)}s`,
        );
      } catch (error) {
        // The ceiling is a property of the account, not of the topic, so
        // nothing further can succeed today. Stopping beats hammering it.
        if (error instanceof BudgetExceededError) {
          console.error(`\n${error.message}\nStopping.`);
          console.log(`\n${written} cases written.`);
          return;
        }
        console.error(
          `  ${topic.name.slice(0, 44).padEnd(46)} FAILED: ` +
            (error instanceof Error ? error.message.slice(0, 60) : error),
        );
      }
    }
  }

  console.log(`\n${written} cases written.`);
}

main().catch(console.error).finally(closePool);
