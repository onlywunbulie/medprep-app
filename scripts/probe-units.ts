/**
 * Prints the path the dashboard will draw: the current topic's units and the
 * status of every node in them.
 *
 * The shape comes from seeded objectives plus her recorded progress, so this
 * exercises the whole chain without a model call.
 *
 *   npx tsx --env-file=.env.local scripts/probe-units.ts [level] [userId]
 */
import { closePool, db } from "../src/db";
import { user } from "../src/db/schema";
import { buildRoadmap } from "../src/lib/learning/roadmap";
import { buildTopicUnits } from "../src/lib/learning/units";
import { completedObjectives, objectivesForTopic } from "../src/lib/lesson/queries";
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

  const roadmap = buildRoadmap(await topicsForLevel(level, userId));
  const topic = roadmap.currentTopic;

  if (!topic) {
    console.log(`Level ${level} has no current topic — it may be complete.`);
    return;
  }

  const objectives = await objectivesForTopic(topic.id);
  const done = await completedObjectives(topic.id, userId);

  console.log(`course: ${roadmap.current?.name}`);
  console.log(`topic:  ${topic.name}`);
  console.log(`objectives: ${objectives.length}, completed: ${done.size}\n`);

  const units = buildTopicUnits({
    topicId: topic.id,
    objectives,
    completedObjectives: done,
    quizPassed: topic.status === "passed" || topic.status === "mastered",
  });

  for (const unit of units) {
    console.log(`  ${unit.title} — ${unit.blurb}`);
    for (const node of unit.nodes) {
      console.log(
        `    ${node.status.padEnd(8)} ${node.label.padEnd(11)} ${node.detail.slice(0, 52)}`,
      );
    }
    console.log();
  }
}

main()
  .then(closePool)
  .catch((error) => {
    console.error(error);
    process.exit(1);
  });
