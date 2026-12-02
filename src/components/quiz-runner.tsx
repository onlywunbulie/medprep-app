"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useRef, useState, useTransition } from "react";
import { CheckIcon, FlagIcon, LightbulbIcon, XIcon } from "@phosphor-icons/react/ssr";

import {
  requestExplanation,
  roundOutcome,
  submitAnswer,
  type SubmitAnswerResult,
} from "@/app/actions/quiz";
import { CelebrationCard } from "@/components/celebrate/celebration-card";
import { PopOnChange } from "@/components/motion/pop-on-change";
import { RollingNumber } from "@/components/motion/rolling-number";
import { showMoment } from "@/lib/celebrate/scenes";
import { PASS_ACCURACY, type TopicStatus } from "@/lib/learning/path";
import type { QuizQuestion } from "@/lib/quiz/queries";
import { haptic } from "@/lib/motion";
import { cn } from "@/lib/utils";

interface AnsweredState {
  selectedOptionId: string;
  result: SubmitAnswerResult;
}

/**
 * The quiz runner.
 *
 * Two decisions worth stating:
 *
 *  - The explanation is shown whether she was right or wrong. Understanding
 *    why the distractors fail is most of the value in exam practice, and a
 *    lucky guess is exactly the case where she most needs to read it.
 *
 *  - Answers are submitted one at a time rather than batched at the end, so a
 *    dropped connection costs the current question and nothing else.
 */
export function QuizRunner({
  topicId,
  topicName,
  questions,
  statusBefore = "mastered",
}: {
  topicId: string;
  topicName: string;
  questions: QuizQuestion[];
  /** The topic's status when the round began: only a fresh pass celebrates.
   *  Left out where there is no path (practising uploaded slides). */
  statusBefore?: TopicStatus;
}) {
  const [index, setIndex] = useState(0);
  const [answered, setAnswered] = useState<AnsweredState | null>(null);
  const [scores, setScores] = useState<boolean[]>([]);
  const [pending, startTransition] = useTransition();
  const [error, setError] = useState<string | null>(null);

  /**
   * When the current question was first shown, used to derive a confidence
   * grade for the scheduler. Set in an effect rather than during render —
   * reading the clock while rendering is impure and would drift on re-render.
   */
  const shownAt = useRef<number | null>(null);
  useEffect(() => {
    shownAt.current = Date.now();
  }, [index]);

  const question = questions[index];
  const finished = index >= questions.length;

  const choose = useCallback(
    (optionId: string) => {
      if (answered || pending) return;
      setError(null);

      const latencyMs =
        shownAt.current === null ? null : Date.now() - shownAt.current;

      startTransition(async () => {
        try {
          const result = await submitAnswer({
            questionId: question.id,
            selectedOptionId: optionId,
            latencyMs,
          });
          setAnswered({ selectedOptionId: optionId, result });
          if (result.correct) haptic("success");
          setScores((prev) => [...prev, result.correct]);
        } catch {
          setError(
            "That answer did not save — check your connection and try again.",
          );
        }
      });
    },
    [answered, pending, question],
  );

  function next() {
    setAnswered(null);
    setError(null);
    setIndex((i) => i + 1);
  }

  if (finished) {
    const correct = scores.filter(Boolean).length;
    return (
      <RoundSummary
        correct={correct}
        total={scores.length}
        topicName={topicName}
        topicId={topicId}
        statusBefore={statusBefore}
      />
    );
  }

  return (
    <div className="space-y-6">
      <div className="space-y-2">
        <div className="flex items-center justify-between text-sm text-ink-subtle">
          <span>
            Question <PopOnChange value={index}>{index + 1}</PopOnChange> of{" "}
            {questions.length}
          </span>
          <FlagButton questionId={question.id} />
        </div>
        <div
          className="h-1.5 w-full overflow-hidden rounded-full bg-raised"
          role="progressbar"
          aria-valuenow={index}
          aria-valuemin={0}
          aria-valuemax={questions.length}
          aria-label="Round progress"
        >
          <div
            className="h-full rounded-full bg-primary transition-[width] duration-(--spring-duration) ease-(--spring)"
            style={{ width: `${(index / questions.length) * 100}%` }}
          />
        </div>
      </div>

      <p className="text-lg leading-relaxed">{question.stem}</p>

      <ul className="space-y-2">
        {question.options.map((option) => {
          const chosen = answered?.selectedOptionId === option.id;
          const isCorrect = option.isCorrect;
          const reveal = Boolean(answered);

          return (
            <li key={option.id}>
              <button
                type="button"
                disabled={reveal || pending}
                onClick={() => choose(option.id)}
                aria-pressed={chosen}
                className={cn(
                  "flex w-full items-start gap-3 rounded-xl border p-4 text-left transition",
                  !reveal &&
                    "border-line hover:border-primary hover:bg-primary-soft",
                  reveal &&
                    isCorrect &&
                    "border-correct bg-correct-soft",
                  // The right answer lands; a wrong pick refuses.
                  reveal && isCorrect && chosen && "animate-pop",
                  reveal &&
                    chosen &&
                    !isCorrect &&
                    "animate-shake border-wrong bg-wrong-soft",
                  reveal &&
                    !chosen &&
                    !isCorrect &&
                    "border-line opacity-60",
                )}
              >
                <span className="mt-0.5 flex size-6 shrink-0 items-center justify-center rounded-full border border-current text-xs font-semibold">
                  {option.label}
                </span>

                <span className="min-w-0 flex-1">
                  <span className="block">{option.text}</span>
                  {reveal && option.rationale && (
                    <span className="mt-1.5 block text-sm text-ink-muted">
                      {option.rationale}
                    </span>
                  )}
                </span>

                {reveal && isCorrect && (
                  <CheckIcon className="size-5 shrink-0 text-correct" aria-label="Correct" />
                )}
                {reveal && chosen && !isCorrect && (
                  <XIcon className="size-5 shrink-0 text-wrong" aria-label="Your answer" />
                )}
              </button>
            </li>
          );
        })}
      </ul>

      {error && (
        <p role="alert" className="text-sm text-wrong">
          {error}
        </p>
      )}

      {answered && (
        <Explanation
          questionId={question.id}
          selectedOptionId={answered.selectedOptionId}
          explanation={answered.result.explanation}
          correct={answered.result.correct}
          onNext={next}
          isLast={index === questions.length - 1}
        />
      )}
    </div>
  );
}

function Explanation({
  questionId,
  selectedOptionId,
  explanation,
  correct,
  onNext,
  isLast,
}: {
  questionId: string;
  selectedOptionId: string;
  explanation: string;
  correct: boolean;
  onNext: () => void;
  isLast: boolean;
}) {
  const [deeper, setDeeper] = useState<string | null>(null);
  const [mnemonic, setMnemonic] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();
  const [error, setError] = useState<string | null>(null);

  return (
    <section className="animate-rise-lg space-y-4 rounded-card border border-line bg-surface p-4">
      {/* The verdict carries the correctness colour; the button below stays
          brand red. A filled red rectangle in this app always means "press
          me", so being wrong is said with a tint and a word, never a block. */}
      <h2
        className={cn(
          "font-bold",
          correct ? "text-correct" : "text-wrong",
        )}
      >
        {correct ? "Correct — here's why" : "Not quite — here's why"}
      </h2>

      {/* The verdict first, the reasoning a beat behind it. */}
      <p className="animate-rise-late leading-relaxed text-ink">
        {explanation}
      </p>

      {deeper && (
        <div className="animate-rise space-y-2 rounded-lg bg-primary-soft p-3">
          <p className="leading-relaxed">{deeper}</p>
          {mnemonic && (
            <p className="text-sm italic text-primary">
              {mnemonic}
            </p>
          )}
        </div>
      )}

      {error && (
        <p role="alert" className="text-sm text-wrong">
          {error}
        </p>
      )}

      <div className="flex flex-wrap gap-2">
        {!deeper && (
          <button
            type="button"
            disabled={pending}
            onClick={() =>
              startTransition(async () => {
                setError(null);
                const result = await requestExplanation({
                  questionId,
                  selectedOptionId,
                });
                if (result.ok) {
                  setDeeper(
                    `${result.addressesMisconception}\n\n${result.explanation}`,
                  );
                  setMnemonic(result.mnemonic);
                } else {
                  setError(result.error);
                }
              })
            }
            className="inline-flex items-center gap-1.5 rounded-lg border border-line px-4 py-2.5 text-sm font-medium transition hover:bg-raised disabled:opacity-60"
          >
            <LightbulbIcon className="size-4" aria-hidden />
            {pending ? "Thinking…" : "Explain further"}
          </button>
        )}

        <button
          type="button"
          onClick={onNext}
          className="btn btn-primary ml-auto"
        >
          {isLast ? "Finish" : "Next"}
        </button>
      </div>
    </section>
  );
}

function FlagButton({ questionId }: { questionId: string }) {
  const [done, setDone] = useState(false);
  const [pending, startTransition] = useTransition();

  if (done) {
    return <span className="text-xs text-ink-subtle">Reported — thank you</span>;
  }

  return (
    <button
      type="button"
      disabled={pending}
      onClick={() =>
        startTransition(async () => {
          const { flagQuestion } = await import("@/app/actions/quiz");
          await flagQuestion({
            questionId,
            reason: "reported_from_quiz",
          });
          setDone(true);
        })
      }
      className="btn btn-quiet btn-sm -mr-2 hover:text-wrong"
      title="Report this question as wrong or unclear"
    >
      <FlagIcon className="size-3.5" aria-hidden />
      Report a problem
    </button>
  );
}

function RoundSummary({
  correct,
  total,
  topicName,
  topicId,
  statusBefore,
}: {
  correct: number;
  total: number;
  topicName: string;
  topicId: string;
  statusBefore: TopicStatus;
}) {
  const router = useRouter();
  const percentage = total > 0 ? Math.round((correct / total) * 100) : 0;

  /**
   * Where the path goes next. Fetched rather than inferred from this round's
   * score — passing depends on everything she has ever answered on the topic.
   */
  const [outcome, setOutcome] = useState<Awaited<
    ReturnType<typeof roundOutcome>
  > | null>(null);

  useEffect(() => {
    if (!topicId) return;
    let cancelled = false;
    roundOutcome({ topicId })
      .then((result) => {
        if (!cancelled) setOutcome(result);
      })
      .catch(() => {
        // Offline or failed: still offer the way forward that needs no answer.
        if (!cancelled)
          setOutcome({ passed: false, mastered: false, next: null, course: null });
      });
    return () => {
      cancelled = true;
    };
  }, [topicId]);

  const wasPassed = statusBefore === "passed" || statusBefore === "mastered";
  const freshPass = Boolean(outcome?.passed && !wasPassed);
  const freshMastery = Boolean(outcome?.mastered && statusBefore !== "mastered");

  // The owner's saved moments, after the pass card has had its turn:
  // topic mastered (sheet), then course finished (full screen).
  const shown = useRef(false);
  useEffect(() => {
    if (!outcome || shown.current) return;
    shown.current = true;
    const course = freshPass ? outcome.course : null;
    if (!freshMastery && !course) return;
    const timer = window.setTimeout(
      async () => {
        if (freshMastery) await showMoment("topic-mastered", { topicName });
        if (course) await showMoment("course-finished", course);
      },
      freshPass ? 3200 : 600,
    );
    return () => window.clearTimeout(timer);
  }, [outcome, freshPass, freshMastery, topicName]);

  // The round's end is a moment: a light tap when it went well.
  useEffect(() => {
    if (percentage >= 80 && !freshPass) haptic("success");
  }, [percentage, freshPass]);

  if (outcome && freshPass) {
    const next = outcome.next;
    return (
      <CelebrationCard
        id="topic-passed"
        data={{
          score: percentage,
          passMark: Math.round(PASS_ACCURACY * 100),
          next: next ? { number: next.number, name: next.name } : null,
          button: next ? `Start Topic ${next.number}` : "Back to your path",
        }}
        handlers={{
          primary: () =>
            router.push(
              next
                ? `/lesson/${encodeURIComponent(next.id)}?objective=0`
                : "/learn",
            ),
          // Same address, so a reload is what starts a fresh round.
          secondary: () => window.location.reload(),
        }}
      />
    );
  }

  return (
    <div className="animate-rise-lg space-y-6 text-center">
      <div>
        {/* The score lands first and counts up; the rest follows. */}
        <RollingNumber
          value={percentage}
          from={0}
          suffix="%"
          className="flex justify-center text-5xl font-bold"
        />
        <p className="animate-rise-late mt-2 text-ink-muted">
          {correct} of {total} correct on {topicName}
        </p>
      </div>

      <p className="animate-rise-late text-sm text-ink-subtle">
        {percentage >= 80
          ? "Strong round."
          : "Worth another go before you move on."}
      </p>

      {/* Never a link back to the list of all topics. Finishing a topic should
          point at the next one; finishing a round she has not yet passed
          should point at what would get her there. Dropping her on the course
          roadmap makes her choose again, having just been told what to do. */}
      {/* Held back until the outcome is known, so the buttons arrive once
          rather than appearing as one set and swapping for another. The
          space is kept so nothing below jumps. */}
      <div
        className={cn(
          "flex min-h-28 flex-col items-stretch gap-3 sm:mx-auto sm:max-w-xs",
          outcome && "stagger",
        )}
        style={{ "--stagger-start": "160ms" } as React.CSSProperties}
      >
        {outcome === null ? null : outcome.passed && outcome.next ? (
          <>
            <Link
              href={`/lesson/${encodeURIComponent(outcome.next.id)}?objective=0`}
              className="btn btn-primary"
            >
              Next topic: {outcome.next.name}
            </Link>
            <Link
              href={`/quiz/${encodeURIComponent(topicId)}`}
              className="btn btn-secondary"
            >
              Another round on {topicName}
            </Link>
          </>
        ) : outcome?.passed ? (
          <Link
            href="/learn"
            className="btn btn-primary"
          >
            That is the last topic — back to your path
          </Link>
        ) : (
          <>
            <Link
              href={`/quiz/${encodeURIComponent(topicId)}`}
              className="btn btn-primary"
            >
              Another round
            </Link>
            <Link
              href={`/lesson/${encodeURIComponent(topicId)}`}
              className="btn btn-secondary"
            >
              Read the lesson again
            </Link>
          </>
        )}
      </div>
    </div>
  );
}
