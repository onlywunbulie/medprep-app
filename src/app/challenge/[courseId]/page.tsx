import Link from "next/link";
import { notFound } from "next/navigation";
import { CaretLeftIcon, LockIcon } from "@phosphor-icons/react/ssr";

import { ChallengeRunner } from "@/components/challenge-runner";
import { EmptyState } from "@/components/empty-state";
import { buildRoadmap } from "@/lib/learning/roadmap";
import {
  buildChallengeSet,
  challengeBankSize,
  challengedCourses,
  CHALLENGE_MINIMUM,
  CHALLENGE_PASS,
} from "@/lib/quiz/challenge";
import { getCourseHeader, toPaper, topicsForLevel } from "@/lib/quiz/queries";
import { requireUser } from "@/lib/session";
import { db } from "@/db";
import { userProfile } from "@/db/schema";
import { eq } from "drizzle-orm";

export default async function ChallengePage({
  params,
}: {
  params: Promise<{ courseId: string }>;
}) {
  const user = await requireUser();
  const { courseId } = await params;
  const decodedId = decodeURIComponent(courseId);

  const course = await getCourseHeader(decodedId);
  if (!course) notFound();

  const [profile] = await db
    .select({ level: userProfile.level })
    .from(userProfile)
    .where(eq(userProfile.userId, user.id))
    .limit(1);

  const roadmap = buildRoadmap(
    await topicsForLevel(profile?.level ?? 500, user.id),
    await challengedCourses(user.id),
  );

  const index = roadmap.courses.findIndex((c) => c.id === decodedId);
  const nextCourse = index >= 0 ? roadmap.courses[index + 1] : undefined;

  const available = await challengeBankSize(decodedId, user.id);
  const questions =
    available >= CHALLENGE_MINIMUM
      ? (await buildChallengeSet({ courseId: decodedId, userId: user.id })).map(toPaper)
      : [];

  return (
    <main className="mx-auto w-full max-w-2xl flex-1 space-y-6 p-4 pb-28 sm:p-6 sm:pb-24">
      <Link
        href="/learn"
        className="btn btn-quiet btn-sm -ml-2 self-start"
      >
        <CaretLeftIcon className="size-4" aria-hidden />
        Back to your path
      </Link>

      <header>
        <p className="eyebrow text-primary">Jump ahead</p>
        <h1 className="mt-1 text-2xl font-extrabold tracking-tight">
          {course.name}
        </h1>
      </header>

      {questions.length === 0 ? (
        <EmptyState
          icon={LockIcon}
          title="Not available yet"
          action={{ href: "/learn", label: "Back to your path" }}
        >
          A jump paper needs at least {CHALLENGE_MINIMUM} questions from across{" "}
          {course.name}, and only {available} exist so far. They are written as
          you open topics, so work through a few and this will appear.
        </EmptyState>
      ) : (
        <>
          <section className="rounded-card border-2 border-primary-line bg-primary-soft p-5">
            <p className="text-sm leading-relaxed">
              {questions.length} questions drawn from across {course.name},
              hardest first, spread over its topics. Score{" "}
              <strong>{Math.round(CHALLENGE_PASS * 100)}% or more</strong> and
              the whole course is marked done
              {nextCourse ? `, opening ${nextCourse.name}` : ""}. No feedback
              until the end, and one attempt per question.
            </p>
          </section>

          <ChallengeRunner
            courseId={decodedId}
            courseName={course.name}
            nextCourseName={nextCourse?.name ?? null}
            questions={questions}
          />
        </>
      )}
    </main>
  );
}

export const metadata = { title: "Jump ahead — MedPrep" };
