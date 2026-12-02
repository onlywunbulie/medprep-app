"use client";

import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { StagedProgress } from "@/components/motion/staged-progress";

import { ensureLesson } from "@/app/actions/lesson";

/**
 * Writes a topic's lesson on first visit, without being asked.
 *
 * Same reasoning as the question loader: she has already chosen the topic, so
 * a "generate?" button only adds a step to the wait. Generated once per topic
 * and shared, gated on the roadmap, and backstopped by the daily budget.
 *
 * A client component rather than generation during the server render, because
 * Next prefetches links on hover and a page that spends when rendered would
 * spend on a hover.
 */
export function LessonLoader({
  topicId,
  topicName,
}: {
  topicId: string;
  topicName: string;
}) {
  const router = useRouter();
  const [error, setError] = useState<string | null>(null);
  const [attempt, setAttempt] = useState(0);

  // React invokes effects twice in development; without this guard that is two
  // generations and two bills every time the page opens.
  const started = useRef(false);

  useEffect(() => {
    if (started.current) return;
    started.current = true;

    let cancelled = false;
    (async () => {
      const result = await ensureLesson({ topicId });
      if (cancelled) return;
      if (result.ok) router.refresh();
      else setError(result.error);
    })();

    return () => {
      cancelled = true;
    };
  }, [topicId, router, attempt]);

  if (error) {
    return (
      <div className="space-y-4 rounded-card border-2 border-line p-8 text-center">
        <h2 className="text-lg font-bold">Could not write the lesson</h2>
        <p role="alert" className="mx-auto max-w-sm text-sm text-wrong">
          {error}
        </p>
        <button
          type="button"
          onClick={() => {
            setError(null);
            started.current = false;
            setAttempt((n) => n + 1);
          }}
          className="btn btn-primary"
        >
          Try again
        </button>
      </div>
    );
  }

  return (
    <div className="space-y-4 rounded-card border-2 border-dashed border-line p-10 text-center">
      <StagedProgress
        className="text-base"
        lines={[
          "Reading the curriculum…",
          "Breaking it into small cards…",
          "Writing questions to check yourself…",
          "Nearly there — this only happens once…",
        ]}
      />
      <h2 className="text-lg font-bold">Writing your lesson</h2>
      <p className="mx-auto max-w-sm text-ink-muted">
        Nobody has studied {topicName} yet, so the lesson is being written now.
        This takes about a minute, and only happens once.
      </p>
      <span className="sr-only" role="status">
        Writing the lesson for {topicName}
      </span>
    </div>
  );
}
