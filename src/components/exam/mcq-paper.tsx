"use client";

import { useRouter } from "next/navigation";
import { useCallback, useRef, useState, useTransition } from "react";

import { finishComponent } from "@/app/actions/exam";
import { ExamClock } from "@/components/exam/exam-clock";
import type { PaperQuestion } from "@/lib/quiz/queries";
import { PopOnChange } from "@/components/motion/pop-on-change";
import { haptic } from "@/lib/motion";
import { cn } from "@/lib/utils";

/**
 * The multiple-choice paper.
 *
 * Sat as an exam: no feedback until it is submitted, and every question is
 * reachable throughout, because being able to skip a question and come back is
 * how papers are actually written. The practice runner elsewhere is linear and
 * explains as it goes — that one teaches, this one measures.
 */
export function McqPaper({
  sessionId,
  secondsLeft,
  questions,
}: {
  sessionId: string;
  secondsLeft: number;
  questions: PaperQuestion[];
}) {
  const router = useRouter();
  const [answers, setAnswers] = useState<Record<string, string>>({});
  const [index, setIndex] = useState(0);
  const [pending, startTransition] = useTransition();
  const submitted = useRef(false);

  const question = questions[index];
  const answeredCount = Object.keys(answers).length;

  const submit = useCallback(
    (timedOut: boolean) => {
      if (submitted.current) return;
      submitted.current = true;
      haptic("success");

      // Marked on the server: only her choices are sent.
      startTransition(async () => {
        await finishComponent({ sessionId, kind: "mcq", answers, timedOut });
        router.push("/exam");
      });
    },
    [answers, sessionId, router],
  );

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between gap-4">
        <span className="text-sm text-ink-subtle">
          <PopOnChange value={answeredCount}>{answeredCount}</PopOnChange> of{" "}
          {questions.length} answered
        </span>
        <ExamClock secondsLeft={secondsLeft} onExpire={() => submit(true)} />
      </div>

      {/* Every question reachable, so she can skip and come back. */}
      <ol className="flex flex-wrap gap-1.5">
        {questions.map((item, position) => (
          <li key={item.id}>
            <button
              type="button"
              onClick={() => setIndex(position)}
              aria-current={position === index ? "true" : undefined}
              aria-label={`Question ${position + 1}${answers[item.id] ? ", answered" : ""}`}
              className={cn(
                "press-sm size-8 rounded-lg border-2 text-xs font-bold transition",
                position === index
                  ? "border-primary bg-primary text-on-primary"
                  : answers[item.id]
                    ? "border-primary-line bg-primary-soft text-primary"
                    : "border-line bg-surface text-ink-subtle hover:border-primary-line",
              )}
            >
              {position + 1}
            </button>
          </li>
        ))}
      </ol>

      <p className="text-lg leading-relaxed">{question.stem}</p>

      <ul className="space-y-2">
        {question.options.map((option) => {
          const chosen = answers[question.id] === option.id;
          return (
            <li key={option.id}>
              <button
                type="button"
                onClick={() =>
                  setAnswers((prev) => ({ ...prev, [question.id]: option.id }))
                }
                aria-pressed={chosen}
                className={cn(
                  "flex w-full items-start gap-3 rounded-xl border-2 p-4 text-left transition",
                  chosen
                    ? "border-primary bg-primary-soft"
                    : "border-line hover:border-primary-line",
                )}
              >
                <span className="mt-0.5 flex size-6 shrink-0 items-center justify-center rounded-full border border-current text-xs font-semibold">
                  {option.label}
                </span>
                <span className="min-w-0 flex-1">{option.text}</span>
              </button>
            </li>
          );
        })}
      </ul>

      <div className="flex items-center justify-between gap-3">
        <button
          type="button"
          disabled={index === 0}
          onClick={() => setIndex((i) => Math.max(0, i - 1))}
          className="btn btn-secondary"
        >
          Previous
        </button>

        {index + 1 < questions.length ? (
          <button
            type="button"
            onClick={() => setIndex((i) => i + 1)}
            className="btn btn-primary"
          >
            Next
          </button>
        ) : (
          <button
            type="button"
            disabled={pending}
            onClick={() => submit(false)}
            className="btn btn-primary"
          >
            {pending ? "Submitting…" : "Submit paper"}
          </button>
        )}
      </div>

      {answeredCount < questions.length && (
        <p className="text-center text-xs text-ink-subtle">
          Unanswered questions score zero — there is no penalty for guessing.
        </p>
      )}
    </div>
  );
}
