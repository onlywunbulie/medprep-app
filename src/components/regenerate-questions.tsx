"use client";

import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { ArrowsClockwiseIcon } from "@phosphor-icons/react/ssr";

import { regenerateQuestions } from "@/app/actions/quiz";

/**
 * Asks for a fresh batch of questions on a topic she has already worked
 * through.
 *
 * Kept small and secondary: unlike the automatic first generation, every press
 * costs money, so it should read as a deliberate act rather than a refresh
 * button. It confirms first for the same reason.
 */
export function RegenerateQuestions({ topicId }: { topicId: string }) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const [confirming, setConfirming] = useState(false);
  const [error, setError] = useState<string | null>(null);

  if (confirming) {
    return (
      <div className="flex items-center gap-2 text-xs">
        <span className="text-ink-muted">Write ten new questions?</span>
        <button
          type="button"
          disabled={pending}
          onClick={() =>
            startTransition(async () => {
              setError(null);
              const result = await regenerateQuestions({ topicId });
              if (result.ok) {
                setConfirming(false);
                router.refresh();
              } else {
                setError(result.error);
              }
            })
          }
          className="btn btn-primary btn-sm"
        >
          {pending ? "Writing…" : "Yes"}
        </button>
        <button
          type="button"
          disabled={pending}
          onClick={() => setConfirming(false)}
          className="btn btn-quiet btn-sm"
        >
          Cancel
        </button>
        {error && (
          <span role="alert" className="text-wrong">
            {error}
          </span>
        )}
      </div>
    );
  }

  return (
    <button
      type="button"
      onClick={() => setConfirming(true)}
      className="btn btn-quiet btn-sm"
      title="Write a new batch of questions for this topic"
    >
      <ArrowsClockwiseIcon className="size-3.5" aria-hidden />
      New questions
    </button>
  );
}
