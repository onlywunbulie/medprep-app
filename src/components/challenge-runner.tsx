"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { CheckIcon, XIcon } from "@phosphor-icons/react/ssr";

import { submitChallenge } from "@/app/actions/challenge";
import { CelebrationCard } from "@/components/celebrate/celebration-card";
import { CHALLENGE_PASS } from "@/lib/quiz/challenge-config";
import type { PaperQuestion } from "@/lib/quiz/queries";
import { PopOnChange } from "@/components/motion/pop-on-change";
import { RollingNumber } from "@/components/motion/rolling-number";
import { haptic } from "@/lib/motion";
import { cn } from "@/lib/utils";

/**
 * The jump paper.
 *
 * Sat like an exam rather than like a lesson: no explanation after each
 * answer, no second attempt at a question, and the mark only at the end. The
 * quiz runner shows working as she goes because it is there to teach; this is
 * there to decide, and showing the answer would turn a test of what she knows
 * into a test of what she can read.
 *
 * Answers are not recorded against her review schedule either. She is claiming
 * she already knows this material, so a wrong answer here should not fill her
 * queue with cards from a course she is about to skip.
 */
export function ChallengeRunner({
  courseId,
  courseName,
  nextCourseName,
  questions,
}: {
  courseId: string;
  courseName: string;
  nextCourseName: string | null;
  questions: PaperQuestion[];
}) {
  const router = useRouter();
  const [index, setIndex] = useState(0);
  const [answers, setAnswers] = useState<Record<string, string>>({});
  const [result, setResult] = useState<{
    passed: boolean;
    score: number;
    skipped: string[];
  } | null>(null);
  const [pending, startTransition] = useTransition();

  const question = questions[index];

  function answer(optionId: string) {
    if (pending || result) return;

    // Only her choices are kept; the paper is marked on the server.
    const chosen = { ...answers, [question.id]: optionId };
    setAnswers(chosen);

    if (index + 1 < questions.length) {
      setIndex(index + 1);
      return;
    }

    startTransition(async () => {
      const outcome = await submitChallenge({ courseId, answers: chosen });
      if (outcome.ok) {
        setResult({
          passed: outcome.passed,
          score: outcome.score,
          skipped: outcome.skipped,
        });
        // A pass gets the full moment, vibration included.
        if (!outcome.passed) haptic("light");
        router.refresh();
      }
    });
  }

  if (result?.passed) {
    // The owner's saved "Jump paper passed" moment (lib/celebrate). Five rows
    // at most, so a long course still fits the screen.
    const rows =
      result.skipped.length > 5
        ? [...result.skipped.slice(0, 4), `and ${result.skipped.length - 4} more topics`]
        : result.skipped;
    return (
      <CelebrationCard
        id="jump-passed"
        data={{
          score: Math.round(result.score * 100),
          rows,
          heading: nextCourseName
            ? `${courseName} cleared. ${nextCourseName} is open.`
            : `${courseName} cleared. That was the last course at this level.`,
          button: nextCourseName ? `Go to ${nextCourseName}` : "Back to your path",
        }}
        handlers={{ primary: () => router.push("/learn") }}
      />
    );
  }

  if (result) {
    return (
      <section
        className={cn(
          "animate-rise-lg rounded-card border-2 p-8 text-center",
          result.passed
            ? "border-green/30 bg-correct-soft"
            : "border-line bg-surface",
        )}
      >
        <span
          className={cn(
            "animate-swell mx-auto flex size-14 items-center justify-center rounded-full text-on-primary",
            result.passed ? "bg-green" : "bg-line-strong",
          )}
        >
          {result.passed ? (
            <CheckIcon className="size-7" weight="bold" aria-hidden />
          ) : (
            <XIcon className="size-7" weight="bold" aria-hidden />
          )}
        </span>

        <RollingNumber
          value={Math.round(result.score * 100)}
          from={0}
          suffix="%"
          className="mt-4 flex justify-center text-4xl font-extrabold"
        />

        <h2 className="animate-rise-late mt-2 text-xl font-extrabold">
          {result.passed
            ? `${courseName} cleared`
            : `Not this time — ${Math.round(CHALLENGE_PASS * 100)}% needed`}
        </h2>

        <p className="animate-rise-late mt-1 text-ink-muted">
          {result.passed
            ? nextCourseName
              ? `${nextCourseName} is open.`
              : "You have cleared the last course at this level."
            : "Work through the course instead, or sit this again when you are readier."}
        </p>

        <Link
          href="/learn"
          className="btn btn-primary mt-6"
        >
          Back to your path
        </Link>
      </section>
    );
  }

  return (
    <div className="space-y-6">
      <div
        className="h-2 w-full overflow-hidden rounded-full bg-raised"
        role="progressbar"
        aria-valuenow={index}
        aria-valuemin={0}
        aria-valuemax={questions.length}
        aria-label="Paper progress"
      >
        <div
          className="h-full rounded-full bg-primary transition-[width] duration-(--spring-duration) ease-(--spring)"
          style={{ width: `${(index / questions.length) * 100}%` }}
        />
      </div>

      <p className="text-sm text-ink-subtle">
        Question <PopOnChange value={index}>{index + 1}</PopOnChange> of{" "}
        {questions.length}
      </p>

      <p className="text-lg leading-relaxed">{question.stem}</p>

      <ul className="space-y-2">
        {question.options.map((option) => (
          <li key={option.id}>
            <button
              type="button"
              disabled={pending}
              onClick={() => answer(option.id)}
              className="flex w-full items-start gap-3 rounded-xl border-2 border-line p-4 text-left transition hover:border-primary hover:bg-primary-soft disabled:opacity-60"
            >
              <span className="mt-0.5 flex size-6 shrink-0 items-center justify-center rounded-full border border-current text-xs font-semibold">
                {option.label}
              </span>
              <span className="min-w-0 flex-1">{option.text}</span>
            </button>
          </li>
        ))}
      </ul>

      <p className="text-center text-xs text-ink-subtle">
        No feedback until the end — this is a paper, not a practice round.
      </p>
    </div>
  );
}
