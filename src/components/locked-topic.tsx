import Link from "next/link";
import { LockIcon } from "@phosphor-icons/react/ssr";

import type { TopicAccess } from "@/lib/learning/access";

/**
 * Shown when a topic is reached before it is unlocked.
 *
 * A page rather than a redirect. Bouncing her back to the roadmap would leave
 * her guessing why the link she clicked did nothing; this says what happened,
 * and offers the topic she can actually open.
 */
export function LockedTopic({
  access,
  mode,
}: {
  access: TopicAccess;
  /** What she was trying to do, so the copy names it. */
  mode: "lesson" | "quiz" | "theory" | "viva";
}) {
  const { topic, unlockedTopic } = access;

  const modeLabel = {
    lesson: "study",
    quiz: "practise",
    theory: "write on",
    viva: "sit a viva on",
  }[mode];

  return (
    <main className="mx-auto w-full max-w-lg flex-1 p-6 pb-24">
      <section className="rounded-card border-2 border-line bg-surface p-8 text-center">
        <span className="mx-auto flex size-16 items-center justify-center rounded-full bg-raised">
          <LockIcon className="size-7 text-ink-subtle" aria-hidden />
        </span>

        <h1 className="mt-4 text-xl font-extrabold">{topic.name} is locked</h1>

        <p className="mt-2 text-ink-muted">
          Topics in {topic.courseName} open in order, so you can {modeLabel}{" "}
          this one once you have passed everything before it.
        </p>

        <div className="mt-6 space-y-2">
          {unlockedTopic && (
            <Link
              href={`/quiz/${encodeURIComponent(unlockedTopic.id)}`}
              className="btn btn-primary w-full"
            >
              Continue with {unlockedTopic.name}
            </Link>
          )}

          <Link
            href="/learn"
            className="btn btn-secondary w-full"
          >
            Back to your roadmap
          </Link>
        </div>
      </section>
    </main>
  );
}
