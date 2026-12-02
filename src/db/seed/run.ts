import { and, eq, gte } from "drizzle-orm";
import type { PgDatabase } from "drizzle-orm/pg-core";

import { courses, objectives, phases, topics } from "../schema";
import { curriculum } from "./curriculum";
import type { SeedPhase } from "./types";

/**
 * Any Postgres-backed Drizzle database.
 *
 * The generics are deliberately loose. `PgDatabase` is parameterised by a
 * driver-specific query-result type, which differs between node-postgres (the
 * app) and PGlite (the integration test) even though the query surface this
 * seed uses is identical. Pinning them would make the seed untestable without
 * a live database, which is the tradeoff not worth making.
 */
// eslint-disable-next-line @typescript-eslint/no-explicit-any
export type SeedDb = PgDatabase<any, any, any>;

export interface SeedCounts {
  phases: number;
  courses: number;
  topics: number;
  objectives: number;
}

/**
 * Loads the curriculum tree into Postgres.
 *
 * Idempotent: every write is an upsert keyed on the deterministic dotted ID,
 * so re-running after editing a seed file updates names and objectives in
 * place without orphaning the questions, review cards or attempts that
 * reference those IDs.
 */
export async function seedCurriculum(
  db: SeedDb,
  tree: SeedPhase[] = curriculum,
): Promise<SeedCounts> {
  const counts: SeedCounts = {
    phases: 0,
    courses: 0,
    topics: 0,
    objectives: 0,
  };

  for (const [phaseIndex, phase] of tree.entries()) {
    const phaseId = phase.slug;
    const phaseValues = {
      name: phase.name,
      exam: phase.exam,
      levels: phase.levels,
      description: phase.description,
      orderIndex: phaseIndex,
    };

    await db
      .insert(phases)
      .values({ id: phaseId, ...phaseValues })
      .onConflictDoUpdate({ target: phases.id, set: phaseValues });
    counts.phases++;

    for (const [courseIndex, course] of phase.courses.entries()) {
      const courseId = `${phaseId}.${course.slug}`;
      const courseValues = {
        phaseId,
        name: course.name,
        shortName: course.shortName ?? null,
        description: course.description ?? null,
        orderIndex: courseIndex,
      };

      await db
        .insert(courses)
        .values({ id: courseId, ...courseValues })
        .onConflictDoUpdate({ target: courses.id, set: courseValues });
      counts.courses++;

      for (const [topicIndex, topic] of course.topics.entries()) {
        const topicId = `${courseId}.${topic.slug}`;
        const topicValues = {
          courseId,
          name: topic.name,
          description: topic.description ?? null,
          orderIndex: topicIndex,
          levels: topic.levels ?? course.levels ?? null,
        };

        await db
          .insert(topics)
          .values({ id: topicId, ...topicValues })
          .onConflictDoUpdate({ target: topics.id, set: topicValues });
        counts.topics++;

        for (const [index, text] of topic.objectives.entries()) {
          // Objectives have no slug of their own; position within the topic is
          // their identity. Reordering a list rewrites the text at each
          // position, which is the intended behaviour.
          const objectiveValues = { topicId, text, orderIndex: index };

          await db
            .insert(objectives)
            .values({ id: `${topicId}#${index}`, ...objectiveValues })
            .onConflictDoUpdate({
              target: objectives.id,
              set: objectiveValues,
            });
          counts.objectives++;
        }

        // Remove objectives deleted from the seed file, so question generation
        // can never be grounded in an objective that no longer exists.
        await db
          .delete(objectives)
          .where(
            and(
              eq(objectives.topicId, topicId),
              gte(objectives.orderIndex, topic.objectives.length),
            ),
          );
      }
    }
  }

  return counts;
}
