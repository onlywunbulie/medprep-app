import Link from "next/link";
import { notFound } from "next/navigation";
import { CaretLeftIcon } from "@phosphor-icons/react/ssr";

import { UnitPath } from "@/components/unit-path";
import { computeTopicPath } from "@/lib/learning/path";
import { buildTopicUnits, type TopicUnit } from "@/lib/learning/units";
import {
  completedObjectivesForCourse,
  objectivesForCourse,
} from "@/lib/lesson/queries";
import { getCourseHeader, topicsForCourse } from "@/lib/quiz/queries";
import { requireUser } from "@/lib/session";

/**
 * The full course path: every topic broken into units, every unit a run of
 * lesson nodes ending in a quiz.
 *
 * This is the long view — the whole course laid out end to end, the way a
 * Duolingo section is. The dashboard shows only the current topic, because it
 * answers "what do I do now"; this page answers "where am I going", which is
 * a different question and deserves the room.
 *
 * Built from seeded objectives, so the entire path — often two hundred nodes —
 * renders from two queries and no model call.
 */
export default async function CoursePage({
  params,
}: {
  params: Promise<{ courseId: string }>;
}) {
  const user = await requireUser();
  const { courseId } = await params;
  const decodedId = decodeURIComponent(courseId);

  const course = await getCourseHeader(decodedId);
  if (!course) notFound();

  const [rows, objectivesByTopic, completedByTopic] = await Promise.all([
    topicsForCourse(decodedId, user.id),
    objectivesForCourse(decodedId),
    completedObjectivesForCourse(decodedId, user.id),
  ]);

  const path = computeTopicPath(rows);

  const sections: { topicName: string; units: TopicUnit[] }[] = rows.map(
    (topic) => {
      const status = path.get(topic.id)!.status;
      return {
        topicName: topic.name,
        units: buildTopicUnits({
          topicId: topic.id,
          objectives: objectivesByTopic.get(topic.id) ?? [],
          completedObjectives: completedByTopic.get(topic.id) ?? new Set(),
          quizPassed: status === "passed" || status === "mastered",
          // A topic she has not reached yet stays shut whatever its own
          // internal progress says, so the course reads in order.
          locked: status === "locked",
        }),
      };
    },
  );

  const passedCount = rows.filter((topic) => {
    const status = path.get(topic.id)!.status;
    return status === "passed" || status === "mastered";
  }).length;

  return (
    <div className="mx-auto w-full max-w-3xl flex-1 p-4 pb-28 sm:p-6 sm:pb-24">
      {/* Pinned on a strip of page colour, so the path scrolls under the strip
          instead of showing through the gap above the card. */}
      <div className="sticky top-0 z-20 -mt-2 mb-9 bg-canvas pb-1 pt-2 sm:-mt-4 sm:pt-4">
        <div className="rounded-card bg-primary p-4 text-on-primary shadow-[0_4px_0_0_var(--primary-active)] sm:p-5">
          <div className="flex items-start justify-between gap-4">
            <div className="min-w-0">
              <Link
                href="/learn"
                className="eyebrow inline-flex items-center gap-1 opacity-80 transition hover:opacity-100"
              >
                <CaretLeftIcon className="size-3.5" aria-hidden />
                Roadmap
              </Link>
              <h1 className="text-lg font-extrabold leading-snug text-balance sm:text-2xl">{course.name}</h1>
            </div>

            {rows.length > 0 && (
              <span className="shrink-0 rounded-xl bg-black/20 px-3 py-2 text-center">
                <span className="block text-lg font-extrabold leading-none">
                  {passedCount}/{rows.length}
                </span>
                <span className="eyebrow opacity-80">topics</span>
              </span>
            )}
          </div>
        </div>
      </div>

      {sections.map((section) =>
        section.units.length === 0 ? null : (
          <UnitPath
            key={section.topicName}
            units={section.units}
            topicName={section.topicName}
          />
        ),
      )}
    </div>
  );
}
