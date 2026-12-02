"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { BookOpenIcon, CheckIcon, LockIcon, PillIcon } from "@phosphor-icons/react/ssr";

import { NODE_H, NODE_W } from "@/components/node-geometry";
import type { UnitNode } from "@/lib/learning/units";
import { usePresence, revealOnOpen } from "@/lib/motion";
import { cn } from "@/lib/utils";

/**
 * One node on the path, with the card that names it.
 *
 * The two kinds are told apart by their icon: a book for a lesson, a pill for
 * practice. Without that they are indistinguishable circles, and the whole
 * point of the restructure is that she can see teaching and testing alternate.
 *
 * Locked nodes open their card too — refusing the click would leave her unable
 * to find out what she is working towards — but they do not depress under the
 * cursor, because hover is the affordance that promises navigation.
 */
export function UnitNodeButton({
  node,
  className,
}: {
  node: UnitNode;
  className: string;
}) {
  const [open, setOpen] = useState(false);
  // Kept on screen briefly after closing, so the card can lift away.
  const { mounted, leaving } = usePresence(open, 200);
  const locked = node.status === "locked";
  const done = node.status === "done";

  useEffect(() => {
    if (!open) return;
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") setOpen(false);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open]);

  const Icon = node.kind === "lesson" ? BookOpenIcon : PillIcon;

  return (
    <>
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
        {node.status === "current" && !open && (
          <span className="animate-bob absolute -top-10 z-10 flex flex-col items-center">
            <span className="eyebrow rounded-lg border-2 border-line bg-surface px-3 py-1 text-primary shadow-sm">
              Start
            </span>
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
          aria-label={`${node.label}: ${node.detail} — ${
            locked ? "locked" : done ? "completed" : "ready"
          }`}
          title={node.detail}
          className={cn(
            "node-press flex items-center justify-center rounded-full",
            !locked && "node-hover",
            className,
          )}
          style={{ width: NODE_W, height: NODE_H }}
        >
          {/* A locked node keeps its own icon and is greyed out, rather than
              being replaced by a padlock. What kind of node it is stays
              legible whether or not she can open it yet — the state is told
              by colour and by the absence of a hover response. */}
          {done ? (
            <CheckIcon className="size-5" weight="bold" aria-hidden />
          ) : (
            <Icon className={cn("size-5", locked && "opacity-60")} aria-hidden />
          )}
        </button>

        {mounted && (
          <NodeCard node={node} locked={locked} done={done} leaving={leaving} onClose={() => setOpen(false)} />
        )}
      </div>
    </>
  );
}

function NodeCard({
  node,
  locked,
  done,
  leaving,
  onClose,
}: {
  node: UnitNode;
  locked: boolean;
  done: boolean;
  leaving: boolean;
  onClose: () => void;
}) {
  return (
    <div
      ref={revealOnOpen}
      role="dialog"
      aria-label={node.detail}
      data-leaving={leaving || undefined}
      className={cn(
        // Below the navigation, not over it. The tab bar is the way out of
        // whatever this card is offering, so it stays reachable while the card
        // is open — `z-20` against the bar's `z-30`.
        //
        // `node-card` centres it on the column rather than on its node, so a
        // card opened from a node at the far edge of the swing reads the same
        // as one opened from the middle. See globals.css.
        "drop-panel animate-drop node-card absolute left-1/2 top-full z-20 mt-4 scroll-mb-28 scroll-mt-4 w-[min(22rem,calc(100vw_-_1.5rem))] rounded-card p-5 shadow-[0_4px_0_0_var(--node-edge)]",
        locked
          ? "[--node-edge:var(--line-strong)] bg-raised text-ink-muted"
          : "[--node-edge:var(--primary-active)] bg-primary text-on-primary",
      )}
    >
      <span
        aria-hidden
        className={cn(
          // Moves opposite to the card, so it stays under its own node.
          "node-card-arrow absolute -top-1.5 left-1/2 size-3",
          locked ? "bg-raised" : "bg-primary",
        )}
      />

      <p className="eyebrow opacity-70">{node.label}</p>
      <p
        className={cn(
          "mt-1.5 text-lg font-extrabold leading-snug",
          locked && "text-ink",
        )}
      >
        {node.detail}
      </p>

      {locked ? (
        <>
          <p className="mt-3 text-sm leading-relaxed">
            Finish the node before this one to unlock it.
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
        <Link
          href={node.href}
          onClick={onClose}
          className="btn btn-inverse mt-4 w-full"
        >
          {done
            ? node.kind === "lesson"
              ? "Read it again"
              : "Practise again"
            : node.kind === "lesson"
              ? "Start lesson"
              : "Start practice"}
        </Link>
      )}
    </div>
  );
}
