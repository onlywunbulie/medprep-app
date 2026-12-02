import Link from "next/link";
import { ClockIcon, ExamIcon, ListChecksIcon, MicrophoneIcon, PencilLineIcon, StethoscopeIcon } from "@phosphor-icons/react/ssr";

import { MockMoment } from "@/components/celebrate/mock-moment";
import { StartExamButton } from "@/components/exam/start-exam-button";
import {
  COMPONENTS,
  PASS_MARK,
  TOTAL_MINUTES,
  type ComponentKind,
} from "@/lib/exam/config";
import { currentExam, lastFinishedExam } from "@/lib/exam/queries";
import { requireUser } from "@/lib/session";
import { cn } from "@/lib/utils";

export const metadata = { title: "Mock exam — MedPrep" };

const ICONS: Record<ComponentKind, typeof ListChecksIcon> = {
  mcq: ListChecksIcon,
  theory: PencilLineIcon,
  practical: StethoscopeIcon,
  viva: MicrophoneIcon,
};

const TONES = {
  primary: "text-primary",
  blue: "text-blue",
  green: "text-green",
  purple: "text-purple",
} as const;

export default async function ExamPage() {
  const user = await requireUser();
  const [exam, last] = await Promise.all([
    currentExam(user.id),
    lastFinishedExam(user.id),
  ]);

  return (
    <main className="mx-auto w-full max-w-3xl flex-1 space-y-6 p-4 pb-28 sm:p-6 sm:pb-24">
      <header>
        <p className="eyebrow flex items-center gap-1.5 text-primary">
          <ExamIcon className="size-3.5" aria-hidden />
          Mock exam
        </p>
        <h1 className="mt-1 text-2xl font-extrabold tracking-tight">
          Sit the whole thing
        </h1>
        <p className="mt-2 text-ink-muted">
          Four papers, marked together the way a professional exam actually
          is — a strong written paper can carry a shaky viva, and no single
          paper decides it on its own. {TOTAL_MINUTES} minutes in total, each
          paper timed separately, and {Math.round(PASS_MARK * 100)}% overall to
          pass.
        </p>
      </header>

      {exam ? (
        <>
          <ol className="space-y-3">
            {COMPONENTS.map((spec) => {
              const state = exam.components.find((c) => c.kind === spec.kind)!;
              const Icon = ICONS[spec.kind];
              const done = state.completedAt !== null;
              const started = state.startedAt !== null && !done;

              return (
                <li
                  key={spec.kind}
                  className={cn(
                    "rounded-card border-2 bg-surface p-5",
                    done ? "border-line" : "border-line",
                  )}
                >
                  <div className="flex flex-col gap-4">
                    <div className="min-w-0">
                      <h2 className="flex items-center gap-2 font-bold">
                        <Icon
                          className={cn("size-5 shrink-0", TONES[spec.tone])}
                          aria-hidden
                        />
                        {spec.label}
                      </h2>
                      <p className="mt-1 text-sm text-ink-muted">
                        {spec.description}
                      </p>
                      <p className="eyebrow mt-2 flex items-center gap-1.5 text-ink-subtle">
                        <ClockIcon className="size-3" aria-hidden />
                        {spec.minutes} min · {spec.items} items ·{" "}
                        {Math.round(spec.weight * 100)}% of the mark
                      </p>
                    </div>

                    {done ? (
                      <span className="shrink-0 text-center">
                        <span className="block text-2xl font-extrabold tabular-nums">
                          {Math.round((state.score ?? 0) * 100)}%
                        </span>
                        <span className="eyebrow text-ink-subtle">marked</span>
                      </span>
                    ) : (
                      <Link
                        href={`/exam/${spec.kind}`}
                        className="btn btn-primary"
                      >
                        {started ? "Resume" : "Start"}
                      </Link>
                    )}
                  </div>
                </li>
              );
            })}
          </ol>

          <p className="text-center text-xs text-ink-subtle">
            Started {exam.startedAt.toLocaleDateString()}. Each paper&rsquo;s
            clock runs from when you open it — closing the tab does not stop it.
          </p>
        </>
      ) : (
        <>
          {last?.grade && (
            <MockMoment
              sessionId={last.sessionId}
              passed={last.grade.passed}
              score={Math.round((last.score ?? 0) * 100)}
              passMark={Math.round(PASS_MARK * 100)}
              bars={COMPONENTS.map((spec) => ({
                label: spec.label,
                score: Math.round(
                  (last.components.find((c) => c.kind === spec.kind)?.score ?? 0) * 100,
                ),
              }))}
            >
            <section
              className={cn(
                "rounded-card border-2 p-6 text-center",
                last.grade.passed
                  ? "border-green/30 bg-correct-soft"
                  : "border-wrong/30 bg-wrong-soft",
              )}
            >
              <p className="eyebrow text-ink-subtle">Your last sitting</p>
              <p className="mt-1 text-2xl font-extrabold tabular-nums">
                {Math.round((last.score ?? 0) * 100)}%
              </p>
              <p
                className={cn(
                  "mt-1 font-extrabold",
                  last.grade.passed ? "text-correct" : "text-wrong",
                )}
              >
                {last.grade.label}
              </p>

              <ul className="mx-auto mt-4 grid max-w-sm grid-cols-2 gap-2 text-left">
                {COMPONENTS.map((spec) => {
                  const state = last.components.find(
                    (c) => c.kind === spec.kind,
                  );
                  return (
                    <li
                      key={spec.kind}
                      className="flex items-baseline justify-between rounded-lg bg-surface px-3 py-2 text-sm"
                    >
                      <span className="text-ink-muted">{spec.label}</span>
                      <span className="font-bold tabular-nums">
                        {Math.round((state?.score ?? 0) * 100)}%
                      </span>
                    </li>
                  );
                })}
              </ul>
            </section>
            </MockMoment>
          )}

          <StartExamButton hasPrevious={Boolean(last)} />
        </>
      )}
    </main>
  );
}
