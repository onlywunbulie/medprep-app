"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { LightningIcon } from "@phosphor-icons/react/ssr";

import { Sheet } from "@/components/motion/sheet";
import { usePresence } from "@/lib/motion";
import { SHEET_DELAY_MS, useRoomy } from "@/lib/use-roomy";
import { cn } from "@/lib/utils";

/**
 * The streak, and everything that used to be on the progress page.
 *
 * That page was a destination nobody visited: her numbers are worth a glance,
 * not a trip. They now hang off the thing she already looks at.
 *
 * Two shapes, one content. With a mouse it is a panel that drops from the
 * counter on hover. On a phone it is a bottom sheet: in thumb reach, and
 * closed the way it came, with a swipe down.
 */

export interface StreakDetail {
  current: number;
  longest: number;
  /** Last seven days, oldest first: whether she studied each day. */
  week: { date: string; active: boolean }[];
  answered: number;
  accuracy: number | null;
  topics: number;
  mastered: number;
}

const DAY_INITIALS = ["S", "M", "T", "W", "T", "F", "S"];

/** Long enough to cross a corner, short enough not to feel sticky. */
const CLOSE_DELAY_MS = 180;

export function StreakPopover({ detail }: { detail: StreakDetail }) {
  return useRoomy() ? (
    <HoverPanel detail={detail} />
  ) : (
    <PhoneSheet detail={detail} />
  );
}

function Trigger({
  detail,
  open,
  ...props
}: {
  detail: StreakDetail;
  open: boolean;
} & React.ButtonHTMLAttributes<HTMLButtonElement>) {
  return (
    <button
      type="button"
      aria-expanded={open}
      aria-label={`${detail.current} day streak. Longest ${detail.longest}.`}
      className="btn btn-secondary btn-sm btn-chip"
      data-cb-streak
      {...props}
    >
      <LightningIcon
        weight="fill"
        className="size-5 text-yellow"
        aria-hidden
      />
      {/* The streak-up moment rolls this number (lib/celebrate). */}
      <span data-cb-roll>{detail.current}</span>
    </button>
  );
}

/* ─── Phone ───────────────────────────────────────────────────────────────── */

function PhoneSheet({ detail }: { detail: StreakDetail }) {
  const [open, setOpen] = useState(false);
  const close = useCallback(() => setOpen(false), []);

  return (
    <>
      <Trigger
        detail={detail}
        open={open}
        onClick={() => window.setTimeout(() => setOpen(true), SHEET_DELAY_MS)}
      />
      <Sheet open={open} onClose={close} label="Your streak">
        <StreakBody detail={detail} />
      </Sheet>
    </>
  );
}

/* ─── Mouse ───────────────────────────────────────────────────────────────────
   Two things make the hover behave. There is no gap between the trigger and
   the panel — the space is padding *inside* the hover area rather than margin
   outside it, so moving the cursor across never leaves. And closing is
   delayed, so a cursor that clips a corner on its way in does not dismiss the
   thing it is travelling towards.

   Clicking pins it open. An expanding panel that vanishes on mouse-out is
   unusable — "See more" is a target you have to travel to, and it must still
   be there when you arrive. */

function HoverPanel({ detail }: { detail: StreakDetail }) {
  const [open, setOpen] = useState(false);
  const [pinned, setPinned] = useState(false);
  // Bumped on each close, so the next opening starts collapsed again rather
  // than springing to full height under the cursor.
  const [opening, setOpening] = useState(0);
  const closeTimer = useRef<number | null>(null);
  const root = useRef<HTMLDivElement>(null);
  const { mounted, leaving } = usePresence(open, 200);

  function cancelClose() {
    if (closeTimer.current !== null) {
      window.clearTimeout(closeTimer.current);
      closeTimer.current = null;
    }
  }

  function scheduleClose() {
    if (pinned) return;
    cancelClose();
    closeTimer.current = window.setTimeout(() => {
      setOpen(false);
      setOpening((n) => n + 1);
    }, CLOSE_DELAY_MS);
  }

  // Pinned open, it behaves like a dialogue: Escape or a click elsewhere.
  useEffect(() => {
    if (!pinned) return;

    const close = () => {
      setOpen(false);
      setPinned(false);
      setOpening((n) => n + 1);
    };

    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") close();
    };
    const onClick = (event: MouseEvent) => {
      if (!root.current?.contains(event.target as Node)) close();
    };

    window.addEventListener("keydown", onKey);
    window.addEventListener("mousedown", onClick);
    return () => {
      window.removeEventListener("keydown", onKey);
      window.removeEventListener("mousedown", onClick);
    };
  }, [pinned]);

  useEffect(() => cancelClose, []);

  return (
    <div
      ref={root}
      className="relative"
      onMouseEnter={() => {
        cancelClose();
        setOpen(true);
      }}
      onMouseLeave={scheduleClose}
    >
      <Trigger
        detail={detail}
        open={open}
        onClick={() => {
          setOpen(true);
          setPinned((wasPinned) => !wasPinned);
        }}
        onFocus={() => setOpen(true)}
      />

      {mounted && (
        // Padding, not margin: the offset has to sit inside the hover area or
        // the cursor leaves on its way to the panel.
        <div
          data-leaving={leaving || undefined}
          className={cn(
            "drop-panel absolute right-0 top-full z-40 pt-2",
            !leaving && "animate-drop",
          )}
        >
          <div
            role="dialog"
            aria-label="Your streak"
            className="relative w-[min(20rem,calc(100vw_-_2rem))] rounded-card border-2 border-line bg-surface p-5 shadow-lg"
          >
            {/* A rotated square rather than two stacked triangles. Its lower
                half sits inside the panel and is filled with the same surface
                colour, so it paints over the panel's top border — which is
                what removed the seam that made the arrow read as a separate
                shape. Two of its borders become the arrow's outline. */}
            <span
              aria-hidden
              className="absolute -top-[7px] right-6 size-3 rotate-45 rounded-tl-sm border-l-2 border-t-2 border-line bg-surface"
            />
            <StreakBody key={opening} detail={detail} />
          </div>
        </div>
      )}
    </div>
  );
}

/* ─── Content ─────────────────────────────────────────────────────────────── */

function StreakBody({ detail }: { detail: StreakDetail }) {
  const [expanded, setExpanded] = useState(false);

  return (
    <>
      <p className="text-3xl font-extrabold leading-none">
        {detail.current}
        <span className="ml-1.5 text-base font-bold text-ink-muted">
          day streak
        </span>
      </p>
      <p className="eyebrow mt-1 text-ink-subtle">
        Longest {detail.longest} day{detail.longest === 1 ? "" : "s"}
      </p>

      {/* The week at a glance. A streak is a claim about consecutive days, so
          showing the days is the only honest way to show it. */}
      <ul className="mt-4 flex justify-between gap-1">
        {detail.week.map((day, index) => (
          <li key={day.date} className="flex flex-col items-center gap-1">
            <span className="eyebrow text-ink-subtle">
              {DAY_INITIALS[new Date(day.date).getUTCDay()] ??
                DAY_INITIALS[index]}
            </span>
            <span
              title={day.date}
              className={cn(
                "flex size-7 items-center justify-center rounded-full",
                day.active ? "bg-amber-soft" : "bg-raised",
              )}
            >
              {day.active && (
                <LightningIcon
                  weight="fill"
                  className="size-3.5 text-yellow"
                  aria-hidden
                />
              )}
            </span>
          </li>
        ))}
      </ul>

      {expanded ? (
        <div className="mt-5 space-y-4">
          {/* Newly shown, so they arrive one after another. */}
          <ul className="stagger grid grid-cols-2 gap-2">
            {[
              { label: "Answered", value: String(detail.answered) },
              {
                label: "Accuracy",
                value:
                  detail.accuracy === null
                    ? "—"
                    : `${Math.round(detail.accuracy * 100)}%`,
              },
              { label: "Topics", value: String(detail.topics) },
              { label: "Mastered", value: String(detail.mastered) },
            ].map((stat) => (
              <li key={stat.label} className="rounded-xl bg-raised px-3 py-2">
                <p className="font-extrabold tabular-nums">
                  {stat.value}
                </p>
                <p className="eyebrow text-ink-subtle">{stat.label}</p>
              </li>
            ))}
          </ul>

          <button
            type="button"
            onClick={() => setExpanded(false)}
            className="btn btn-quiet btn-sm w-full"
          >
            Show less
          </button>
        </div>
      ) : (
        <button
          type="button"
          // Expanding does not pin. Moving off the panel closes it, expanded
          // or not. Clicking the counter itself still pins, which is the route
          // for keyboard, where there is no hover at all.
          onClick={() => setExpanded(true)}
          className="btn btn-primary mt-5 w-full"
        >
          See more
        </button>
      )}
    </>
  );
}
