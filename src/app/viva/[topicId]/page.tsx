import Link from "next/link";
import { notFound } from "next/navigation";
import { CaretLeftIcon } from "@phosphor-icons/react/ssr";

import { LockedTopic } from "@/components/locked-topic";
import { VivaRunner } from "@/components/viva/viva-runner";
import { topicAccess } from "@/lib/learning/access";
import { requireUser } from "@/lib/session";

export default async function VivaPage({
  params,
}: {
  params: Promise<{ topicId: string }>;
}) {
  const user = await requireUser();
  const { topicId } = await params;
  const decodedId = decodeURIComponent(topicId);

  const access = await topicAccess(decodedId, user.id);
  if (!access) notFound();
  if (!access.allowed) return <LockedTopic access={access} mode="viva" />;

  const topic = access.topic;

  return (
    <main className="mx-auto flex w-full max-w-2xl flex-1 flex-col gap-5 p-6">
      <Link
        href="/learn"
        className="btn btn-quiet btn-sm -ml-2 self-start"
      >
        <CaretLeftIcon className="size-4" aria-hidden />
        Back to your path
      </Link>

      <VivaRunner
        topicId={decodedId}
        topicName={topic.name}
        courseId={topic.courseId}
        courseName={topic.courseName}
      />
    </main>
  );
}
