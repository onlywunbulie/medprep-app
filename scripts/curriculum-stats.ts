import { curriculum } from "../src/db/seed/curriculum";

/** Prints the size of the seeded curriculum tree. Run: npx tsx scripts/curriculum-stats.ts */
let totalCourses = 0;
let totalTopics = 0;
let totalObjectives = 0;

for (const phase of curriculum) {
  const courses = phase.courses.length;
  const topics = phase.courses.reduce((n, c) => n + c.topics.length, 0);
  const objectives = phase.courses.reduce(
    (n, c) => n + c.topics.reduce((m, t) => m + t.objectives.length, 0),
    0,
  );

  console.log(
    `${phase.slug.padEnd(15)} ${String(courses).padStart(2)} courses  ` +
      `${String(topics).padStart(3)} topics  ` +
      `${String(objectives).padStart(4)} objectives  (${phase.exam})`,
  );

  totalCourses += courses;
  totalTopics += topics;
  totalObjectives += objectives;
}

console.log("-".repeat(64));
console.log(
  `${"TOTAL".padEnd(15)} ${String(totalCourses).padStart(2)} courses  ` +
    `${String(totalTopics).padStart(3)} topics  ` +
    `${String(totalObjectives).padStart(4)} objectives`,
);
