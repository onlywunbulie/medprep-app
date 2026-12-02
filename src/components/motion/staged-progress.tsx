"use client";

import { useEffect, useState } from "react";

import { cn } from "@/lib/utils";

/** How long each line stays before the next one takes over. */
const LINE_MS = 550;

/**
 * Progress told in steps — "Reading your history… Checking the diagnosis…" —
 * for work that takes a few seconds, instead of a bare spinner or a single
 * word. Each line rises in as it takes over, and the last one stays until the
 * work is done.
 *
 * Mount it while the work runs and unmount it when the result is in.
 */
export function StagedProgress({
  lines,
  className,
}: {
  lines: string[];
  className?: string;
}) {
  const [index, setIndex] = useState(0);

  useEffect(() => {
    if (index >= lines.length - 1) return;
    const timer = window.setTimeout(() => setIndex((i) => i + 1), LINE_MS);
    return () => window.clearTimeout(timer);
  }, [index, lines.length]);

  return (
    <p
      role="status"
      aria-live="polite"
      className={cn("overflow-hidden text-sm text-ink-muted", className)}
    >
      <span key={index} className="animate-rise inline-block">
        {lines[index]}
      </span>
    </p>
  );
}
