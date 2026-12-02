import Link from "next/link";
import { eq } from "drizzle-orm";
import { ExamIcon, FileArrowUpIcon, GraduationCapIcon, LockIcon, PathIcon, TrophyIcon } from "@phosphor-icons/react/ssr";

import { db } from "@/db";
import { streaks, userProfile } from "@/db/schema";
import { EmptyState } from "@/components/empty-state";
import { LevelMenu } from "@/components/level-menu";
import { StreakPopover } from "@/components/streak-popover";
import { StreakMoments } from "@/components/celebrate/streak-moments";
import { UnitPath } from "@/components/unit-path";
import { buildRoadmap, type RoadmapCourse } from "@/lib/learning/roadmap";
import { challengedCourses } from "@/lib/quiz/challenge";
import { buildTopicUnits } from "@/lib/learning/units";
import { completedObjectives, objectivesForTopic } from "@/lib/lesson/queries";
import { dailyActivity, progressSummary } from "@/lib/learning/progress";
import { topicsForLevel } from "@/lib/quiz/queries";
import { requireUser } from "@/lib/session";
import { localDate, streakRanOut } from "@/lib/srs/streak";

export const metadata = { title: "Learn — MedPrep" };

export default async function LearnPage() {
  const user = await requireUser();

  const [profile] = await db
    .select({ level: userProfile.level, timezone: userProfile.timezone })
    .from(userProfile)
    .where(eq(userProfile.userId, user.id))
    .limit(1);

  const [streak] = await db
    .select({
      current: streaks.current,
      longest: streaks.longest,
      lastActiveDate: streaks.lastActiveDate,
      freezesRemaining: streaks.freezesRemaining,
    })
    .from(streaks)
    .where(eq(streaks.userId, user.id))
    .limit(1);

  const level = profile?.level ?? 500;
  const timezone = profile?.timezone ?? "Africa/Lagos";

  const rows = await topicsForLevel(level, user.id);

  // Everything the progress page used to show, now hanging off the streak
  // counter she already glances at.
  const [summary, activity] = await Promise.all([
    progressSummary(user.id),
    dailyActivity(user.id, timezone, 7),
  ]);

  const activeDays = new Set(activity.map((day) => day.date));
  const formatter = new Intl.DateTimeFormat("en-CA", { timeZone: timezone });
  const week = Array.from({ length: 7 }, (_, index) => {
    const date = new Date();
    date.setUTCDate(date.getUTCDate() - (6 - index));
    const key = formatter.format(date);
    return { date: key, active: activeDays.has(key) };
  });

  // A streak whose gap is too long to cover has ended, even though the row
  // keeps the old number until she next studies. Show 0, and the lost sheet.
  const today = localDate(timezone);
  const ranOut = streak ? streakRanOut(streak, today) : false;

  const streakDetail = {
    current: ranOut ? 0 : (streak?.current ?? 0),
    longest: streak?.longest ?? 0,
    week,
    answered: summary.totalAnswered,
    accuracy: summary.overallAccuracy,
    topics: summary.topicsTouched,
    mastered: summary.masteredQuestions,
  };

  const roadmap = buildRoadmap(rows, await challengedCourses(user.id));
  const { current, currentTopic, upcoming } = roadmap;

  const currentNumber = current
    ? current.topics.findIndex((t) => t.id === currentTopic?.id) + 1
    : 0;

  // The path shows the current topic broken into units, rather than every
  // topic in the course as one node each. A 23-topic course would otherwise
  // render 200 nodes, and the point of the path is that there is one obvious
  // thing to do next.
  const units = currentTopic
    ? buildTopicUnits({
        topicId: currentTopic.id,
        objectives: await objectivesForTopic(currentTopic.id),
        completedObjectives: await completedObjectives(
          currentTopic.id,
          user.id,
        ),
        quizPassed:
          currentTopic.status === "passed" ||
          currentTopic.status === "mastered",
      })
    : [];

  return (
    <div className="mx-auto flex w-full max-w-6xl flex-1 gap-8 p-4 pb-28 sm:p-6 sm:pb-24">
      <main className="min-w-0 flex-1">
        <header className="mb-6 flex flex-wrap items-center justify-between gap-3">
          <h1 className="text-xl font-extrabold tracking-tight sm:text-2xl">
            Hello, {user.name.split(" ")[0]}
          </h1>

          <div className="flex shrink-0 items-center gap-3">
            <LevelMenu current={level} />
            <StreakPopover detail={streakDetail} />
            <StreakMoments
              current={streakDetail.current}
              longest={streak?.longest ?? 0}
              lastActiveDate={streak?.lastActiveDate ?? null}
              today={today}
              lost={ranOut ? (streak?.current ?? 0) : 0}
            />
          </div>
        </header>

        {current && currentTopic ? (
          <>
            {/* Where she is, in the terms the roadmap uses: the course, then
                the one topic she is on. Replaces the daily-goal banner —
                a number to hit told her nothing about what to do next.
                Pinned on a strip of page colour, so the path scrolls under
                the strip instead of showing through the gap above it. */}
            <div className="sticky top-0 z-20 -mt-2 mb-9 bg-canvas pb-1 pt-2 sm:-mt-4 sm:pt-4">
              <div className="rounded-card bg-primary p-4 text-on-primary shadow-[0_4px_0_0_var(--primary-active)] sm:p-5">
                <div className="flex items-center justify-between gap-4">
                  <div className="min-w-0">
                    <p className="eyebrow opacity-80">{current.name}</p>
                    <h2 className="text-lg font-extrabold leading-snug text-balance sm:text-2xl">
                      Topic {currentNumber}: {currentTopic.name}
                    </h2>
                  </div>

                  <span className="shrink-0 rounded-xl bg-black/20 px-3 py-2 text-center">
                    <span className="block text-lg font-extrabold leading-none">
                      {current.passedCount}/{current.topicCount}
                    </span>
                    <span className="eyebrow opacity-80">passed</span>
                  </span>
                </div>
              </div>
            </div>

            {units.length > 0 ? (
              <UnitPath
                units={units}
                topicName={currentTopic.name}
                quizProgress={currentTopic.progress}
              />
            ) : (
              <EmptyState icon={PathIcon} title="No path for this topic yet">
                {currentTopic.name} has no learning objectives yet, so there is
                nothing to build a path from.
              </EmptyState>
            )}

            <NextCourseGate current={current} upcoming={upcoming} />
          </>
        ) : rows.length === 0 ? (
          <EmptyState icon={GraduationCapIcon} title="No courses at this level yet">
            There are no courses for {level}L yet. Pick another year from the
            menu above.
          </EmptyState>
        ) : (
          <section className="rounded-card border-2 border-green/30 bg-correct-soft p-8 text-center">
            <TrophyIcon className="mx-auto size-10 text-green" aria-hidden />
            <h2 className="mt-3 text-xl font-extrabold">
              Every course at {level}L is done
            </h2>
            <p className="mt-1 text-ink-muted">
              Move up a year from the menu above, or go back over a topic.
            </p>
          </section>
        )}
      </main>

      <aside className="hidden w-80 shrink-0 space-y-4 xl:block">
        <RailCard
          href="/upload"
          icon={<FileArrowUpIcon className="size-5 text-pink" aria-hidden />}
          title="Upload your slides"
          body="Get quizzed on what your lecturer actually taught."
          action="Choose a file"
        />

        <RailCard
          href="/exam"
          icon={<ExamIcon className="size-5 text-purple" aria-hidden />}
          title="Sit a mock exam"
          body="Four papers, marked together the way the real thing is."
          action="Start"
        />
      </aside>
    </div>
  );
}

/**
 * The foot of the path: what comes next, and what it costs to get there.
 *
 * Shown locked rather than hidden. Seeing the next two courses sitting behind
 * a padlock is what makes the current one feel like progress towards
 * something rather than an arbitrary list.
 */
function NextCourseGate({
  current,
  upcoming,
}: {
  current: RoadmapCourse;
  upcoming: RoadmapCourse[];
}) {
  if (upcoming.length === 0) return null;

  const remaining = current.topicCount - current.passedCount;

  return (
    <section className="mt-6 rounded-card border-2 border-line bg-surface p-5">
      <div className="flex items-center gap-2">
        <LockIcon className="size-4 text-ink-subtle" aria-hidden />
        <h2 className="eyebrow text-ink-subtle">Up next</h2>
      </div>

      <ul className="mt-3 space-y-2">
        {upcoming.slice(0, 2).map((course, index) => (
          <li
            key={course.id}
            className="flex items-center gap-3 rounded-xl bg-raised p-3"
            style={{ opacity: index === 0 ? 1 : 0.6 }}
          >
            <span className="flex size-9 shrink-0 items-center justify-center rounded-full bg-line-strong text-ink-subtle">
              <LockIcon className="size-4" aria-hidden />
            </span>
            <span className="min-w-0 flex-1">
              <span className="block truncate font-bold text-ink-muted">
                {course.name}
              </span>
              <span className="block text-xs text-ink-subtle">
                {course.topicCount} topic{course.topicCount === 1 ? "" : "s"}
              </span>
            </span>
          </li>
        ))}
      </ul>

      <p className="mt-4 text-sm text-ink-muted">
        {remaining === 1
          ? `Pass the last topic in ${current.name} to unlock ${upcoming[0].name}.`
          : `Pass the remaining ${remaining} topics in ${current.name} to unlock ${upcoming[0].name}.`}{" "}
        Or sit one harder paper on {current.name} and skip straight there.
      </p>

      {/* The way out for someone who already knows the material. A final-year
          student made to grind through Internal Medicine to reach Surgery
          abandons the app; this lets her prove it instead. */}
      <Link
        href={`/challenge/${encodeURIComponent(current.id)}`}
        className="btn btn-primary mt-3"
      >
        Jump to {upcoming[0].name}
      </Link>
    </section>
  );
}

function RailCard({
  href,
  icon,
  title,
  body,
  action,
}: {
  href: string;
  icon: React.ReactNode;
  title: string;
  body: string;
  action: string;
}) {
  return (
    <section className="rounded-card border-2 border-line bg-surface p-4">
      <h2 className="flex items-center gap-2 font-bold">
        {icon}
        {title}
      </h2>
      <p className="mt-1 text-sm text-ink-muted">{body}</p>
      <Link
        href={href}
        className="btn btn-primary btn-sm mt-3 w-full"
      >
        {action}
      </Link>
    </section>
  );
}
