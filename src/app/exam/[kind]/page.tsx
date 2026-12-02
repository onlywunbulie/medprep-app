import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { CaretLeftIcon, ExamIcon, HammerIcon } from "@phosphor-icons/react/ssr";

import { EmptyState } from "@/components/empty-state";
import { McqPaper } from "@/components/exam/mcq-paper";
import { COMPONENTS, specFor, type ComponentKind } from "@/lib/exam/config";
import { currentExam, mcqPaperFor } from "@/lib/exam/queries";
import { openComponent } from "@/lib/exam/start";
import { requireUser } from "@/lib/session";

const KINDS = new Set<string>(COMPONENTS.map((component) => component.kind));

/**
 * One paper of the mock exam.
 *
 * The clock starts server-side the moment this renders, so the time she is
 * shown is the time she has — not a fresh allowance granted by a refresh.
 */
export default async function ExamComponentPage({
  params,
}: {
  params: Promise<{ kind: string }>;
}) {
  const user = await requireUser();
  const { kind } = await params;
  if (!KINDS.has(kind)) notFound();

  const componentKind = kind as ComponentKind;
  const spec = specFor(componentKind);

  const exam = await currentExam(user.id);
  if (!exam) redirect("/exam");

  const started = await openComponent({
    sessionId: exam.sessionId,
    kind: componentKind,
  });

  if (!started.ok) {
    return (
      <main className="mx-auto w-full max-w-2xl flex-1 space-y-6 p-6">
        <p className="rounded-card border-2 border-line bg-surface p-8 text-center">
          {started.error}
        </p>
        <Link
          href="/exam"
          className="btn btn-primary w-full"
        >
          Back to the exam
        </Link>
      </main>
    );
  }

  const questions =
    componentKind === "mcq"
      ? await mcqPaperFor({ sessionId: exam.sessionId, level: exam.level, userId: user.id })
      : [];

  return (
    <main className="mx-auto w-full max-w-2xl flex-1 space-y-6 p-4 pb-28 sm:p-6 sm:pb-24">
      <Link
        href="/exam"
        className="btn btn-quiet btn-sm -ml-2 self-start"
      >
        <CaretLeftIcon className="size-4" aria-hidden />
        Back to the exam
      </Link>

      <header>
        <p className="eyebrow text-ink-subtle">
          {spec.minutes} minutes · {Math.round(spec.weight * 100)}% of the mark
        </p>
        <h1 className="mt-1 text-2xl font-extrabold tracking-tight">
          {spec.label}
        </h1>
      </header>

      {componentKind === "mcq" ? (
        questions.length === 0 ? (
          <NotEnoughQuestions />
        ) : (
          <McqPaper
            sessionId={exam.sessionId}
            secondsLeft={started.secondsLeft}
            questions={questions}
          />
        )
      ) : (
        <EmptyState
          icon={HammerIcon}
          tone="purple"
          title="Not built yet"
          action={{ href: "/exam", label: "Back to the exam" }}
        >
          The {spec.label.toLowerCase()} paper is next. The exam cannot be
          marked until all four are sat, so this sitting will stay open.
        </EmptyState>
      )}
    </main>
  );
}

function NotEnoughQuestions() {
  return (
    <EmptyState
      icon={ExamIcon}
      tone="purple"
      title="No questions yet"
      action={{ href: "/learn", label: "Back to your path" }}
    >
      The paper is drawn from questions written as you work through topics, and
      there are none at your level yet. Do a topic or two and come back.
    </EmptyState>
  );
}
