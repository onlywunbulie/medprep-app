"use client";

import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { CheckIcon, ClipboardTextIcon, PaperPlaneRightIcon, XIcon } from "@phosphor-icons/react/ssr";

import { askQuestion, presentCase } from "@/app/actions/cases";
import { claimFirst } from "@/app/actions/celebrate";
import { PopOnChange } from "@/components/motion/pop-on-change";
import { RollingNumber } from "@/components/motion/rolling-number";
import { StagedProgress } from "@/components/motion/staged-progress";
import { TypingDots } from "@/components/motion/typing-dots";
import type { CaseTurn } from "@/db/schema";
import { HISTORY_SECTIONS } from "@/lib/cases/sections";
import { showMoment } from "@/lib/celebrate/scenes";
import { haptic } from "@/lib/motion";
import { cn } from "@/lib/utils";

const MARKING_STEPS = [
  "Reading your history…",
  "Checking what you asked…",
  "Weighing your diagnosis…",
  "Writing your feedback…",
];

interface Verdict {
  score: number;
  diagnosis: string;
  diagnosisCorrect: boolean;
  strengths: string[];
  missed: string[];
  verdict: string;
}

/**
 * The encounter.
 *
 * Two panes on a wide screen, stacked on a phone: the conversation, and a
 * coverage panel that ticks off the parts of a history as she reaches them.
 *
 * The panel is the one concession to it being practice rather than an exam. In
 * a real long case nothing tells you what you have forgotten — but a student
 * who does not yet know the shape of a history cannot discover it by being
 * marked down for missing it afterwards. It shows *what* is untouched, never
 * what to ask, so the questions are still hers to find.
 */
export function EncounterRunner({
  sessionId,
  topicName,
  courseName,
  presentingComplaint,
  patientSummary,
  maxQuestions,
  initialTranscript,
  initialCoverage,
  initialQuestionsAsked,
  finished,
  initialVerdict,
}: {
  sessionId: string;
  topicName: string;
  courseName: string;
  presentingComplaint: string;
  patientSummary: string;
  maxQuestions: number;
  initialTranscript: CaseTurn[];
  initialCoverage: string[];
  initialQuestionsAsked: number;
  finished: boolean;
  initialVerdict: Verdict | null;
}) {
  const [turns, setTurns] = useState<CaseTurn[]>(initialTranscript);
  const [coverage, setCoverage] = useState<string[]>(initialCoverage);
  const [asked, setAsked] = useState(initialQuestionsAsked);
  const [question, setQuestion] = useState("");
  const [presenting, setPresenting] = useState(false);
  const [presentation, setPresentation] = useState("");
  const [verdict, setVerdict] = useState<Verdict | null>(initialVerdict);
  const [error, setError] = useState<string | null>(null);
  const [pending, setPending] = useState(false);

  const done = finished || verdict !== null;
  const outOfQuestions = asked >= maxQuestions;

  // Only turns added in this visit rise in. Reopening a case shows what was
  // already said exactly as it was, with nothing replaying.
  const [firstNewTurn] = useState(initialTranscript.length);
  // Likewise the verdict: revealed when it arrives, simply shown on return.
  const [freshVerdict, setFreshVerdict] = useState(false);

  // Keeps the newest exchange in view as the conversation grows. The first
  // run jumps straight there, so reopening a case does not scroll past it.
  const tail = useRef<HTMLDivElement>(null);
  const scrolledOnce = useRef(false);
  useEffect(() => {
    const smooth =
      scrolledOnce.current &&
      !window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    scrolledOnce.current = true;
    tail.current?.scrollIntoView({
      behavior: smooth ? "smooth" : "auto",
      block: "end",
    });
  }, [turns.length, verdict, pending]);

  async function ask(event: React.FormEvent) {
    event.preventDefault();
    const text = question.trim();
    if (!text || pending) return;

    setError(null);
    setPending(true);

    // Shown immediately, before the round trip — a question that vanishes for
    // several seconds reads as the app having dropped it.
    const now = new Date().toISOString();
    setTurns((current) => [...current, { role: "student", text, at: now }]);
    setQuestion("");

    const result = await askQuestion({ sessionId, question: text });
    setPending(false);

    if (!result.ok) {
      setError(result.error);
      // Put it back rather than lose what she typed.
      setTurns((current) => current.slice(0, -1));
      setQuestion(text);
      return;
    }

    setTurns((current) => [
      ...current,
      { role: "patient", text: result.reply, at: new Date().toISOString() },
    ]);
    setCoverage(result.coverage);
    setAsked(result.questionsAsked);
  }

  async function present(event: React.FormEvent) {
    event.preventDefault();
    if (pending) return;

    setError(null);
    setPending(true);
    const result = await presentCase({ sessionId, presentation });

    if (!result.ok) {
      setPending(false);
      setError(result.error);
      return;
    }

    // Her first case ever gets the "First time" sheet before the verdict.
    const first = await claimFirst("case").catch(() => false);
    setPending(false);
    if (first) await showMoment("first-time", { which: "case" });

    setFreshVerdict(true);
    setVerdict(result);
    setPresenting(false);
    if (!first) haptic("success");
  }

  return (
    <div
      className={cn(
        "mx-auto w-full max-w-5xl flex-1 p-4 sm:p-6",
        // While asking, the question bar is the bottom edge of the screen.
        done || presenting ? "pb-6" : "pb-0 sm:pb-0 lg:pb-6",
      )}
    >
      <div className="mb-4 flex items-center gap-3">
        <Link
          href="/cases"
          aria-label="Leave this encounter"
          className="btn btn-quiet btn-sm btn-icon shrink-0"
        >
          <XIcon className="size-6" aria-hidden />
        </Link>
        <div className="min-w-0">
          <p className="eyebrow truncate text-ink-subtle">
            {courseName} · {topicName}
          </p>
          <p className="truncate text-sm font-bold">{patientSummary}</p>
        </div>
        <PopOnChange
          value={asked}
          className="ml-auto shrink-0 text-sm font-bold tabular-nums text-ink-subtle"
        >
          {asked}/{maxQuestions}
        </PopOnChange>
      </div>

      <div className="grid gap-6 lg:grid-cols-[1fr_16rem]">
        <div className="space-y-4">
          <section className="rounded-card border-2 border-primary-line bg-primary-soft p-4">
            <p className="eyebrow text-primary">The patient says</p>
            <p className="mt-1 text-lg font-bold leading-snug">
              {presentingComplaint}
            </p>
          </section>

          <div className="space-y-3">
            {turns.map((turn, index) => (
              <div
                key={`${turn.at}-${index}`}
                className={cn(
                  "max-w-[85%] rounded-2xl px-4 py-3 leading-relaxed",
                  turn.role === "student"
                    ? "ml-auto bg-primary text-on-primary"
                    : "border-2 border-line bg-surface",
                  index >= firstNewTurn && "animate-rise",
                )}
              >
                <p className="eyebrow mb-1 opacity-70">
                  {turn.role === "student" ? "You" : "Patient"}
                </p>
                <p className="whitespace-pre-wrap">{turn.text}</p>
              </div>
            ))}

            {pending && !presenting && (
              <TypingDots label="The patient is thinking" />
            )}

            {/* Scroll anchor. The effect above targets this. */}
            <div ref={tail} />
          </div>

          {verdict && <VerdictPanel verdict={verdict} reveal={freshVerdict} />}

          {error && (
            <p role="alert" className="text-sm text-wrong">
              {error}
            </p>
          )}

          {/* The question box sits on a bar pinned to the bottom of the
              screen, so on a phone it stays under the thumb however long the
              conversation gets. */}
          {!done && !presenting && (
            <form
              onSubmit={ask}
              className="sticky bottom-0 z-10 -mx-4 space-y-3 border-t border-line bg-surface px-4 pt-3 pb-[max(1rem,env(safe-area-inset-bottom))] sm:-mx-6 sm:px-6 lg:mx-0 lg:rounded-card lg:border-2 lg:p-4"
            >
              <div className="flex gap-2">
                <input
                  value={question}
                  onChange={(e) => setQuestion(e.target.value)}
                  placeholder={
                    outOfQuestions
                      ? "No questions left — present the case"
                      : "Ask the patient a question…"
                  }
                  disabled={pending || outOfQuestions}
                  aria-label="Your question to the patient"
                  autoComplete="off"
                  className="h-12 flex-1 rounded-xl border-2 border-line bg-surface px-3 outline-none transition focus:border-primary focus:ring-2 focus:ring-primary/20 disabled:opacity-60"
                />
                <button
                  type="submit"
                  disabled={pending || outOfQuestions || !question.trim()}
                  aria-label="Ask"
                  className="btn btn-primary btn-icon"
                >
                  <PaperPlaneRightIcon className="size-5" aria-hidden />
                </button>
              </div>

              <button
                type="button"
                onClick={() => setPresenting(true)}
                className="btn btn-secondary w-full"
              >
                <ClipboardTextIcon className="size-4" aria-hidden />
                Present the case
              </button>
            </form>
          )}

          {!done && presenting && (
            <form onSubmit={present} className="animate-rise space-y-3">
              <label htmlFor="presentation" className="block text-sm font-bold">
                Present the case
              </label>
              <p className="text-sm text-ink-muted">
                Summarise the history as you would to a consultant, then give
                your differential and the diagnosis you favour.
              </p>
              <textarea
                id="presentation"
                value={presentation}
                onChange={(e) => setPresentation(e.target.value)}
                rows={8}
                disabled={pending}
                className="w-full rounded-lg border border-line bg-surface px-3 py-2.5 leading-relaxed outline-none transition focus:border-primary focus:ring-2 focus:ring-primary/20"
              />
              <div className="flex gap-2">
                <button
                  type="button"
                  onClick={() => setPresenting(false)}
                  disabled={pending}
                  className="btn btn-secondary"
                >
                  Keep asking
                </button>
                <button
                  type="submit"
                  // Grey until there is something to mark.
                  disabled={pending || !presentation.trim()}
                  className="btn btn-primary flex-1"
                >
                  {pending ? "Marking…" : "Submit for marking"}
                </button>
              </div>
              {pending && <StagedProgress lines={MARKING_STEPS} />}
            </form>
          )}
        </div>

        <CoveragePanel coverage={coverage} />
      </div>
    </div>
  );
}

/**
 * What she has and has not covered.
 *
 * Names the sections and nothing else. Listing the questions inside each would
 * turn the exercise into reading a checklist aloud, which is the habit the
 * long case exists to break.
 */
function CoveragePanel({ coverage }: { coverage: string[] }) {
  const covered = new Set(coverage);

  return (
    <aside className="h-fit rounded-card border-2 border-line bg-surface p-4 lg:sticky lg:top-6">
      <p className="eyebrow text-ink-subtle">Coverage</p>
      <p className="mt-1 text-sm text-ink-muted">
        <PopOnChange value={covered.size}>{covered.size}</PopOnChange> of{" "}
        {HISTORY_SECTIONS.length} parts touched.
      </p>

      <ul className="mt-4 space-y-2.5">
        {HISTORY_SECTIONS.map((section) => {
          const done = covered.has(section.key);
          return (
            <li key={section.key} className="flex items-start gap-2.5">
              {/* Swells as it ticks on — only then, never on first show. */}
              <PopOnChange value={done} kind="swell" className="mt-0.5 shrink-0">
                <span
                  aria-hidden
                  className={cn(
                    "flex size-5 items-center justify-center rounded-full border-2",
                    done
                      ? "border-green bg-green text-on-primary"
                      : "border-line",
                  )}
                >
                  {done && <CheckIcon className="size-3" weight="bold" />}
                </span>
              </PopOnChange>
              <span
                className={cn(
                  "text-sm",
                  done ? "font-bold" : "text-ink-muted",
                )}
              >
                {section.label}
                <span className="sr-only">
                  {done ? " — covered" : " — not yet covered"}
                </span>
              </span>
            </li>
          );
        })}
      </ul>
    </aside>
  );
}

/**
 * The mark, once she has presented.
 *
 * Revealed rather than printed when it first arrives: the score lands first
 * and counts up, then the verdict and the details follow one after another.
 * Reopening a finished case shows it still, with nothing replaying.
 */
function VerdictPanel({
  verdict,
  reveal,
}: {
  verdict: Verdict;
  reveal: boolean;
}) {
  const percent = Math.round(verdict.score * 100);

  return (
    <section
      className={cn(
        "space-y-4 rounded-card border-2 border-line bg-raised p-5",
        reveal && "animate-rise-lg",
      )}
    >
      <div className="flex items-baseline justify-between gap-4">
        <h2 className="text-lg font-extrabold">Verdict</h2>
        <RollingNumber
          value={percent}
          from={reveal ? 0 : undefined}
          suffix="%"
          className="text-lg font-extrabold"
        />
      </div>

      <div
        className={cn("space-y-4", reveal && "stagger")}
        style={{ "--stagger-start": "160ms" } as React.CSSProperties}
      >
        <p className="leading-relaxed">{verdict.verdict}</p>

        <div className="rounded-xl bg-surface p-4">
          <p className="eyebrow text-ink-subtle">The diagnosis was</p>
          <p className="mt-1 font-bold">{verdict.diagnosis}</p>
          <p
            className={cn(
              "mt-1 text-sm font-bold",
              verdict.diagnosisCorrect ? "text-correct" : "text-wrong",
            )}
          >
            {verdict.diagnosisCorrect ? "You got it." : "Not this time."}
          </p>
        </div>

        {verdict.strengths.length > 0 && (
          <div>
            <p className="eyebrow text-correct">What you did well</p>
            <ul className="mt-2 space-y-1.5">
              {verdict.strengths.map((item) => (
                <li key={item} className="text-sm leading-relaxed">
                  {item}
                </li>
              ))}
            </ul>
          </div>
        )}

        {verdict.missed.length > 0 && (
          <div>
            <p className="eyebrow text-wrong">What you missed</p>
            <ul className="mt-2 space-y-1.5">
              {verdict.missed.map((item) => (
                <li key={item} className="text-sm leading-relaxed">
                  {item}
                </li>
              ))}
            </ul>
          </div>
        )}

        <Link
          href="/cases"
          className="btn btn-primary w-full"
        >
          See another patient
        </Link>
      </div>
    </section>
  );
}
