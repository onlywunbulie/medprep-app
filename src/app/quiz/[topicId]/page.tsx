import Link from "next/link";
import { notFound } from "next/navigation";
import { CaretLeftIcon } from "@phosphor-icons/react/ssr";

import { QuestionsLoader } from "@/components/questions-loader";
import { QuizRunner } from "@/components/quiz-runner";
import { RegenerateQuestions } from "@/components/regenerate-questions";
import { LockedTopic } from "@/components/locked-topic";
import { topicAccess } from "@/lib/learning/access";
import { buildQuizSet } from "@/lib/quiz/queries";
import { requireUser } from "@/lib/session";

export default async function QuizPage({
  params,
}: {
  params: Promise<{ topicId: string }>;
}) {
  const user = await requireUser();
  const { topicId } = await params;
  const decodedId = decodeURIComponent(topicId);

  // Checked before anything else: opening a topic can trigger question
  // generation, so an ungated route spends money outside the roadmap as well
  // as walking around it.
  const access = await topicAccess(decodedId, user.id);
  if (!access) notFound();
  if (!access.allowed) return <LockedTopic access={access} mode="quiz" />;

  const topic = access.topic;
  const questions = await buildQuizSet({ topicId: decodedId, userId: user.id });

  return (
    <main className="mx-auto w-full max-w-2xl flex-1 space-y-6 p-4 pb-28 sm:p-6 sm:pb-24">
      <Link
        href="/learn"
        className="btn btn-quiet btn-sm -ml-2 self-start"
      >
        <CaretLeftIcon className="size-4" aria-hidden />
        Back to your path
      </Link>

      <header className="flex items-start justify-between gap-4">
        <div className="min-w-0">
          <h1 className="text-xl font-bold tracking-tight">{topic.name}</h1>
          {topic.description && (
            <p className="mt-1 text-sm text-ink-muted">{topic.description}</p>
          )}
        </div>

        {/* Only once a bank exists — before that, generation is happening
            automatically and offering a second one would be nonsense. */}
        {questions.length > 0 && (
          <div className="shrink-0 pt-1">
            <RegenerateQuestions topicId={decodedId} />
          </div>
        )}
      </header>

      {questions.length === 0 ? (
        <QuestionsLoader topicId={decodedId} topicName={topic.name} />
      ) : (
        <QuizRunner
          topicId={decodedId}
          topicName={topic.name}
          questions={questions}
          statusBefore={access.status}
        />
      )}
    </main>
  );
}
