"use client";

import Link from "next/link";
import { useCallback, useEffect, useRef, useState, useTransition } from "react";
import { MicrophoneIcon, PaperPlaneRightIcon, SpeakerHighIcon, SpeakerXIcon, SquareIcon } from "@phosphor-icons/react/ssr";

import { answerViva, startViva, type VivaTurnResult } from "@/app/actions/viva";
import { RollingNumber } from "@/components/motion/rolling-number";
import { StagedProgress } from "@/components/motion/staged-progress";
import { TypingDots } from "@/components/motion/typing-dots";
import { haptic } from "@/lib/motion";
import { cn } from "@/lib/utils";
import { useRecorder } from "./use-recorder";
import { useSpeech } from "./use-speech";

interface Turn {
  role: "examiner" | "candidate";
  text: string;
}

interface Verdict {
  score: number | null;
  summary: string | null;
  weakAreas: string[];
}

/**
 * The viva runner.
 *
 * Speaking and typing are equal paths, not a primary and a fallback. She may
 * be in a lecture theatre, on a ward, or in a shared room — a viva trainer
 * that only works out loud is a viva trainer that mostly does not get used.
 */
export function VivaRunner({
  topicId,
  topicName,
  courseId,
  courseName,
}: {
  topicId: string;
  topicName: string;
  courseId: string;
  courseName: string;
}) {
  const [sessionId, setSessionId] = useState<string | null>(null);
  const [turns, setTurns] = useState<Turn[]>([]);
  const [verdict, setVerdict] = useState<Verdict | null>(null);
  const [typed, setTyped] = useState("");
  /** True while the box holds a transcript she has not yet confirmed. */
  const [justTranscribed, setJustTranscribed] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [muted, setMuted] = useState(false);
  const [transcribing, setTranscribing] = useState(false);
  const [pending, startTransition] = useTransition();

  const recorder = useRecorder();
  const speech = useSpeech();
  const endRef = useRef<HTMLDivElement | null>(null);

  const busy = pending || transcribing || recorder.state === "stopping";

  useEffect(() => {
    const still = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    endRef.current?.scrollIntoView({
      behavior: still ? "auto" : "smooth",
      block: "end",
    });
  }, [turns, verdict]);

  /** Speaks the examiner's line. Silence is an acceptable degradation — the
   *  text is always on screen regardless. */
  const playExaminer = useCallback(
    (text: string) => {
      if (muted || !speech.supported) return;
      speech.speak(text);
    },
    [muted, speech],
  );

  function applyResult(result: VivaTurnResult) {
    setTurns((prev) => [
      ...prev,
      { role: "examiner", text: result.examinerReply },
    ]);
    if (result.isComplete) {
      haptic("success");
      setVerdict({
        score: result.score,
        summary: result.summary,
        weakAreas: result.weakAreas,
      });
    }
    playExaminer(result.examinerReply);
  }

  function begin() {
    setError(null);
    startTransition(async () => {
      const result = await startViva({ topicId });
      if (!result.ok) {
        setError(result.error);
        return;
      }
      setSessionId(result.sessionId);
      applyResult(result);
    });
  }

  function send(answer: string, endNow = false) {
    if (!sessionId) return;
    setError(null);
    setTyped("");
    setJustTranscribed(false);

    if (!endNow) {
      setTurns((prev) => [...prev, { role: "candidate", text: answer }]);
    }

    startTransition(async () => {
      const result = await answerViva({ sessionId, answer, endNow });
      if (!result.ok) {
        setError(result.error);
        return;
      }
      applyResult(result);
    });
  }

  async function finishRecording() {
    const file = await recorder.stop();
    if (!file) {
      setError("Nothing was recorded. Try again, or type your answer.");
      return;
    }

    setTranscribing(true);
    setError(null);
    try {
      const form = new FormData();
      form.append("audio", file);
      const response = await fetch("/api/viva/transcribe", {
        method: "POST",
        body: form,
      });
      const data = (await response.json()) as { text?: string; error?: string };

      if (!response.ok || !data.text) {
        setError(data.error ?? "Could not transcribe that. Try typing instead.");
        return;
      }

      // Deliberately NOT sent straight to the examiner. Transcription can
      // hallucinate — a silent or noisy recording has produced a fluent,
      // clinically plausible answer that was never spoken — and being marked
      // on words she did not say is worse than being marked harshly. So the
      // transcript lands in the box for her to read, correct, and send.
      setTyped(data.text);
      setJustTranscribed(true);
    } catch {
      setError("Could not reach the server. Try typing your answer instead.");
    } finally {
      setTranscribing(false);
    }
  }

  if (!sessionId) {
    return (
      <StartScreen
        topicName={topicName}
        pending={pending}
        error={error}
        onStart={begin}
      />
    );
  }

  return (
    <div className="space-y-6">
      <ol className="space-y-4">
        {turns.map((turn, index) => (
          <li
            key={index}
            className={cn(
              "animate-rise max-w-[85%] rounded-2xl px-4 py-3 leading-relaxed",
              turn.role === "examiner"
                ? "bg-surface"
                : "ml-auto bg-primary text-on-primary",
            )}
          >
            <span className="mb-0.5 block text-xs opacity-70">
              {turn.role === "examiner" ? "Examiner" : "You"}
            </span>
            {turn.text}
          </li>
        ))}
      </ol>

      {busy && !verdict && (
        transcribing ? (
          <p className="text-sm text-ink-subtle" aria-live="polite">
            Transcribing…
          </p>
        ) : (
          <TypingDots label="The examiner is thinking" />
        )
      )}

      {error && (
        <p role="alert" className="text-sm text-wrong">
          {error}
        </p>
      )}

      {verdict ? (
        <VerdictPanel
          verdict={verdict}
          topicId={topicId}
          courseId={courseId}
          courseName={courseName}
        />
      ) : (
        <div className="sticky bottom-0 -mx-6 space-y-3 border-t border-line bg-surface px-6 pt-3 pb-[max(1rem,env(safe-area-inset-bottom))]">
          {recorder.state === "recording" ? (
            <div className="flex items-center gap-3">
              <button
                type="button"
                onClick={finishRecording}
                className="btn btn-danger flex-1"
              >
                <SquareIcon className="size-4 fill-current" aria-hidden />
                Stop and answer ({recorder.seconds}s)
              </button>
              <button
                type="button"
                onClick={recorder.cancel}
                className="btn btn-secondary"
              >
                Cancel
              </button>
            </div>
          ) : (
            <div className="space-y-2">
              {justTranscribed && (
                <p className="rounded-lg bg-amber-soft px-3 py-2 text-sm text-amber">
                  Check this is what you said before sending — speech
                  recognition gets medical terms wrong, and occasionally
                  invents them.
                </p>
              )}

              <div className="flex items-end gap-2">
              <textarea
                value={typed}
                onChange={(e) => {
                  setTyped(e.target.value);
                  setJustTranscribed(false);
                }}
                onKeyDown={(e) => {
                  if (e.key === "Enter" && !e.shiftKey && typed.trim()) {
                    e.preventDefault();
                    send(typed.trim());
                  }
                }}
                rows={2}
                disabled={busy}
                placeholder="Type your answer, or use the microphone"
                className="min-h-[3.25rem] flex-1 resize-none rounded-xl border border-line bg-surface px-3 py-3 outline-none transition focus:border-primary focus:ring-2 focus:ring-primary/20 disabled:opacity-60"
              />

              {typed.trim() ? (
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => send(typed.trim())}
                  aria-label="Send answer"
                  className="btn btn-primary btn-icon"
                >
                  <PaperPlaneRightIcon className="size-5" aria-hidden />
                </button>
              ) : (
                <button
                  type="button"
                  disabled={busy || !recorder.supported}
                  onClick={recorder.start}
                  aria-label="Record your answer"
                  title={
                    recorder.supported
                      ? "Record your answer"
                      : "Recording is not supported in this browser"
                  }
                  className="btn btn-primary btn-icon"
                >
                  <MicrophoneIcon className="size-5" aria-hidden />
                </button>
              )}
              </div>
            </div>
          )}

          {recorder.error && (
            <p className="text-sm text-amber">
              {recorder.error}
            </p>
          )}

          <div className="flex items-center justify-between text-sm">
            <button
              type="button"
              disabled={!speech.supported}
              onClick={() => {
                setMuted((m) => !m);
                speech.stop();
              }}
              title={
                speech.supported
                  ? "Read the examiner's questions aloud"
                  : "This browser cannot speak"
              }
              className="btn btn-quiet btn-sm -ml-2"
            >
              {muted || !speech.supported ? (
                <SpeakerXIcon className="size-4" aria-hidden />
              ) : (
                <SpeakerHighIcon className="size-4" aria-hidden />
              )}
              {!speech.supported
                ? "Voice unavailable"
                : muted
                  ? "Voice off"
                  : "Voice on"}
            </button>

            <button
              type="button"
              disabled={busy}
              onClick={() => send("", true)}
              className="btn btn-quiet btn-sm -mr-2"
            >
              End the viva
            </button>
          </div>
        </div>
      )}

      <div ref={endRef} />
    </div>
  );
}

function StartScreen({
  topicName,
  pending,
  error,
  onStart,
}: {
  topicName: string;
  pending: boolean;
  error: string | null;
  onStart: () => void;
}) {
  return (
    <div className="space-y-5 rounded-card border border-line bg-surface p-6">
      <h2 className="text-lg font-semibold">Viva on {topicName}</h2>
      <p className="text-ink-muted">
        The examiner will ask one question at a time and push on your answers,
        the way a real viva runs. Answer out loud with the microphone, or type
        — it makes no difference to the marking.
      </p>
      <p className="text-sm text-ink-subtle">
        Expect six to ten exchanges. You will get an honest score and a list of
        what to revise at the end.
      </p>

      {pending && (
        <StagedProgress
          lines={[
            "Reading the topic…",
            "Choosing where to start…",
            "The examiner is ready in a moment…",
          ]}
        />
      )}

      {error && (
        <p role="alert" className="text-sm text-wrong">
          {error}
        </p>
      )}

      <button
        type="button"
        onClick={onStart}
        disabled={pending}
        className="btn btn-primary w-full"
      >
        {pending ? "The examiner is preparing…" : "Begin the viva"}
      </button>
    </div>
  );
}

function VerdictPanel({
  verdict,
  topicId,
  courseId,
  courseName,
}: {
  verdict: Verdict;
  topicId: string;
  courseId: string;
  courseName: string;
}) {
  const percentage =
    verdict.score === null ? null : Math.round(verdict.score * 100);

  return (
    <section className="animate-rise-lg space-y-5 rounded-card border border-line bg-surface p-6">
      <div>
        <h2 className="text-sm font-medium text-ink-subtle">Examiner&apos;s verdict</h2>
        {percentage !== null && (
          <RollingNumber
            value={percentage}
            from={0}
            suffix="%"
            className="mt-1 flex text-4xl font-bold"
          />
        )}
      </div>

      {verdict.summary && (
        <p className="animate-rise-late leading-relaxed text-ink">
          {verdict.summary}
        </p>
      )}

      {verdict.weakAreas.length > 0 && (
        <div className="animate-rise-late space-y-2">
          <h3 className="text-sm font-medium text-ink-subtle">Go and revise</h3>
          <ul className="list-inside list-disc space-y-1 text-ink">
            {verdict.weakAreas.map((area) => (
              <li key={area}>{area}</li>
            ))}
          </ul>
        </div>
      )}

      <div className="animate-rise-late flex flex-wrap gap-3">
        <Link
          href={`/viva/${encodeURIComponent(topicId)}`}
          className="btn btn-primary"
        >
          Another viva
        </Link>
        <Link
          href={`/quiz/${encodeURIComponent(topicId)}`}
          className="btn btn-secondary"
        >
          Practise MCQs
        </Link>
        <Link
          href={`/learn/${encodeURIComponent(courseId)}`}
          className="btn btn-secondary"
        >
          Back to {courseName}
        </Link>
      </div>
    </section>
  );
}
