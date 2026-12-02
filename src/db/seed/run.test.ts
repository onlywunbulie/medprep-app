import { readFile } from "node:fs/promises";
import path from "node:path";

import { PGlite } from "@electric-sql/pglite";
import { count, eq } from "drizzle-orm";
import { drizzle } from "drizzle-orm/pglite";
import { beforeAll, describe, expect, it } from "vitest";

import * as schema from "../schema";
import { courses, objectives, phases, topics } from "../schema";
import { curriculum } from "./curriculum";
import { seedCurriculum } from "./run";

/**
 * Runs the real generated migration and the real seed against an embedded
 * Postgres. This is the check that the schema actually applies and that the
 * seed is genuinely idempotent — neither of which a type-check can tell us.
 */

let db: ReturnType<typeof drizzle<typeof schema>>;

async function applyMigrations(client: PGlite) {
  const dir = path.resolve(import.meta.dirname, "../../../drizzle");
  const journalPath = path.join(dir, "meta", "_journal.json");
  const journal = JSON.parse(await readFile(journalPath, "utf8")) as {
    entries: { tag: string }[];
  };

  for (const entry of journal.entries) {
    const sqlText = await readFile(path.join(dir, `${entry.tag}.sql`), "utf8");
    // Drizzle marks statements that must run individually with this comment.
    for (const statement of sqlText.split("--> statement-breakpoint")) {
      const trimmed = statement.trim();
      if (trimmed) await client.exec(trimmed);
    }
  }
}

beforeAll(async () => {
  const client = new PGlite();
  await applyMigrations(client);
  db = drizzle(client, { schema });
}, 60_000);

describe("seedCurriculum", () => {
  it("applies the generated migration and loads the whole tree", async () => {
    const counts = await seedCurriculum(db);

    const expectedPhases = curriculum.length;
    const expectedCourses = curriculum.reduce(
      (n, p) => n + p.courses.length,
      0,
    );
    const expectedTopics = curriculum.reduce(
      (n, p) => n + p.courses.reduce((m, c) => m + c.topics.length, 0),
      0,
    );

    expect(counts.phases).toBe(expectedPhases);
    expect(counts.courses).toBe(expectedCourses);
    expect(counts.topics).toBe(expectedTopics);

    const [phaseRow] = await db.select({ n: count() }).from(phases);
    const [courseRow] = await db.select({ n: count() }).from(courses);
    const [topicRow] = await db.select({ n: count() }).from(topics);

    expect(phaseRow.n).toBe(expectedPhases);
    expect(courseRow.n).toBe(expectedCourses);
    expect(topicRow.n).toBe(expectedTopics);
  });

  it("is idempotent, so a second run changes no row counts", async () => {
    const before = await db.select({ n: count() }).from(objectives);
    await seedCurriculum(db);
    const after = await db.select({ n: count() }).from(objectives);

    expect(after[0].n).toBe(before[0].n);
  });

  it("builds readable dotted IDs that join phase, course and topic", async () => {
    const [topic] = await db
      .select()
      .from(topics)
      .where(eq(topics.id, "clinical.medicine.malaria"))
      .limit(1);

    expect(topic).toBeDefined();
    expect(topic.courseId).toBe("clinical.medicine");
    expect(topic.name).toBe("Malaria");
  });

  it("removes objectives deleted from the seed file", async () => {
    const trimmed = structuredClone(curriculum).filter(
      (p) => p.slug === "clinical",
    );
    const topic = trimmed[0].courses[0].topics[0];
    const originalCount = topic.objectives.length;
    topic.objectives = topic.objectives.slice(0, 3);

    await seedCurriculum(db, trimmed);

    const topicId = `clinical.${trimmed[0].courses[0].slug}.${topic.slug}`;
    const remaining = await db
      .select({ n: count() })
      .from(objectives)
      .where(eq(objectives.topicId, topicId));

    expect(originalCount).toBeGreaterThan(3);
    expect(remaining[0].n).toBe(3);
  });
});
