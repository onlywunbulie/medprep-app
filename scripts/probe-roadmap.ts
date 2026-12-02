/**
 * Runs the dashboard's roadmap query for real and prints what it decides.
 *
 * `topicsForLevel` is a five-table join with hand-written aggregates, and the
 * roadmap on top of it decides the single thing the dashboard tells her to
 * do. Neither is something typecheck can vouch for.
 *
 *   npx tsx --env-file=.env.local scripts/probe-roadmap.ts [level] [userId]
 */
import { closePool, db } from "../src/db";
import { user } from "../src/db/schema";
import { buildRoadmap } from "../src/lib/learning/roadmap";
import { topicsForLevel } from "../src/lib/quiz/queries";

const level = Number(process.argv[2] ?? 500);

async function main() {
  const userId =
    process.argv[3] ??
    (await db.select({ id: user.id }).from(user).limit(1))[0]?.id;

  if (!userId) {
    console.error("No accounts exist yet — sign up in the app first.");
    process.exit(1);
  }

  const rows = await topicsForLevel(level, userId);
  const roadmap = buildRoadmap(rows);

  console.log(`level ${level}: ${rows.length} topics across ${roadmap.courses.length} courses\n`);

  for (const course of roadmap.courses) {
    console.log(
      `  ${course.status.padEnd(9)} ${course.name.slice(0, 34).padEnd(36)} ` +
        `${course.passedCount}/${course.topicCount} passed`,
    );
  }

  console.log(`\ncurrent course: ${roadmap.current?.name ?? "(none — level complete)"}`);
  console.log(`current topic:  ${roadmap.currentTopic?.name ?? "(none)"}`);
  console.log(`upcoming:       ${roadmap.upcoming.map((c) => c.name).join(", ") || "(none)"}`);

  if (roadmap.current) {
    console.log("\nfirst six nodes of the current course:");
    for (const topic of roadmap.current.topics.slice(0, 6)) {
      console.log(
        `  ${topic.status.padEnd(12)} ${topic.name.slice(0, 38).padEnd(40)} ` +
          `progress=${topic.progress.toFixed(2)} q=${topic.questionCount}`,
      );
    }
  }
}

main()
  .then(closePool)
  .catch((error) => {
    console.error(error);
    process.exit(1);
  });
