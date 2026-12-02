import Link from "next/link";
import { notFound } from "next/navigation";
import { CaretLeftIcon } from "@phosphor-icons/react/ssr";

import { LessonLoader } from "@/components/lesson/lesson-loader";
import { LessonRunner } from "@/components/lesson/lesson-runner";
import { LockedTopic } from "@/components/locked-topic";
import { topicAccess } from "@/lib/learning/access";
import { buildTopicUnits } from "@/lib/learning/units";
import { lessonForTopic, objectivesForTopic } from "@/lib/lesson/queries";
import { requireUser } from "@/lib/session";

export default async function LessonPage({
  params,
  searchParams,
}: {
  params: Promise<{ topicId: string }>;
  searchParams: Promise<{ objective?: string }>;
}) {
  const user = await requireUser();
  const { topicId } = await params;
  const { objective } = await searchParams;
  const decodedId = decodeURIComponent(topicId);

  const access = await topicAccess(decodedId, user.id);
  if (!access) notFound();
  if (!access.allowed) return <LockedTopic access={access} mode="lesson" />;

  // A lesson node on the path teaches one objective. Without the parameter
  // the whole topic is shown, which is what a direct link gives.
  const parsed = Number(objective);
  const objectiveIndex =
    objective !== undefined && Number.isInteger(parsed) && parsed >= 0
      ? parsed
      : null;

  const topic = access.topic;
  const cards = await lessonForTopic(
    decodedId,
    user.id,
    objectiveIndex ?? undefined,
  );

  // The path node after this one, shown as "Up next" when she finishes.
  let next: { kind: "lesson" | "quiz"; detail: string; href: string } | null =
    null;
  if (objectiveIndex !== null) {
    const nodes = buildTopicUnits({
      topicId: decodedId,
      objectives: await objectivesForTopic(decodedId),
      completedObjectives: new Set(),
      quizPassed: false,
    }).flatMap((unit) => unit.nodes);
    const here = nodes.findIndex((n) => n.objectiveIndex === objectiveIndex);
    const after = here >= 0 ? nodes[here + 1] : undefined;
    if (after) next = { kind: after.kind, detail: after.detail, href: after.href };
  }

  return (
    <main className="mx-auto w-full max-w-2xl flex-1 space-y-6 p-4 pb-10 sm:p-6">
      {/* Only while waiting. Once the lesson is running it supplies its own
          pinned header, and a second heading above it would push the card
          down the screen for no purpose. */}
      {cards.length === 0 && (
        <>
          <Link
            href="/learn"
            className="btn btn-quiet btn-sm -ml-2 self-start"
          >
            <CaretLeftIcon className="size-4" aria-hidden />
            {topic.courseName}
          </Link>

          <header>
            <p className="eyebrow text-ink-subtle">Lesson</p>
            <h1 className="text-xl font-bold tracking-tight">{topic.name}</h1>
          </header>
        </>
      )}

      {cards.length === 0 ? (
        <LessonLoader topicId={decodedId} topicName={topic.name} />
      ) : (
        <>
          <LessonRunner
            topicId={decodedId}
            topicName={topic.name}
            objectiveIndex={objectiveIndex}
            cards={cards}
            next={next}
          />

          {/* Standing disclosure, not a one-off dismissible notice. Lessons
              are model-written and have no answer key to catch an error, so
              she should know that while reading rather than have been told
              once, weeks ago. */}
          <p className="text-center text-xs text-ink-subtle">
            These lessons are written by AI and can be wrong. Check anything
            that surprises you against your notes, and tap “This looks wrong”
            so it gets pulled.
          </p>
        </>
      )}
    </main>
  );
}
