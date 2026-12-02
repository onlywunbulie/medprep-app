/**
 * Creates the lesson tables, idempotently.
 *
 * Written by hand rather than left to `drizzle-kit push` because push wanted
 * to TRUNCATE `ai_usage` to re-add a unique constraint that already exists —
 * and `ai_usage` holds real spend records. Every statement here is guarded, so
 * running it twice is harmless and running it against a database that already
 * has some of the objects is fine.
 *
 *   npx tsx --env-file=.env.local scripts/apply-lessons.ts
 */
import { sql } from "drizzle-orm";

import { closePool, db } from "../src/db";

const STATEMENTS = [
  // CREATE TYPE has no IF NOT EXISTS, so the duplicate is caught instead.
  `DO $$ BEGIN
     CREATE TYPE "public"."lesson_card_type" AS ENUM('teach', 'reveal', 'match');
   EXCEPTION WHEN duplicate_object THEN NULL; END $$`,

  `DO $$ BEGIN
     CREATE TYPE "public"."lesson_card_status" AS ENUM('active', 'flagged', 'retired');
   EXCEPTION WHEN duplicate_object THEN NULL; END $$`,

  `CREATE TABLE IF NOT EXISTS "lessons" (
     "id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
     "topic_id" text NOT NULL UNIQUE REFERENCES "public"."topics"("id") ON DELETE cascade,
     "model" text NOT NULL,
     "created_at" timestamp DEFAULT now() NOT NULL
   )`,

  `CREATE TABLE IF NOT EXISTS "lesson_cards" (
     "id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
     "lesson_id" uuid NOT NULL REFERENCES "public"."lessons"("id") ON DELETE cascade,
     "order_index" integer NOT NULL,
     "objective_index" integer NOT NULL,
     "type" "public"."lesson_card_type" NOT NULL,
     "payload" jsonb NOT NULL,
     "status" "public"."lesson_card_status" DEFAULT 'active' NOT NULL,
     "created_at" timestamp DEFAULT now() NOT NULL
   )`,

  `CREATE INDEX IF NOT EXISTS "lesson_cards_lesson_idx"
     ON "lesson_cards" USING btree ("lesson_id","order_index")`,

  `CREATE TABLE IF NOT EXISTS "lesson_card_flags" (
     "id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
     "card_id" uuid NOT NULL REFERENCES "public"."lesson_cards"("id") ON DELETE cascade,
     "user_id" text NOT NULL REFERENCES "public"."user"("id") ON DELETE cascade,
     "reason" text,
     "created_at" timestamp DEFAULT now() NOT NULL,
     CONSTRAINT "lesson_card_flags_card_user_uq" UNIQUE("card_id","user_id")
   )`,

  `CREATE TABLE IF NOT EXISTS "lesson_progress" (
     "id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
     "user_id" text NOT NULL REFERENCES "public"."user"("id") ON DELETE cascade,
     "topic_id" text NOT NULL REFERENCES "public"."topics"("id") ON DELETE cascade,
     "objective_index" integer NOT NULL,
     "completed_at" timestamp DEFAULT now() NOT NULL,
     CONSTRAINT "lesson_progress_user_topic_objective_uq"
       UNIQUE("user_id","topic_id","objective_index")
   )`,

  `CREATE INDEX IF NOT EXISTS "lesson_progress_user_topic_idx"
     ON "lesson_progress" USING btree ("user_id","topic_id")`,

  `CREATE TABLE IF NOT EXISTS "course_challenges" (
     "id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
     "user_id" text NOT NULL REFERENCES "public"."user"("id") ON DELETE cascade,
     "course_id" text NOT NULL REFERENCES "public"."courses"("id") ON DELETE cascade,
     "score" real NOT NULL,
     "question_count" integer NOT NULL,
     "passed_at" timestamp,
     "attempted_at" timestamp DEFAULT now() NOT NULL,
     CONSTRAINT "course_challenges_user_course_uq" UNIQUE("user_id","course_id")
   )`,

  `DO $$ BEGIN
     CREATE TYPE "public"."exam_component_kind" AS ENUM('mcq','theory','practical','viva');
   EXCEPTION WHEN duplicate_object THEN NULL; END $$`,

  `DO $$ BEGIN
     CREATE TYPE "public"."exam_session_status" AS ENUM('in_progress','completed','abandoned');
   EXCEPTION WHEN duplicate_object THEN NULL; END $$`,

  `CREATE TABLE IF NOT EXISTS "exam_sessions" (
     "id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
     "user_id" text NOT NULL REFERENCES "public"."user"("id") ON DELETE cascade,
     "level" integer NOT NULL,
     "status" "public"."exam_session_status" DEFAULT 'in_progress' NOT NULL,
     "score" real,
     "started_at" timestamp DEFAULT now() NOT NULL,
     "completed_at" timestamp
   )`,

  `CREATE INDEX IF NOT EXISTS "exam_sessions_user_idx"
     ON "exam_sessions" USING btree ("user_id","started_at")`,

  `CREATE TABLE IF NOT EXISTS "exam_components" (
     "id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
     "session_id" uuid NOT NULL REFERENCES "public"."exam_sessions"("id") ON DELETE cascade,
     "kind" "public"."exam_component_kind" NOT NULL,
     "started_at" timestamp,
     "completed_at" timestamp,
     "score" real,
     "detail" jsonb,
     CONSTRAINT "exam_components_session_kind_uq" UNIQUE("session_id","kind")
   )`,

  `ALTER TABLE "uploads" ADD COLUMN IF NOT EXISTS "summary" text`,
];

async function main() {
  for (const statement of STATEMENTS) {
    await db.execute(sql.raw(statement));
  }

  const check = await db.execute<{ table_name: string }>(
    sql`select table_name from information_schema.tables
        where table_schema = 'public'
          and table_name in
            ('lessons','lesson_cards','lesson_card_flags','lesson_progress',
             'course_challenges')
        order by table_name`,
  );
  console.log("lesson tables present:", check.rows.map((r) => r.table_name));

  // The constraint push wanted to truncate for. If this prints a row, the
  // constraint was already there and the prompt was spurious.
  const constraint = await db.execute<{ conname: string }>(
    sql`select conname from pg_constraint
        where conname = 'ai_usage_user_day_feature_uq'`,
  );
  console.log(
    "ai_usage unique constraint:",
    constraint.rows.length > 0 ? "already present" : "MISSING",
  );
}

main()
  .then(closePool)
  .catch((error) => {
    console.error(error);
    process.exit(1);
  });
