"use client";

import { useEffect, useState } from "react";
import { ClockIcon } from "@phosphor-icons/react/ssr";

import { cn } from "@/lib/utils";

/**
 * The countdown on a paper.
 *
 * Seeded from the server's remaining time, not from the paper's full duration,
 * so a refresh shows what is genuinely left rather than granting a fresh
 * allowance. It ticks locally between renders because a request per second
 * would be absurd, but the server's figure is what decides anything.
 *
 * `onExpire` fires once, and the paper submits whatever has been answered —
 * running out of time in a real exam means your script is collected, not that
 * your work is discarded.
 */
export function ExamClock({
  secondsLeft,
  onExpire,
}: {
  secondsLeft: number;
  onExpire: () => void;
}) {
  const [remaining, setRemaining] = useState(secondsLeft);

  useEffect(() => {
    if (remaining <= 0) return;
    const id = window.setInterval(() => {
      setRemaining((value) => Math.max(0, value - 1));
    }, 1_000);
    return () => window.clearInterval(id);
  }, [remaining]);

  useEffect(() => {
    if (remaining === 0) onExpire();
    // Deliberately not depending on onExpire: the caller re-creates it each
    // render, and depending on it would fire submission on every tick.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [remaining]);

  const minutes = Math.floor(remaining / 60);
  const seconds = remaining % 60;
  const urgent = remaining <= 60;

  return (
    <span
      role="timer"
      aria-live={urgent ? "assertive" : "off"}
      className={cn(
        "inline-flex items-center gap-1.5 rounded-xl border-2 px-3 py-1.5 font-bold tabular-nums",
        urgent
          ? "border-wrong bg-wrong-soft text-wrong"
          : "border-line bg-surface text-ink",
      )}
    >
      <ClockIcon className="size-4" aria-hidden />
      {minutes}:{String(seconds).padStart(2, "0")}
      <span className="sr-only">remaining</span>
    </span>
  );
}
