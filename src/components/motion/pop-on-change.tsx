"use client";

import { useState } from "react";

import { cn } from "@/lib/utils";

/**
 * Gives its contents a quick pop whenever `value` changes — never on first
 * show. For counters and badges ("3/20", "4 of 11"), and with `kind="swell"`
 * for something switching on, like a tick.
 */
export function PopOnChange({
  value,
  kind = "count",
  className,
  children,
}: {
  value: unknown;
  kind?: "count" | "swell";
  className?: string;
  children: React.ReactNode;
}) {
  // Tracking the previous value in state is React's own pattern for reacting
  // to a prop change during render, without an effect.
  const [previous, setPrevious] = useState(value);
  const [changes, setChanges] = useState(0);

  if (!Object.is(previous, value)) {
    setPrevious(value);
    setChanges(changes + 1);
  }

  return (
    <span
      key={changes}
      className={cn(
        "inline-block",
        changes > 0 &&
          (kind === "swell" ? "animate-swell" : "animate-count-pop"),
        className,
      )}
    >
      {children}
    </span>
  );
}
