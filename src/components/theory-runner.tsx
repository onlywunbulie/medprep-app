"use client";

import Link from "next/link";
import { useEffect, useState, useTransition } from "react";
import { CheckIcon, XIcon } from "@phosphor-icons/react/ssr";

import {
  nextTheoryQuestion,
  submitTheoryAnswer,
  type TheoryFeedback,
  type TheoryQuestion,
} from "@/app/actions/theory";
import { RollingNumber } from "@/components/motion/rolling-number";
import { StagedProgress } from "@/components/motion/staged-progress";
import { haptic } from "@/lib/motion";
import { cn } from "@/lib/utils";

/**
 * Short-answer and essay practice.
 *
 * The marking is shown criterion by criterion rather than as a single figure,
 * because "6 out of 10" tells her nothing about what to do next, and the whole
 * point of practising theory is finding out which marks she is dropping.
 */
export function TheoryRunner({
  topicId,
  topicName,
  courseId,
}: {
  topicId: string;
  topicName: string;
  courseId: string;
}) {
  const [question, setQuestion] = useState<TheoryQuestion | null>(null);
  const [answer, setAnswer] = useState("");
  const [feedback, setFeedback] = useState<TheoryFeedback | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [pending, startTransition] = useTransition();

  useEffect(() => {
    let cancelled = false;

    async function load() {
      const result = await nextTheoryQuestion({ topicId });
      if (cancelled) return;
      if (result.ok) setQuestion(result.question);
      else setError(result.error);
      setLoading(false);
    }

    void load();
    return () => {
      cancelled = true;
    };
  }, [topicId]);

  function nextQuestion() {
    setFeedback(null);
    setAnswer("");
    setError(null);
    setLoading(true);
    startTransition(async () => {
      const result = await nextTheoryQuestion({ topicId });
      if (result.ok) setQuestion(result.question);
      else setError(result.error);
      setLoading(false);
    });
  }

  if (loading) {
    return (
      <StagedProgress
        className="text-base"
        lines={[
          `Choosing a question on ${topicName}…`,
          "Setting the marking scheme…",
          "Almost ready…",
        ]}
      />
    );
  }

  if (error && !question) {
    return (
      <div className="space-y-4 rounded-card border border-line p-6">
        <p role="alert" className="text-wrong">
          {error}
        </p>
        <button
          type="button"
          onClick={nextQuestion}
          className="btn btn-primary"
        >
          Try again
        </button>
      </div>
    );
  }

  if (!question) return null;

  return (
    <div className="space-y-5">
      <section className="rounded-card border border-line bg-surface p-5">
        <p className="mb-2 text-xs font-medium uppercase tracking-wide text-ink-subtle">
          {question.type === "essay" ? "Essay" : "Short answer"} ·{" "}
          {question.totalMarks} marks
        </p>
        <p className="leading-relaxed">{question.stem}</p>
      </section>

      {feedback ? (
        <FeedbackPanel
          feedback={feedback}
          answer={answer}
          topicId={topicId}
          courseId={courseId}
          onNext={nextQuestion}
        />
      ) : (
        <div className="space-y-3">
          <textarea
            value={answer}
            onChange={(e) => setAnswer(e.target.value)}
            rows={12}
            disabled={pending}
            placeholder="Write your answer as you would in the paper."
            className="w-full resize-y rounded-xl border border-line bg-surface p-4 leading-relaxed outline-none transition focus:border-primary focus:ring-2 focus:ring-primary/20 disabled:opacity-60"
          />

          {error && (
            <p role="alert" className="text-sm text-wrong">
              {error}
            </p>
          )}

          <div className="flex items-center justify-between">
            <span className="text-sm text-ink-subtle">
              {answer.trim().split(/\s+/).filter(Boolean).length} words
            </span>
            <button
              type="button"
              disabled={pending || answer.trim().length < 10}
              onClick={() =>
                startTransition(async () => {
                  setError(null);
                  const result = await submitTheoryAnswer({
                    questionId: question.id,
                    answer,
                  });
                  if (result.ok) {
                    setFeedback(result);
                    haptic("success");
                  }
                  else setError(result.error);
                })
              }
              className="rounded-lg bg-primary px-6 py-3 font-medium text-on-primary transition hover:bg-primary-hover disabled:opacity-60"
            >
              {pending ? "Marking…" : "Submit for marking"}
            </button>
          </div>

          {pending && (
            <StagedProgress
              lines={[
                "Reading your answer…",
                "Checking it against the marking scheme…",
                "Counting your marks…",
                "Writing your feedback…",
              ]}
            />
          )}
        </div>
      )}
    </div>
  );
}

function FeedbackPanel({
  feedback,
  answer,
  topicId,
  courseId,
  onNext,
}: {
  feedback: TheoryFeedback;
  answer: string;
  topicId: string;
  courseId: string;
  onNext: () => void;
}) {
  const percentage = Math.round(feedback.score * 100);

  return (
    <div className="space-y-5">
      {/* The mark lands first and counts up; the reasoning follows. */}
      <section className="animate-rise-lg space-y-4 rounded-card border border-line bg-surface p-5">
        <div className="flex items-baseline gap-3">
          <p className="text-3xl font-bold">
            <RollingNumber value={feedback.awardedMarks} from={0} />
            <span className="text-lg font-normal text-ink-subtle">
              /{feedback.totalMarks}
            </span>
          </p>
          <p className="text-ink-subtle">{percentage}%</p>
        </div>

        <p className="animate-rise-late leading-relaxed text-ink">
          {feedback.overall}
        </p>
      </section>

      <section className="space-y-2">
        <h2 className="text-sm font-medium text-ink-subtle">Mark by mark</h2>
        <ul
          className="stagger space-y-2"
          style={{ "--stagger-start": "240ms" } as React.CSSProperties}
        >
          {feedback.criteria.map((criterion, index) => {
            const full = criterion.awarded >= criterion.marks;
            const none = criterion.awarded === 0;

            return (
              <li
                key={index}
                className={cn(
                  "rounded-card border p-4",
                  full
                    ? "border-correct/40 bg-correct-soft"
                    : none
                      ? "border-wrong/40 bg-wrong-soft"
                      : "border-amber/40 bg-amber-soft",
                )}
              >
                <div className="flex items-start justify-between gap-3">
                  <span className="font-medium">{criterion.criterion}</span>
                  <span className="shrink-0 text-sm font-semibold">
                    {criterion.awarded}/{criterion.marks}
                  </span>
                </div>
                <p className="mt-1.5 text-sm text-ink">
                  {criterion.comment}
                </p>
              </li>
            );
          })}
        </ul>
      </section>

      {feedback.missed.length > 0 && (
        <ListPanel
          title="Points you did not make"
          items={feedback.missed}
          icon="missed"
        />
      )}

      {feedback.errors.length > 0 && (
        <ListPanel
          title="Things you got wrong"
          items={feedback.errors}
          icon="error"
        />
      )}

      <details className="rounded-card border border-line bg-surface p-4">
        <summary className="cursor-pointer font-medium">
          Model answer
        </summary>
        <p className="mt-3 whitespace-pre-wrap leading-relaxed text-ink">
          {feedback.modelAnswer}
        </p>
      </details>

      <details className="rounded-card border border-line bg-surface p-4">
        <summary className="cursor-pointer font-medium">Your answer</summary>
        <p className="mt-3 whitespace-pre-wrap leading-relaxed text-ink-muted">
          {answer}
        </p>
      </details>

      <div className="flex flex-wrap gap-3">
        <button
          type="button"
          onClick={onNext}
          className="btn btn-primary"
        >
          Next question
        </button>
        <Link
          href={`/viva/${encodeURIComponent(topicId)}`}
          className="btn btn-secondary"
        >
          Try the viva
        </Link>
        <Link
          href={`/learn/${encodeURIComponent(courseId)}`}
          className="btn btn-secondary"
        >
          Back to topics
        </Link>
      </div>
    </div>
  );
}

function ListPanel({
  title,
  items,
  icon,
}: {
  title: string;
  items: string[];
  icon: "missed" | "error";
}) {
  return (
    <section className="space-y-2">
      <h2 className="text-sm font-medium text-ink-subtle">{title}</h2>
      <ul className="space-y-1.5">
        {items.map((item) => (
          <li key={item} className="flex items-start gap-2">
            {icon === "error" ? (
              <XIcon
                className="mt-1 size-4 shrink-0 text-wrong"
                aria-hidden
              />
            ) : (
              <CheckIcon
                className="mt-1 size-4 shrink-0 text-amber"
                aria-hidden
              />
            )}
            <span className="text-ink">{item}</span>
          </li>
        ))}
      </ul>
    </section>
  );
}
