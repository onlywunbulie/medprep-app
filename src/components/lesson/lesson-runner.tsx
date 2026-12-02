"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { ArrowLeftIcon, ArrowRightIcon, FlagIcon, LightbulbIcon, XIcon } from "@phosphor-icons/react/ssr";

import { claimFirst } from "@/app/actions/celebrate";
import { CelebrationCard } from "@/components/celebrate/celebration-card";
import { showMoment } from "@/lib/celebrate/scenes";
import { SETTINGS } from "@/lib/celebrate/settings";
import {
  completeObjective,
  flagLessonCard,
  warmNextTopic,
} from "@/app/actions/lesson";
import type { LessonCard } from "@/lib/lesson/queries";
import { MatchExercise } from "@/components/lesson/match-exercise";
import { RevealExercise } from "@/components/lesson/reveal-exercise";
import { cn } from "@/lib/utils";

/**
 * Walks through a topic's lesson, one card at a time.
 *
 * One card per screen rather than a scrolling page. The constraint is the
 * point: it forces the material into pieces small enough to hold, and it makes
 * "how much is left" visible, which is most of what keeps someone going.
 *
 * There is no score. This is the part of the app that builds knowledge; being
 * marked on it would turn the first encounter with new material into another
 * exam, which is exactly the thing she already has too much of.
 */
export function LessonRunner({
  topicId,
  topicName,
  objectiveIndex,
  cards,
  next,
}: {
  topicId: string;
  topicName: string;
  /** Null when showing a whole topic rather than one node's objective. */
  objectiveIndex: number | null;
  cards: LessonCard[];
  /** The path node after this one, for the "Up next" row. */
  next: { kind: "lesson" | "quiz"; detail: string; href: string } | null;
}) {
  const router = useRouter();
  const [index, setIndex] = useState(0);
  const finished = index >= cards.length;
  /** The finish card waits for the first-lesson sheet, when there is one. */
  const [showCard, setShowCard] = useState(objectiveIndex === null);

  const back = () => setIndex((i) => Math.max(0, i - 1));

  // Recorded once, when she reaches the end. Firing per card would mark a
  // lesson done that she abandoned halfway, and the path would open the next
  // node on the strength of it.
  const recorded = useRef(false);
  useEffect(() => {
    if (!finished || recorded.current || objectiveIndex === null) return;
    recorded.current = true;

    let settled = false;
    const reveal = () => {
      if (settled) return;
      settled = true;
      setShowCard(true);
    };
    // Never keep her waiting on the network for her finish.
    const fallback = window.setTimeout(reveal, 1500);
    completeObjective({ topicId, objectiveIndex })
      .then(() => claimFirst("lesson"))
      .then((first) => {
        if (!first || settled) return reveal();
        settled = true;
        window.clearTimeout(fallback);
        void showMoment("first-time", { which: "lesson" }).then(() =>
          setShowCard(true),
        );
      })
      .catch(reveal);
  }, [finished, topicId, objectiveIndex]);

  // While she reads, write the next topic's lesson if nothing has yet. Takes
  // twenty-odd seconds, which is time she is spending here anyway — so the
  // next node opens instantly instead of showing her a spinner. Fired once,
  // not awaited, and silent if it fails.
  const warmed = useRef(false);
  useEffect(() => {
    if (warmed.current) return;
    warmed.current = true;
    void warmNextTopic({ topicId });
  }, [topicId]);

  if (finished) {
    // Held for the first-lesson sheet; the space is kept so nothing jumps.
    if (!showCard) return <div aria-hidden className="min-h-96" />;

    const exercises = cards.filter(
      (c) => c.payload.kind === "reveal" || c.payload.kind === "match",
    ).length;

    // The owner's saved "Lesson complete" moment (lib/celebrate).
    return (
      <div className="space-y-3">
        <CelebrationCard
          id="lesson-complete"
          data={{
            cards: cards.length,
            exercises,
            next: next
              ? {
                  label: next.kind === "quiz" ? "Topic quiz" : "Lesson",
                  detail: next.detail,
                  button:
                    next.kind === "quiz"
                      ? "Start the topic quiz"
                      : SETTINGS["lesson-complete"].button,
                }
              : null,
          }}
          handlers={{
            primary: () => {
              if (next) router.push(next.href);
            },
            secondary: () => router.push("/learn"),
          }}
        />
        <p className="text-center text-sm text-ink-muted">
          {objectiveIndex === null
            ? `That is ${topicName} covered.`
            : "That node is done — the next one is open."}{" "}
          <button
            type="button"
            onClick={() => setIndex(0)}
            className="font-bold text-primary underline-offset-2 hover:underline"
          >
            Read it again
          </button>
        </p>
      </div>
    );
  }

  const card = cards[index];

  return (
    <div className="space-y-6">
      {/* Fixed, not sticky. Sticky depends on every ancestor cooperating —
          any overflow or height quirk up the tree silently turns it back into
          a normal element, which is what happened here. Fixed answers to the
          viewport alone.

          The track is `bg-line`, not `bg-raised`: raised is barely off white
          on a white page, so an empty bar was invisible and looked missing. */}
      <div className="fixed inset-x-0 top-0 z-30 flex items-center gap-3 border-b border-line bg-canvas px-4 pb-3 pt-[max(0.75rem,env(safe-area-inset-top))]">
        <Link
          href="/learn"
          aria-label="Leave this lesson"
          className="btn btn-quiet btn-sm btn-icon shrink-0"
        >
          <XIcon className="size-6" aria-hidden />
        </Link>

        <div
          className="h-4 flex-1 overflow-hidden rounded-full bg-line"
          role="progressbar"
          aria-valuenow={index}
          aria-valuemin={0}
          aria-valuemax={cards.length}
          aria-label="Lesson progress"
        >
          <div
            className="h-full rounded-full bg-primary transition-[width] duration-(--spring-duration) ease-(--spring)"
            // A sliver even at zero, so the bar reads as a progress track
            // rather than as an empty box she cannot interpret.
            style={{
              width: `${Math.max(4, (index / cards.length) * 100)}%`,
            }}
          />
        </div>
      </div>

      {/* Clears the fixed header above. */}
      <div aria-hidden className="h-12" />

      {/* Keyed so each card mounts fresh — otherwise a revealed answer or a
          solved match would carry over into the next one. */}
      {/* Each new card rises in and settles. */}
      <div key={card.id} className="animate-rise-lg">
        <CardBody card={card} onDone={() => setIndex((i) => i + 1)} />
      </div>

      <div className="flex items-center justify-between gap-4">
        {/* Going back re-mounts the card, so a revealed answer or a solved
            match resets. That is the honest behaviour for a card she is
            revisiting — the point of coming back is to attempt it again. */}
        <button
          type="button"
          onClick={back}
          disabled={index === 0}
          className="btn btn-quiet btn-sm -ml-2"
        >
          <ArrowLeftIcon className="size-3.5" aria-hidden />
          Previous
        </button>

        <FlagCardButton card={card} />
      </div>
    </div>
  );
}

function CardBody({
  card,
  onDone,
}: {
  card: LessonCard;
  onDone: () => void;
}) {
  const { payload } = card;

  if (payload.kind === "reveal") {
    return <RevealExercise card={payload} onDone={onDone} />;
  }

  if (payload.kind === "match") {
    return <MatchExercise card={payload} onDone={onDone} />;
  }

  return (
    <section className="rounded-card border-2 border-line bg-surface p-6">
      <h2 className="text-xl font-extrabold">{payload.heading}</h2>
      <p className="mt-3 leading-relaxed">{payload.body}</p>

      {payload.keyPoint && (
        <p className="mt-4 flex gap-2.5 rounded-xl bg-primary-soft p-3 text-sm">
          <LightbulbIcon className="mt-0.5 size-4 shrink-0 text-primary" aria-hidden />
          <span className="font-medium">{payload.keyPoint}</span>
        </p>
      )}

      <button
        type="button"
        onClick={onDone}
        className="btn btn-primary mt-6 w-full"
      >
        Got it
        <ArrowRightIcon className="size-4" aria-hidden />
      </button>
    </section>
  );
}

/**
 * Reporting a card. Deliberately one tap with no dialogue — friction here
 * means bad teaching stays up.
 */
function FlagCardButton({ card }: { card: LessonCard }) {
  const [flagged, setFlagged] = useState(card.flaggedByYou);

  if (flagged) {
    return (
      <span className="text-xs text-ink-subtle">
        Reported — thank you
      </span>
    );
  }

  return (
    <button
      type="button"
      onClick={() => {
        setFlagged(true);
        void flagLessonCard({ cardId: card.id });
      }}
      className={cn(
        "btn btn-quiet btn-sm -mr-2",
        "hover:text-wrong",
      )}
      title="Report this card as wrong or unclear"
    >
      <FlagIcon className="size-3.5" aria-hidden />
      This looks wrong
    </button>
  );
}
