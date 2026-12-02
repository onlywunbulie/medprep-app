import { notFound } from "next/navigation";

import { EncounterRunner } from "@/components/cases/encounter-runner";
import { MAX_QUESTIONS } from "@/lib/ai/clinical-case";
import { loadSession } from "@/lib/cases/queries";
import { requireUser } from "@/lib/session";

export const metadata = { title: "Clinical case — MedPrep" };

export default async function EncounterPage({
  params,
}: {
  params: Promise<{ sessionId: string }>;
}) {
  const user = await requireUser();
  const { sessionId } = await params;

  const row = await loadSession(sessionId, user.id);
  if (!row) notFound();

  const { session } = row;

  // Only the finished encounter may carry the diagnosis. While it is running,
  // the answer key stays on this side of the wire — `body` is deliberately not
  // spread into the props below.
  const finished = session.status === "presented";

  return (
    <EncounterRunner
      sessionId={session.id}
      topicName={row.topicName}
      courseName={row.courseName}
      presentingComplaint={row.presentingComplaint}
      patientSummary={row.patientSummary}
      maxQuestions={MAX_QUESTIONS}
      initialTranscript={session.transcript}
      initialCoverage={session.coverage}
      initialQuestionsAsked={session.questionsAsked}
      finished={finished}
      initialVerdict={
        finished && session.feedback
          ? {
              score: session.score ?? 0,
              diagnosis: row.body.diagnosis,
              ...session.feedback,
            }
          : null
      }
    />
  );
}
