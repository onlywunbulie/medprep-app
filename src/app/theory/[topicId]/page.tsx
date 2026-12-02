import Link from "next/link";
import { notFound } from "next/navigation";
import { CaretLeftIcon } from "@phosphor-icons/react/ssr";

import { LockedTopic } from "@/components/locked-topic";
import { TheoryRunner } from "@/components/theory-runner";
import { topicAccess } from "@/lib/learning/access";
import { requireUser } from "@/lib/session";

export default async function TheoryPage({
  params,
}: {
  params: Promise<{ topicId: string }>;
}) {
  const user = await requireUser();
  const { topicId } = await params;
  const decodedId = decodeURIComponent(topicId);

  const access = await topicAccess(decodedId, user.id);
  if (!access) notFound();
  if (!access.allowed) return <LockedTopic access={access} mode="theory" />;

  const topic = access.topic;

  return (
    <main className="mx-auto w-full max-w-2xl flex-1 space-y-5 p-4 pb-28 sm:p-6 sm:pb-24">
      <Link
        href="/learn"
        className="btn btn-quiet btn-sm -ml-2 self-start"
      >
        <CaretLeftIcon className="size-4" aria-hidden />
        Back to your path
      </Link>

      <header>
        <h1 className="text-xl font-bold tracking-tight">{topic.name}</h1>
        <p className="text-sm text-ink-muted">
          Written practice, marked against a scheme.
        </p>
      </header>

      <TheoryRunner
        topicId={decodedId}
        topicName={topic.name}
        courseId={topic.courseId}
      />
    </main>
  );
}
