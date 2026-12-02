"use client";

import { useEffect, useState } from "react";

/** Matches the CSS tokens in app/motion.css. */
export const SPRING_MS = 600;
export const EXIT_MS = 300;

/* ─── Haptics ─────────────────────────────────────────────────────────────── */

let lastBuzz = 0;

/**
 * A light tap on phones for key moments: a right answer, a result, something
 * saved. Throttled so a fast run of taps never rattles. Silently does nothing
 * where vibration is unsupported (iPhones, desktops).
 */
export function haptic(kind: "light" | "success" | "warning" = "light") {
  if (typeof navigator === "undefined" || !("vibrate" in navigator)) return;
  const now = Date.now();
  if (now - lastBuzz < 80) return;
  lastBuzz = now;

  const pattern = { light: 8, success: [10, 60, 14], warning: [16, 50, 16] }[
    kind
  ];
  try {
    navigator.vibrate(pattern);
  } catch {
    // Some browsers throw when the page has not been interacted with yet.
  }
}

/* ─── Page direction ──────────────────────────────────────────────────────── */


export type NavDirection = "forward" | "back" | "ease" | "none";

const depth = (path: string) => path.split("/").filter(Boolean).length;

/** Lessons are a deck of cards, so moving in and out of one still slides. */
const isLesson = (path: string) => path.startsWith("/lesson");

/**
 * How a navigation should look, from the two paths alone.
 *
 * Most pages simply ease in. Going into a lesson slides it in from the right,
 * and leaving one slides it away to the right again. Worked out from the
 * paths so no link has to be tagged by hand.
 */
export function navDirection(from: string, to: string): NavDirection {
  if (from === to) return "none";
  if (!isLesson(from) && !isLesson(to)) return "ease";

  if (to.startsWith(`${from}/`)) return "forward";
  if (from.startsWith(`${to}/`)) return "back";
  return depth(to) < depth(from) ? "back" : "forward";
}

/* ─── Presence ────────────────────────────────────────────────────────────── */

/**
 * Keeps something on screen long enough to animate away after it is closed.
 *
 * Returns whether to render it and whether it is on its way out, so the
 * component can put `data-leaving` on it and let the CSS do the departure.
 */
export function usePresence(open: boolean, exitMs = EXIT_MS) {
  const [mounted, setMounted] = useState(open);
  const [leaving, setLeaving] = useState(false);

  // Opening shows it in the same render, with no flash of nothing.
  if (open && (!mounted || leaving)) {
    setMounted(true);
    setLeaving(false);
  }
  if (!open && mounted && !leaving) {
    setLeaving(true);
  }

  useEffect(() => {
    if (!leaving) return;
    const timer = window.setTimeout(() => {
      setMounted(false);
      setLeaving(false);
    }, exitMs);
    return () => window.clearTimeout(timer);
  }, [leaving, exitMs]);

  return { mounted, leaving };
}

/* ─── Removing a row ──────────────────────────────────────────────────────── */

function springEasing() {
  const value = getComputedStyle(document.documentElement)
    .getPropertyValue("--spring")
    .trim();
  return value || "ease-out";
}

/**
 * Takes a row out of a list: it fades away (200ms), then its space closes on
 * the spring so the rows below glide up into the gap. Resolves when done, so
 * the caller can then refresh the list without anything jumping.
 */
export async function animateRemoval(row: HTMLElement): Promise<void> {
  if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;

  try {
    await row.animate([{ opacity: 1 }, { opacity: 0 }], {
      duration: 200,
      easing: "ease-in",
      fill: "forwards",
    }).finished;

    const style = getComputedStyle(row);
    row.style.overflow = "hidden";
    await row.animate(
      [
        {
          height: `${row.offsetHeight}px`,
          marginTop: style.marginTop,
          marginBottom: style.marginBottom,
          paddingTop: style.paddingTop,
          paddingBottom: style.paddingBottom,
          borderTopWidth: style.borderTopWidth,
          borderBottomWidth: style.borderBottomWidth,
        },
        {
          height: "0px",
          marginTop: "0px",
          marginBottom: "0px",
          paddingTop: "0px",
          paddingBottom: "0px",
          borderTopWidth: "0px",
          borderBottomWidth: "0px",
        },
      ],
      { duration: SPRING_MS, easing: springEasing(), fill: "forwards" },
    ).finished;
  } catch {
    // An older browser that cannot run the curve just skips the animation.
  }
}

/**
 * Scrolls a just-opened card fully into view when it does not fit: on a small
 * phone, a card opened from a path button near the bottom ran under the tab
 * bar. Pass as a ref; it acts once, when the card mounts. The card carries a
 * bottom scroll margin (`scroll-mb-28`) so it stops clear of the tab bar.
 */
export function revealOnOpen(element: HTMLElement | null) {
  if (!element) return;
  requestAnimationFrame(() => {
    const still = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    element.scrollIntoView({ block: "nearest", behavior: still ? "auto" : "smooth" });
  });
}
