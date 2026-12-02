import { closePool, db } from "../src/db";
import { seedCurriculum } from "../src/db/seed/run";

/**
 * Loads the checked-in curriculum tree into the configured database.
 * Safe to re-run — see seedCurriculum for the idempotency guarantees.
 *
 * Run with: npm run seed
 */
seedCurriculum(db)
  .then((counts) => {
    console.log(
      `Seeded ${counts.phases} phases, ${counts.courses} courses, ` +
        `${counts.topics} topics, ${counts.objectives} objectives.`,
    );
  })
  .then(closePool)
  .then(() => process.exit(0))
  .catch(async (error) => {
    console.error("Seed failed:", error);
    await closePool();
    process.exit(1);
  });
