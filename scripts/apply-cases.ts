/**
 * Creates the clinical case tables, idempotently.
 *
 * Written by hand rather than left to `drizzle-kit push`, for the reason
 * recorded in apply-lessons.ts: push wanted to TRUNCATE `ai_usage`, which holds
 * real spend records. Every statement here is guarded, so running it twice is
 * harmless.
 *
 *   npx tsx --env-file=.env.local scripts/apply-cases.ts
 */
import { sql } from "drizzle-orm";

import { closePool, db } from "../src/db";

const STATEMENTS = [
  // CREATE TYPE has no IF NOT EXISTS, so the duplicate is caught instead.
  `DO $$ BEGIN
     CREATE TYPE "public"."case_session_status" AS ENUM('active', 'presented', 'abandoned');
   EXCEPTION WHEN duplicate_object THEN NULL; END $$`,

  `CREATE TABLE IF NOT EXISTS "clinical_cases" (
     "id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
     "topic_id" text NOT NULL REFERENCES "public"."topics"("id") ON DELETE cascade,
     "presenting_complaint" text NOT NULL,
     "patient_summary" text NOT NULL,
     "body" jsonb NOT NULL,
     "model" text NOT NULL,
     "created_at" timestamp DEFAULT now() NOT NULL
   )`,

  `CREATE INDEX IF NOT EXISTS "clinical_cases_topic_idx"
     ON "clinical_cases" ("topic_id")`,

  `CREATE TABLE IF NOT EXISTS "case_sessions" (
     "id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
     "user_id" text NOT NULL REFERENCES "public"."user"("id") ON DELETE cascade,
     "case_id" uuid NOT NULL REFERENCES "public"."clinical_cases"("id") ON DELETE cascade,
     "status" "public"."case_session_status" DEFAULT 'active' NOT NULL,
     "transcript" jsonb DEFAULT '[]'::jsonb NOT NULL,
     "coverage" jsonb DEFAULT '[]'::jsonb NOT NULL,
     "clues_revealed" jsonb DEFAULT '[]'::jsonb NOT NULL,
     "questions_asked" integer DEFAULT 0 NOT NULL,
     "presentation" text,
     "score" real,
     "feedback" jsonb,
     "started_at" timestamp DEFAULT now() NOT NULL,
     "ended_at" timestamp
   )`,

  `CREATE INDEX IF NOT EXISTS "case_sessions_user_idx"
     ON "case_sessions" ("user_id", "started_at")`,
];

async function main() {
  for (const statement of STATEMENTS) {
    await db.execute(sql.raw(statement));
    console.log("ok  " + statement.trim().split("\n")[0].slice(0, 68));
  }
  console.log("\nCase tables are in place.");
}

main().catch(console.error).finally(closePool);
