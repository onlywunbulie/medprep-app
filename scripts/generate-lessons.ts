/**
 * Writes lessons ahead of time and stores them, for a course, a level, or the
 * whole curriculum.
 *
 * Generating on first open works, but it makes the first student into every
 * topic wait half a minute at a spinner. Running this offline means the lesson
 * is simply there.
 *
 * Two things make it possible to cover 129 topics on a free tier:
 *
 *  - **Resumable.** Topics that already have a lesson are skipped, so it can
 *    be re-run daily until the curriculum is covered, and interrupting it
 *    costs nothing.
 *  - **Model rotation.** Free-tier quota is per-model and resets daily. When
 *    one model's allowance runs out the script moves to the next rather than
 *    stopping for the day, which turns roughly fifteen lessons a day into
 *    considerably more.
 *
 *   npx tsx --env-file=.env.local scripts/generate-lessons.ts --all
 *   npx tsx --env-file=.env.local scripts/generate-lessons.ts --level 500
 *   npx tsx --env-file=.env.local scripts/generate-lessons.ts clinical.medicine
 *   npx tsx --env-file=.env.local scripts/generate-lessons.ts --all --force
 *
 * **The per-account spend ceiling applies to this script too.** It defaults to
 * $2 a day, which is sized for one student's study session, not for writing a
 * hundred lessons — so a bulk run needs it raised deliberately for that run
 * only, rather than the guard being weakened everywhere:
 *
 *   AI_DAILY_CEILING_MICROS=20000000 npx tsx --env-file=.env.local \
 *     scripts/generate-lessons.ts --level 500
 *
 * On Windows PowerShell:
 *   $env:AI_DAILY_CEILING_MICROS=20000000; npx tsx --env-file=.env.local ...
 */
import { asc, eq, inArray, sql } from "drizzle-orm";

import { closePool, db } from "../src/db";
import { courses, lessons, phases, topics, user } from "../src/db/schema";
import { MODEL } from "../src/lib/ai/client";
import {
  BudgetExceededError,
  ModelUnavailableError,
} from "../src/lib/ai/errors";
import { generateLesson } from "../src/lib/ai/generate-lesson";

/** Free tier allows 15 requests a minute; one lesson is one request. */
const GAP_MS = 5_000;

/**
 * Models to fall back through, best first.
 *
 * Ordered by teaching quality, not by speed: a lesson is written once and read
 * many times, so it is worth spending the better model's allowance first and
 * dropping to a lighter one only when that runs dry. Which model wrote a given
 * lesson is recorded on the row, so a weak batch can be found and regenerated.
 */
const FALLBACK_MODELS = [
  MODEL,
  "gemini-3.6-flash",
  "gemini-flash-latest",
  "gemini-3.5-flash",
  "gemini-3.1-flash-lite",
  "gemini-3.5-flash-lite",
].filter((model, index, all) => all.indexOf(model) === index);

const args = process.argv.slice(2);
const force = args.includes("--force");
const all = args.includes("--all");
const levelFlag = args.indexOf("--level");
const level = levelFlag >= 0 ? Number(args[levelFlag + 1]) : null;
const courseId = args.find(
  (arg) => !arg.startsWith("--") && arg !== String(level),
);

async function targetTopics() {
  const selection = {
    id: topics.id,
    name: topics.name,
    courseName: courses.name,
  };

  if (all) {
    return db
      .select(selection)
      .from(topics)
      .innerJoin(courses, eq(topics.courseId, courses.id))
      .innerJoin(phases, eq(courses.phaseId, phases.id))
      .orderBy(asc(phases.orderIndex), asc(courses.orderIndex), asc(topics.orderIndex));
  }

  if (level !== null) {
    return db
      .select(selection)
      .from(topics)
      .innerJoin(courses, eq(topics.courseId, courses.id))
      .innerJoin(phases, eq(courses.phaseId, phases.id))
      .where(sql`${level} = ANY(${phases.levels})`)
      .orderBy(asc(courses.orderIndex), asc(topics.orderIndex));
  }

  if (!courseId) {
    console.error(
      "Give --all, --level 500, or a course id.\n" +
        "  npx tsx --env-file=.env.local scripts/generate-lessons.ts --all",
    );
    process.exit(1);
  }

  return db
    .select(selection)
    .from(topics)
    .innerJoin(courses, eq(topics.courseId, courses.id))
    .where(eq(topics.courseId, courseId))
    .orderBy(asc(topics.orderIndex));
}

async function main() {
  const [account] = await db.select({ id: user.id }).from(user).limit(1);
  if (!account) {
    console.error("No accounts exist yet — sign up in the app first.");
    process.exit(1);
  }

  const everything = await targetTopics();
  if (everything.length === 0) {
    console.error("No topics matched.");
    process.exit(1);
  }

  const existing = force
    ? new Set<string>()
    : new Set(
        (
          await db
            .select({ topicId: lessons.topicId })
            .from(lessons)
            .where(
              inArray(
                lessons.topicId,
                everything.map((topic) => topic.id),
              ),
            )
        ).map((row) => row.topicId),
      );

  const todo = everything.filter((topic) => !existing.has(topic.id));

  console.log(
    `${everything.length} topics, ${existing.size} already written, ${todo.length} to do.`,
  );
  console.log(`Models, in order: ${FALLBACK_MODELS.join(", ")}\n`);

  let modelIndex = 0;
  let exhausted = false;
  let written = 0;
  let cards = 0;
  let lastCourse = "";

  for (const [index, topic] of todo.entries()) {
    if (exhausted) break;
    if (topic.courseName !== lastCourse) {
      lastCourse = topic.courseName;
      console.log(`\n── ${topic.courseName}`);
    }

    const label = `${index + 1}/${todo.length} ${topic.name.slice(0, 42)}`;
    let done = false;

    // Try each remaining model before giving up on this topic. A quota
    // exhaustion is a property of the model, not of the topic.
    while (!done && modelIndex < FALLBACK_MODELS.length) {
      const model = FALLBACK_MODELS[modelIndex];

      try {
        const started = Date.now();
        const result = await generateLesson({
          userId: account.id,
          topicId: topic.id,
          model,
        });

        written += 1;
        cards += result.inserted;
        done = true;

        console.log(
          `  ${label.padEnd(50)} ${String(result.inserted).padStart(2)} cards, ` +
            `${Math.round((Date.now() - started) / 1000)}s` +
            (modelIndex > 0 ? `  [${model}]` : ""),
        );
      } catch (error) {
        // The spend ceiling is a property of the account, not of the topic or
        // the model, so no amount of switching or retrying gets past it.
        // Marching on burns through every remaining topic in seconds.
        if (error instanceof BudgetExceededError) {
          console.error(
            `\n${error.message}\n\n` +
              `${written} lessons written. Bulk generation needs a higher\n` +
              `ceiling than a study session — set AI_DAILY_CEILING_MICROS\n` +
              `for this run, e.g. 20000000 for $20.`,
          );
          exhausted = true;
          break;
        }

        if (error instanceof ModelUnavailableError) {
          modelIndex += 1;
          if (modelIndex < FALLBACK_MODELS.length) {
            console.log(
              `  ${model} is out of quota — switching to ${FALLBACK_MODELS[modelIndex]}`,
            );
          }
          continue;
        }

        // Long enough to name the offending field. Fifty characters cut the
        // reason off mid-word and made a real failure undiagnosable.
        const message = error instanceof Error ? error.message : String(error);
        console.log(`  ${label.padEnd(50)} FAILED`);
        console.log(`      ${message.slice(0, 300)}`);
        done = true;
      }
    }

    if (modelIndex >= FALLBACK_MODELS.length) {
      console.error(
        `\nEvery model is out of quota for today. ${written} lessons written.` +
          `\nRe-run tomorrow — finished topics are skipped.`,
      );
      break;
    }

    await new Promise((resolve) => setTimeout(resolve, GAP_MS));
  }

  console.log(
    `\n${written} lessons written, ${cards} cards. ` +
      `${existing.size + written} of ${everything.length} topics covered.`,
  );
}

main()
  .then(closePool)
  .catch((error) => {
    console.error(error);
    process.exit(1);
  });
