"use client";

import { useEffect, useState } from "react";

import { cn } from "@/lib/utils";

/** The whole count never takes longer than this. */
const MAX_TOTAL_MS = 500;
/** A single step on its own. */
const STEP_MS = 180;
/** Past this many steps the count moves in bigger strides. */
const MAX_STEPS = 14;

function prefersReducedMotion() {
  return (
    typeof window !== "undefined" &&
    window.matchMedia("(prefers-reduced-motion: reduce)").matches
  );
}

/**
 * A number that counts through its steps instead of jumping.
 *
 * Each step rolls the whole number: up from below when it grows, down from
 * above when it shrinks. One or two steps take ~180ms each; a bigger change
 * moves in strides so the count never runs past half a second.
 *
 * `from` starts the count somewhere else on first show, for results that
 * should count up into view. Without it the first value just appears.
 */
export function RollingNumber({
  value,
  from,
  suffix,
  className,
}: {
  value: number;
  from?: number;
  suffix?: React.ReactNode;
  className?: string;
}) {
  const [shown, setShown] = useState(from ?? value);
  const [direction, setDirection] = useState<"up" | "down" | null>(null);
  const [stepMs, setStepMs] = useState(STEP_MS);

  useEffect(() => {
    if (shown === value) return;

    if (prefersReducedMotion()) {
      const timer = window.setTimeout(() => setShown(value), 0);
      return () => window.clearTimeout(timer);
    }

    const start = shown;
    const diff = value - start;
    const steps = Math.min(Math.abs(diff), MAX_STEPS);
    const each =
      steps <= 2 ? STEP_MS : Math.max(30, Math.floor(MAX_TOTAL_MS / steps));

    let step = 0;
    const tick = () => {
      step += 1;
      setDirection(diff > 0 ? "up" : "down");
      setStepMs(each);
      setShown(Math.round(start + (diff * step) / steps));
    };

    // The first step lands straight away; the rest follow on the beat.
    const first = window.setTimeout(tick, 0);
    const timer = window.setInterval(() => {
      if (step >= steps) {
        window.clearInterval(timer);
        return;
      }
      tick();
    }, each);

    return () => {
      window.clearTimeout(first);
      window.clearInterval(timer);
    };
    // `shown` is deliberately left out: the count is planned once per target.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [value]);

  return (
    <span className={cn("inline-flex items-baseline", className)}>
      <span className="sr-only">
        {value}
        {suffix}
      </span>
      <span aria-hidden className="inline-flex overflow-hidden tabular-nums">
        <span
          key={shown}
          className={cn(
            "inline-block",
            direction === "up" && "animate-roll-up",
            direction === "down" && "animate-roll-down",
          )}
          style={{ "--roll-step": `${stepMs}ms` } as React.CSSProperties}
        >
          {shown}
        </span>
      </span>
      {suffix && <span aria-hidden>{suffix}</span>}
    </span>
  );
}
