"use client";

import { useEffect } from "react";

import { showMoment } from "@/lib/celebrate/scenes";
import { MILESTONES } from "@/lib/celebrate/settings";

const SEEN_KEY = "medprep:streak-seen";
const LOST_KEY = "medprep:streak-lost-shown";

function read(key: string): string | null {
  try { return window.localStorage.getItem(key); } catch { return null; }
}
function write(key: string, value: string) {
  try { window.localStorage.setItem(key, value); } catch { /* private mode */ }
}

/**
 * Plays the streak moments on the Learn page, where the streak chip is.
 *
 * Remembers on this device the last streak it showed. When today's streak is
 * new to it: day 1 gets "Streak started", 3/7/14/30/50/100 get the milestone,
 * anything else the small message bar. A streak that has run out gets the
 * gentle "Streak lost" sheet once.
 */
export function StreakMoments({
  current,
  longest,
  lastActiveDate,
  today,
  lost,
}: {
  current: number;
  longest: number;
  lastActiveDate: string | null;
  today: string;
  /** Length of a streak that has just run out, or 0. */
  lost: number;
}) {
  useEffect(() => {
    if (lost >= 2 && lastActiveDate) {
      if (read(LOST_KEY) === lastActiveDate) return;
      write(LOST_KEY, lastActiveDate);
      write(SEEN_KEY, JSON.stringify({ n: 0, date: today }));
      void showMoment("streak-lost", { lost, best: Math.max(longest, lost) });
      return;
    }

    if (lastActiveDate !== today || current < 1) return;

    let seen: { n: number; date: string } | null = null;
    try { seen = JSON.parse(read(SEEN_KEY) ?? "null"); } catch { seen = null; }
    write(SEEN_KEY, JSON.stringify({ n: current, date: today }));

    // First visit on this device after studying: only day 1 is certainly new.
    if (!seen && current !== 1) return;
    if (seen && seen.n === current && seen.date === today) return;

    if (current === 1) void showMoment("streak-started", {});
    else if (MILESTONES.includes(current)) void showMoment("streak-milestone", { n: current });
    else void showMoment("streak-daily", { from: current - 1, to: current });
  }, [current, longest, lastActiveDate, today, lost]);

  return null;
}
