"use client";

import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { StagedProgress } from "@/components/motion/staged-progress";

import { ensureQuestions } from "@/app/actions/quiz";

/**
 * Fills an empty topic's question bank, without being asked.
 *
 * This used to be a button. It was the wrong shape: she has already chosen the
 * topic by the time she gets here, so "are you sure you want questions?" is a
 * step that only adds a wait to the wait.
 *
 * Two things make firing automatically safe rather than reckless. The
 * generation happens once per topic and is then reused by everyone, and strict
 * gating means only one topic per course is openable at a time — so this
 * cannot cascade. The daily ceiling and burst limit in `lib/ai/budget.ts`
 * remain the backstop.
 *
 * Deliberately a client component rather than generation during the server
 * render: Next prefetches links on hover, and a page that spends money when
 * rendered would spend it on a hover. A server action only runs on a real
 * request.
 */
export function QuestionsLoader({
  topicId,
  topicName,
}: {
  topicId: string;
  topicName: string;
}) {
  const router = useRouter();
  const [error, setError] = useState<string | null>(null);
  const [attempt, setAttempt] = useState(0);

  // React invokes effects twice in development. Without this guard that is two
  // generations, and two bills, every time the page opens.
  const started = useRef(false);

  useEffect(() => {
    if (started.current) return;
    started.current = true;

    let cancelled = false;
    (async () => {
      const result = await ensureQuestions({ topicId });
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
        <h2 className="text-lg font-bold">Could not write the questions</h2>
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
          "Reading the topic…",
          "Writing the questions…",
          "Checking each answer and its explanation…",
          "Nearly there — this only happens once…",
        ]}
      />
      <h2 className="text-lg font-bold">Writing your questions</h2>
      <p className="mx-auto max-w-sm text-ink-muted">
        Nobody has practised {topicName} yet, so a set is being written now.
        This takes about a minute, and only happens once — after this they are
        instant.
      </p>
      <span className="sr-only" role="status">
        Generating questions for {topicName}
      </span>
    </div>
  );
}
