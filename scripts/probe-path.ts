/**
 * Runs the topic-path query against the real database and prints what the
 * gate makes of it.
 *
 * The aggregate that computes `masteredCount` is hand-written SQL, so
 * typecheck says nothing about whether Postgres will accept it. This is the
 * cheapest way to find out without clicking through a signed-in browser.
 *
 *   npx tsx --env-file=.env.local scripts/probe-path.ts [courseId]
 */
import { closePool } from "../src/db";
import { computeTopicPath } from "../src/lib/learning/path";
import { topicsForCourse } from "../src/lib/quiz/queries";

const courseId = process.argv[2] ?? "clinical.medicine";
// Any id works — an unknown user simply has no attempts, which is the state
// the gate must handle correctly anyway.
const userId = process.argv[3] ?? "probe-user";

async function main() {
  const topics = await topicsForCourse(courseId, userId);
  const path = computeTopicPath(topics);

  console.log(`${topics.length} topics in ${courseId}\n`);

  for (const topic of topics.slice(0, 12)) {
    const progress = path.get(topic.id)!;
    console.log(
      `  ${progress.status.padEnd(12)} ${topic.name.slice(0, 40).padEnd(42)} ` +
        `q=${topic.questionCount} seen=${topic.attemptedCount} ` +
        `avg=${topic.averageScore ?? "-"} mastered=${topic.masteredCount}`,
    );
  }
}

main()
  .then(closePool)
  .catch((error) => {
    console.error(error);
    process.exit(1);
  });
