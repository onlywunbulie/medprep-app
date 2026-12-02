/**
 * Walks a whole encounter end to end, without a browser.
 *
 * Exercises the parts the build cannot: that the patient withholds, that
 * coverage accumulates, that clues are only counted once, and that the grader
 * weighs the history rather than the guess.
 *
 *   npx tsx --env-file=.env.local scripts/probe-encounter.ts
 */
import { desc, eq } from "drizzle-orm";

import { closePool, db } from "../src/db";
import { clinicalCases, user } from "../src/db/schema";
import {
  askPatient,
  gradeEncounter,
  type ClinicalCase,
} from "../src/lib/ai/clinical-case";
import { loadTopicContext } from "../src/lib/ai/curriculum-context";
import type { HistoryTurn } from "../src/lib/ai/client";

const QUESTIONS = [
  "Good afternoon. My name is Aku, a medical student. Please tell me your name, age and what you do for a living.",
  "What brought you to the hospital today?",
  "When exactly did this start, and how did it begin?",
  "Have you taken any medicine for it, including anything from a chemist or any herbal preparation?",
  "Has anyone in your family ever had a similar illness?",
];

async function main() {
  const [account] = await db.select({ id: user.id }).from(user).limit(1);
  if (!account) throw new Error("No accounts yet.");

  const [row] = await db
    .select()
    .from(clinicalCases)
    .orderBy(desc(clinicalCases.createdAt))
    .limit(1);
  if (!row) throw new Error("No cases yet — run generate-cases.ts.");

  const patientCase = row.body as ClinicalCase;
  const context = await loadTopicContext(row.topicId);
  if (!context) throw new Error("No context for " + row.topicId);

  console.log("case:      " + row.presentingComplaint);
  console.log("diagnosis: " + patientCase.diagnosis + "   [hidden]\n");

  const transcript: HistoryTurn[] = [];
  const coverage = new Set<string>();
  const clues = new Set<string>();

  for (const question of QUESTIONS) {
    const { data } = await askPatient({
      userId: account.id,
      context,
      patientCase,
      transcript,
      question,
      cluesAlreadyRevealed: [...clues],
    });

    for (const s of data.sectionsTouched) coverage.add(s);
    for (const c of data.cluesRevealed) clues.add(c);

    console.log("Q: " + question);
    console.log("A: " + data.reply);
    console.log("   sections: " + data.sectionsTouched.join(", "));
    console.log("   clues:    " + (data.cluesRevealed.join(" | ") || "—") + "\n");

    transcript.push({ role: "user", text: question });
    transcript.push({ role: "assistant", text: data.reply });
  }

  console.log("coverage after 5 questions: " + [...coverage].join(", "));
  console.log("clues revealed: " + clues.size + "\n");

  // Deliberately a thin presentation on a thin history: the grader should not
  // reward it highly even though the diagnosis is named.
  const { data: verdict } = await gradeEncounter({
    userId: account.id,
    context,
    patientCase,
    transcript,
    presentation:
      "This is a patient presenting with the above complaint. I think it is " +
      patientCase.diagnosis + ".",
    sectionsCovered: [...coverage],
  });

  console.log("score:    " + Math.round(verdict.score * 100) + "%");
  console.log("dx right: " + verdict.diagnosisCorrect);
  console.log("verdict:  " + verdict.verdict);
  console.log("missed:");
  for (const m of verdict.missed) console.log("  - " + m);
}

main().catch(console.error).finally(closePool);
