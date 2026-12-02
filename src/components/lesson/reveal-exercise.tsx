"use client";

import { useState } from "react";
import { ArrowRightIcon, CheckIcon, EyeIcon } from "@phosphor-icons/react/ssr";

import type { RevealCard } from "@/db/schema";
import { cn } from "@/lib/utils";

/**
 * A flashcard: a question, a hidden answer, and a button to check.
 *
 * The pause before the reveal is the whole mechanism — attempting recall and
 * failing, then seeing the answer, embeds it far better than reading the pair
 * together does, and costs a second.
 *
 * Which means the answer must actually be hidden. An earlier version showed
 * the term in full above the button, on the assumption that the term was a
 * vocabulary item and the meaning was the answer. It is not: the model writes
 * `prompt` as a question and `term` as its answer, so the card was handing
 * over the answer and then inviting her to guess it.
 *
 * Blurred rather than removed, so she can see that an answer exists and
 * roughly how much of it there is. It is also kept out of the accessibility
 * tree until revealed — a screen reader announcing it would defeat the
 * exercise exactly as showing it does.
 */
export function RevealExercise({
  card,
  onDone,
}: {
  card: RevealCard;
  onDone: () => void;
}) {
  const [revealed, setRevealed] = useState(false);

  return (
    <section className="rounded-card border-2 border-line bg-surface p-6">
      <p className="eyebrow text-ink-subtle">Can you answer this?</p>

      <p className="mt-2 leading-relaxed">{card.prompt}</p>

      {!revealed && (
        <p className="mt-4 text-sm text-ink-muted">
          Answer it in your head first — then check yourself.
        </p>
      )}

      <button
        type="button"
        onClick={() => setRevealed(true)}
        disabled={revealed}
        aria-hidden={!revealed}
        tabIndex={revealed ? -1 : undefined}
        aria-label="Show the answer"
        className={cn(
          "mt-4 block w-full rounded-xl border-2 p-4 text-left transition-[filter,border-color] duration-200",
          revealed
            ? "animate-pop cursor-default border-correct bg-correct-soft"
            : "select-none border-line bg-raised blur-[7px]",
        )}
      >
        <span className="eyebrow flex items-center gap-1.5 text-correct">
          {revealed && (
            <CheckIcon className="size-3.5" weight="bold" aria-hidden />
          )}
          Answer
        </span>

        <span className="mt-1.5 block text-xl font-extrabold text-primary">
          {card.term}
        </span>

        <span className="mt-1.5 block leading-relaxed">{card.meaning}</span>

        {card.note && (
          <span className="mt-2 block text-sm text-ink-muted">{card.note}</span>
        )}
      </button>

      {!revealed ? (
        <button
          type="button"
          onClick={() => setRevealed(true)}
          className="btn btn-primary mt-4 w-full"
        >
          <EyeIcon className="size-4" aria-hidden />
          Show me the answer
        </button>
      ) : (
        <button
          type="button"
          onClick={onDone}
          className="btn btn-primary mt-4 w-full"
        >
          Continue
          <ArrowRightIcon className="size-4" aria-hidden />
        </button>
      )}
    </section>
  );
}
