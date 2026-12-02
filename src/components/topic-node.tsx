"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { LockIcon, PillIcon } from "@phosphor-icons/react/ssr";

import { NODE_H, NODE_W } from "@/components/node-geometry";
import type { RoadmapTopic } from "@/lib/learning/roadmap";
import { usePresence, revealOnOpen } from "@/lib/motion";
import { cn } from "@/lib/utils";

/**
 * One node on the path, with the card that names it.
 *
 * Topic names no longer sit under every node — 23 labels down a winding column
 * is a wall of text that hides the shape of the path. The name lives in a card
 * instead, revealed on click, which leaves the node itself carrying *status*
 * only: colour for state, a ring for partial progress, and a floating
 * indicator on the one she should open.
 *
 * Locked nodes open their card too. Refusing the click would leave her unable
 * to find out what she is working towards, which is most of the reason to
 * show locked topics at all — but they do not depress under the cursor,
 * because that would promise something the click cannot deliver.
 */

export function TopicNode({
  topic,
  number,
  total,
  isNext,
  className,
}: {
  topic: RoadmapTopic;
  number: number;
  /** Topics in the course, for "Topic 3 of 23". */
  total: number;
  isNext: boolean;
  className: string;
}) {
  const [open, setOpen] = useState(false);
  // Kept on screen briefly after closing, so the card can lift away.
  const { mounted, leaving } = usePresence(open, 200);
  const locked = topic.status === "locked";
  const done = topic.status === "passed" || topic.status === "mastered";

  // Escape closes, which is the shortcut people reach for before they look
  // for a close button.
  useEffect(() => {
    if (!open) return;
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") setOpen(false);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open]);

  return (
    <>
      {/* Catches clicks anywhere else. Rendered behind the card but above the
          rest of the page, so the next click closes rather than navigating. */}
      {open && (
        <button
          type="button"
          aria-label="Close"
          tabIndex={-1}
          onClick={() => setOpen(false)}
          className="fixed inset-0 z-10 cursor-default"
        />
      )}

      <div className="relative flex flex-col items-center">
        {isNext && !open && !locked && (
          <span className="animate-bob absolute -top-10 z-10 flex flex-col items-center">
            <span className="eyebrow rounded-lg border-2 border-line bg-surface px-3 py-1 text-primary shadow-sm">
              {done ? "Review" : "Start"}
            </span>
            {/* Two stacked triangles: the border colour behind, the surface
                colour one pixel up, so the arrow keeps the bubble's outline
                instead of looking pasted on. */}
            <span
              aria-hidden
              className="-mt-px size-0 border-x-[7px] border-t-[7px] border-x-transparent border-t-line"
            />
            <span
              aria-hidden
              className="-mt-[8px] size-0 border-x-[5px] border-t-[5px] border-x-transparent border-t-surface"
            />
          </span>
        )}

        <button
          type="button"
          onClick={() => setOpen((wasOpen) => !wasOpen)}
          aria-expanded={open}
          aria-label={
            locked
              ? `${topic.name} — locked until you pass the topic before it`
              : `${topic.name} — ${topic.requirement ?? "passed"}`
          }
          title={topic.name}
          className={cn(
            "node-press flex items-center justify-center rounded-full",
            !locked && "node-hover",
            className,
          )}
          style={{ width: NODE_W, height: NODE_H }}
        >
          <PillIcon className="size-5 rotate-[22.5deg]" aria-hidden />
        </button>

        {mounted && (
          <TopicCard
            topic={topic}
            number={number}
            total={total}
            locked={locked}
            done={done}
            leaving={leaving}
            onClose={() => setOpen(false)}
          />
        )}
      </div>
    </>
  );
}

function TopicCard({
  topic,
  number,
  total,
  locked,
  done,
  leaving,
  onClose,
}: {
  topic: RoadmapTopic;
  number: number;
  total: number;
  locked: boolean;
  done: boolean;
  leaving: boolean;
  onClose: () => void;
}) {
  return (
    <div
      ref={revealOnOpen}
      role="dialog"
      aria-label={topic.name}
      data-leaving={leaving || undefined}
      className={cn(
        // Below the navigation, and centred on the column rather than on its
        // node — see the notes on the unit node's card.
        "drop-panel animate-drop node-card absolute left-1/2 top-full z-20 mt-4 scroll-mb-28 scroll-mt-4 w-[min(22rem,calc(100vw_-_1.5rem))] rounded-card p-5 shadow-[0_4px_0_0_var(--node-edge)]",
        locked
          ? "[--node-edge:var(--line-strong)] bg-raised text-ink-muted"
          : "[--node-edge:var(--primary-active)] bg-primary text-on-primary",
      )}
    >
      {/* Points back at the node it belongs to. */}
      <span
        aria-hidden
        className={cn(
          // Moves opposite to the card, so it stays under its own node.
          "node-card-arrow absolute -top-1.5 left-1/2 size-3",
          locked ? "bg-raised" : "bg-primary",
        )}
      />

      <p className="eyebrow opacity-70">
        Topic {number} of {total}
      </p>
      <p
        className={cn(
          "mt-1.5 text-lg font-extrabold leading-snug",
          locked && "text-ink",
        )}
      >
        {topic.name}
      </p>

      {topic.description && (
        <p className="mt-2 text-sm leading-relaxed opacity-90">
          {topic.description}
        </p>
      )}

      {locked ? (
        <>
          <p className="mt-3 text-sm leading-relaxed">
            Pass the topic before this one to unlock it.
          </p>
          <span
            aria-disabled
            className="mt-4 flex cursor-not-allowed items-center justify-center gap-2 rounded-xl bg-line-strong px-4 py-3 font-extrabold text-ink-subtle"
          >
            <LockIcon className="size-4" aria-hidden />
            Locked
          </span>
        </>
      ) : (
        <>
          {!done && topic.requirement && (
            <p className="mt-3 text-sm leading-relaxed opacity-90">
              {topic.requirement}
            </p>
          )}

          {/* The lesson leads. Practice is what she already has too much of;
              the teaching is the part that was missing, so it gets the button
              rather than being one of four equal options. */}
          <Link
            href={`/lesson/${encodeURIComponent(topic.id)}`}
            onClick={onClose}
            className="btn btn-inverse mt-4 w-full"
          >
            {topic.attemptedCount > 0 ? "Study again" : "Learn this"}
          </Link>

          <div className="mt-2.5 grid grid-cols-3 gap-2">
            <Link
              href={`/quiz/${encodeURIComponent(topic.id)}`}
              onClick={onClose}
              className="btn btn-tint btn-sm"
            >
              {done ? "Review" : "Practise"}
            </Link>
            <Link
              href={`/theory/${encodeURIComponent(topic.id)}`}
              onClick={onClose}
              className="btn btn-tint btn-sm"
            >
              Theory
            </Link>
            <Link
              href={`/viva/${encodeURIComponent(topic.id)}`}
              onClick={onClose}
              className="btn btn-tint btn-sm"
            >
              Viva
            </Link>
          </div>
        </>
      )}
    </div>
  );
}
