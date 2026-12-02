"use client";

import { useEffect, useState } from "react";

import { claimFirst } from "@/app/actions/celebrate";
import { CelebrationCard } from "@/components/celebrate/celebration-card";
import { showMoment } from "@/lib/celebrate/scenes";
import { cn } from "@/lib/utils";

const SEEN_KEY = "medprep:mock-celebrated";

/** Decided once per sitting, however many times the page mounts. */
const decisions = new Map<string, Promise<"plain" | "card">>();
const settled = new Set<string>();
function decide(sessionId: string, passed: boolean) {
  let decision = decisions.get(sessionId);
  // Still deciding (React mounting twice): share it. Already played: plain.
  if (decision) return settled.has(sessionId) ? Promise.resolve("plain" as const) : decision;

  let seen: string | null = null;
  try { seen = window.localStorage.getItem(SEEN_KEY); } catch { /* private mode */ }
  if (seen === sessionId) {
    decision = Promise.resolve("plain");
  } else {
    try { window.localStorage.setItem(SEEN_KEY, sessionId); } catch { /* private mode */ }
    const result = passed ? ("card" as const) : ("plain" as const);
    decision = claimFirst("mock")
      .then((first) => (first ? showMoment("first-time", { which: "mock" }) : undefined))
      .then(() => result, () => result);
  }
  decisions.set(sessionId, decision);
  void decision.then(() => window.setTimeout(() => settled.add(sessionId), 0));
  return decision;
}

/**
 * The mock exam's result, the first time she sees it: "First mock exam" if it
 * was her first, then the saved "Mock exam passed" card if she passed. After
 * that, and for a fail, the plain result box (`children`) as before.
 */
export function MockMoment({
  sessionId,
  passed,
  score,
  passMark,
  bars,
  children,
}: {
  sessionId: string;
  passed: boolean;
  score: number;
  passMark: number;
  bars: { label: string; score: number }[];
  children: React.ReactNode;
}) {
  const [phase, setPhase] = useState<"deciding" | "plain" | "card">("deciding");

  useEffect(() => {
    let cancelled = false;
    void decide(sessionId, passed).then((next) => {
      if (!cancelled) setPhase(next);
    });
    return () => { cancelled = true; };
  }, [sessionId, passed]);

  if (phase === "card") {
    return <CelebrationCard id="mock-passed" data={{ score, passMark, bars }} handlers={{}} />;
  }
  // Kept in place while deciding, so the page does not jump.
  return <div className={cn(phase === "deciding" && "invisible")}>{children}</div>;
}
