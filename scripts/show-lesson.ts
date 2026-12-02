/**
 * Prints a lesson that has already been written, without generating anything.
 *
 * The counterpart to `try-lesson.ts`: that one spends a model call, this one
 * only reads. Use it to audit teaching content — a wrong question is caught
 * by its own answer key, wrong prose is simply absorbed, so somebody should
 * read these before she does.
 *
 *   npx tsx --env-file=.env.local scripts/show-lesson.ts clinical.medicine.tuberculosis
 *   npx tsx --env-file=.env.local scripts/show-lesson.ts --list clinical.medicine
 *   npx tsx --env-file=.env.local scripts/show-lesson.ts --status
 *   npx tsx --env-file=.env.local scripts/show-lesson.ts --status 500
 */
import { asc, eq, sql } from "drizzle-orm";

import { closePool, db } from "../src/db";
import {
  courses,
  lessonCards,
  lessons,
  phases,
  topics,
  user,
} from "../src/db/schema";
import { lessonForTopic, objectivesForTopic } from "../src/lib/lesson/queries";

const args = process.argv.slice(2);
const listFlag = args.indexOf("--list");

/**
 * Which model wrote a lesson matters: the bulk script rotates through models
 * as each one's daily quota runs out, and the lighter ones teach less well.
 * Showing it here is what makes "regenerate the weak ones" a concrete list
 * rather than a guess.
 */
async function list(courseId: string) {
  const rows = await db
    .select({
      id: topics.id,
      name: topics.name,
      model: lessons.model,
      cards: sql<number>`count(${lessonCards.id})::int`,
    })
    .from(topics)
    .leftJoin(lessons, eq(lessons.topicId, topics.id))
    .leftJoin(lessonCards, eq(lessonCards.lessonId, lessons.id))
    .where(eq(topics.courseId, courseId))
    .groupBy(topics.id, topics.name, topics.orderIndex, lessons.model)
    .orderBy(asc(topics.orderIndex));

  const written = rows.filter((row) => row.cards > 0).length;
  console.log(`${written} of ${rows.length} topics have lessons\n`);

  for (const row of rows) {
    const model = row.cards > 0 ? (row.model ?? "?") : "—";
    console.log(
      `  ${String(row.cards).padStart(3)} cards  ${model.padEnd(24)} ` +
        `${row.name.slice(0, 44).padEnd(46)} ${row.id}`,
    );
  }

  const byModel = new Map<string, number>();
  for (const row of rows) {
    if (row.cards === 0) continue;
    const model = row.model ?? "?";
    byModel.set(model, (byModel.get(model) ?? 0) + 1);
  }

  if (byModel.size > 0) {
    console.log("\nby model:");
    for (const [model, count] of [...byModel].sort((a, b) => b[1] - a[1])) {
      console.log(`  ${String(count).padStart(3)}  ${model}`);
    }
  }
}

async function show(topicId: string) {
  const [account] = await db.select({ id: user.id }).from(user).limit(1);
  const cards = await lessonForTopic(topicId, account?.id ?? "");

  if (cards.length === 0) {
    console.log(`No lesson written for ${topicId} yet.`);
    return;
  }

  const objectives = await objectivesForTopic(topicId);
  console.log(`${topicId} — ${cards.length} cards, ${objectives.length} objectives\n`);

  let lastObjective = -1;
  for (const [index, card] of cards.entries()) {
    if (card.objectiveIndex !== lastObjective) {
      lastObjective = card.objectiveIndex;
      console.log(
        `\n══ objective ${card.objectiveIndex}: ${objectives[card.objectiveIndex] ?? "(unknown)"}`,
      );
    }

    const p = card.payload;
    console.log(`\n─── ${index + 1}. ${p.kind}`);

    if (p.kind === "teach") {
      console.log(`  ${p.heading}`);
      console.log(`  ${p.body}`);
      if (p.keyPoint) console.log(`  KEY: ${p.keyPoint}`);
    } else if (p.kind === "reveal") {
      console.log(`  Q: ${p.prompt}`);
      console.log(`  A: ${p.term} — ${p.meaning}`);
      if (p.note) console.log(`  note: ${p.note}`);
    } else {
      console.log(`  ${p.instruction}`);
      for (const pair of p.pairs) {
        console.log(`    ${pair.left.padEnd(36)} = ${pair.right}`);
      }
    }
  }
}

/**
 * Coverage across every course, and which models wrote it.
 *
 * The one-line answer to "how far through the curriculum are we, and how much
 * of it needs regenerating".
 */
async function status(onlyLevel: number | null) {
  const rows = await db
    .select({
      phase: phases.name,
      course: courses.name,
      courseId: courses.id,
      topicId: topics.id,
      model: lessons.model,
    })
    .from(topics)
    .innerJoin(courses, eq(topics.courseId, courses.id))
    .innerJoin(phases, eq(courses.phaseId, phases.id))
    .where(
      onlyLevel === null
        ? undefined
        : sql`${onlyLevel} = ANY(${phases.levels})`,
    )
    .leftJoin(lessons, eq(lessons.topicId, topics.id))
    .orderBy(asc(phases.orderIndex), asc(courses.orderIndex), asc(topics.orderIndex));

  const byCourse = new Map<
    string,
    { phase: string; course: string; total: number; written: number }
  >();
  const byModel = new Map<string, number>();

  for (const row of rows) {
    const entry = byCourse.get(row.courseId) ?? {
      phase: row.phase,
      course: row.course,
      total: 0,
      written: 0,
    };
    entry.total += 1;
    if (row.model) {
      entry.written += 1;
      byModel.set(row.model, (byModel.get(row.model) ?? 0) + 1);
    }
    byCourse.set(row.courseId, entry);
  }

  let lastPhase = "";
  for (const entry of byCourse.values()) {
    if (entry.phase !== lastPhase) {
      lastPhase = entry.phase;
      console.log(`\n${entry.phase}`);
    }
    const bar =
      "█".repeat(Math.round((entry.written / entry.total) * 20)).padEnd(20, "·");
    console.log(
      `  ${bar} ${String(entry.written).padStart(3)}/${String(entry.total).padEnd(3)} ${entry.course}`,
    );
  }

  const written = [...byCourse.values()].reduce((n, e) => n + e.written, 0);
  const total = [...byCourse.values()].reduce((n, e) => n + e.total, 0);
  console.log(`\n${written} of ${total} topics have lessons`);

  if (byModel.size > 0) {
    console.log("\nwritten by:");
    for (const [model, count] of [...byModel].sort((a, b) => b[1] - a[1])) {
      const light = /lite/.test(model) ? "   ← worth regenerating" : "";
      console.log(`  ${String(count).padStart(3)}  ${model}${light}`);
    }
  }
}

async function main() {
  const statusFlag = args.indexOf("--status");
  if (statusFlag >= 0) {
    const level = Number(args[statusFlag + 1]);
    return status(Number.isInteger(level) ? level : null);
  }

  if (listFlag >= 0) {
    const courseId = args[listFlag + 1];
    if (!courseId) {
      console.error("Give a course id: --list clinical.medicine");
      process.exit(1);
    }
    return list(courseId);
  }

  const topicId = args[0];
  if (!topicId) {
    console.error(
      "Give a topic id, or --list <courseId>.\n" +
        "  npx tsx --env-file=.env.local scripts/show-lesson.ts clinical.medicine.tuberculosis",
    );
    process.exit(1);
  }

  return show(topicId);
}

main()
  .then(closePool)
  .catch((error) => {
    console.error(error);
    process.exit(1);
  });
