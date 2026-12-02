"use client";

import { useMemo, useState } from "react";
import { ArrowRightIcon, CheckIcon } from "@phosphor-icons/react/ssr";

import type { MatchCard } from "@/db/schema";
import { haptic } from "@/lib/motion";
import { cn } from "@/lib/utils";

/**
 * Four pairs to connect: tap one on the left, then its partner on the right.
 *
 * Association practice, which is most of what early clinical knowledge is —
 * drug to mechanism, organism to disease, murmur to lesion. It works because
 * the four answers compete: choosing between four plausible options is what
 * forces the distinction, where a single term and its meaning does not.
 *
 * Wrong pairs bounce rather than being marked. This is the teaching half of
 * the app, so a mistake here should cost a moment, not a score.
 */
/** FNV-1a. Small, fast, and good enough to scatter four items. */
function hash(text: string): number {
  let value = 0x811c9dc5;
  for (let i = 0; i < text.length; i++) {
    value ^= text.charCodeAt(i);
    value = Math.imul(value, 0x01000193);
  }
  return value >>> 0;
}

/** mulberry32 — a seeded generator, so the order is fixed per card. */
function seeded(seed: number): () => number {
  let state = seed;
  return () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = Math.imul(state ^ (state >>> 15), 1 | state);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4_294_967_296;
  };
}

/** Fisher-Yates against the seeded generator: an unbiased, repeatable order. */
function shuffleForCard(card: MatchCard): { text: string; index: number }[] {
  const items = card.pairs.map((pair, index) => ({
    text: pair.right,
    index,
  }));

  const random = seeded(
    hash(card.instruction + card.pairs.map((p) => p.left).join("")),
  );

  for (let i = items.length - 1; i > 0; i--) {
    const j = Math.floor(random() * (i + 1));
    [items[i], items[j]] = [items[j], items[i]];
  }

  return items;
}

export function MatchExercise({
  card,
  onDone,
}: {
  card: MatchCard;
  onDone: () => void;
}) {
  // Shuffled so the answers are not sitting opposite their prompts — but
  // deterministically, seeded from the card's own text.
  //
  // `Math.random()` here would be impure during render, and worse than untidy:
  // this component is server-rendered before it hydrates, so the two passes
  // would disagree on the order and React would have to discard the markup.
  // A seeded shuffle is stable across both, and across re-renders.
  const rights = useMemo(() => shuffleForCard(card), [card]);

  const [picked, setPicked] = useState<number | null>(null);
  const [solved, setSolved] = useState<Set<number>>(new Set());
  const [wrong, setWrong] = useState<number | null>(null);
  /** The pair just solved, so only that one animates rather than all of them. */
  const [justSolved, setJustSolved] = useState<number | null>(null);

  const done = solved.size === card.pairs.length;

  function chooseRight(rightIndex: number) {
    if (picked === null || solved.has(rightIndex)) return;

    if (rightIndex === picked) {
      setSolved((prev) => new Set(prev).add(rightIndex));
      setJustSolved(rightIndex);
      haptic(solved.size + 1 === card.pairs.length ? "success" : "light");
      window.setTimeout(() => setJustSolved(null), 710);
      setPicked(null);
    } else {
      setWrong(rightIndex);
      window.setTimeout(() => setWrong(null), 400);
      setPicked(null);
    }
  }

  return (
    <section className="rounded-card border-2 border-line bg-surface p-6">
      <h2 className="font-bold">{card.instruction}</h2>

      <div className="mt-4 grid grid-cols-2 gap-3">
        <ul className="space-y-2">
          {card.pairs.map((pair, index) => (
            <li key={pair.left}>
              <button
                type="button"
                disabled={solved.has(index)}
                onClick={() => setPicked(index)}
                aria-pressed={picked === index}
                className={cn(
                  "flex w-full items-center gap-2 rounded-xl border-2 p-3 text-left text-sm font-medium wrap-anywhere transition",
                  solved.has(index)
                    ? "border-correct bg-correct-soft text-correct"
                    : picked === index
                      ? "border-primary bg-primary-soft"
                      : "border-line hover:border-primary-line",
                  justSolved === index && "animate-pop",
                )}
              >
                {solved.has(index) && (
                  <CheckIcon className="size-4 shrink-0" weight="bold" aria-hidden />
                )}
                {pair.left}
              </button>
            </li>
          ))}
        </ul>

        <ul className="space-y-2">
          {rights.map((right) => (
            <li key={right.text}>
              <button
                type="button"
                disabled={solved.has(right.index)}
                onClick={() => chooseRight(right.index)}
                className={cn(
                  "flex w-full items-center gap-2 rounded-xl border-2 p-3 text-left text-sm font-medium wrap-anywhere transition",
                  solved.has(right.index)
                    ? "border-correct bg-correct-soft text-correct"
                    : wrong === right.index
                      ? "border-wrong bg-wrong-soft animate-shake"
                      : "border-line hover:border-primary-line",
                  picked === null && !solved.has(right.index) && "opacity-70",
                  justSolved === right.index && "animate-pop",
                )}
              >
                {solved.has(right.index) && (
                  <CheckIcon className="size-4 shrink-0" weight="bold" aria-hidden />
                )}
                {right.text}
              </button>
            </li>
          ))}
        </ul>
      </div>

      {!done ? (
        <p className="mt-4 text-center text-sm text-ink-muted">
          {picked === null
            ? `Pick one on the left. ${card.pairs.length - solved.size} to go.`
            : "Now pick its match on the right."}
        </p>
      ) : (
        <>
          {/* The finish is worth marking. Four correct answers in a row with
              nothing to show for it is the difference between an exercise and
              a chore. */}
          <p className="animate-pop mt-5 flex items-center justify-center gap-2 rounded-xl border-2 border-correct bg-correct-soft py-3 font-extrabold text-correct">
            <CheckIcon className="size-5" weight="bold" aria-hidden />
            All four matched
          </p>

          <button
            type="button"
            onClick={onDone}
            className="btn btn-primary mt-3 w-full"
          >
            Continue
            <ArrowRightIcon className="size-4" aria-hidden />
          </button>
        </>
      )}
    </section>
  );
}
