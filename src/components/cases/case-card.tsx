"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { ArrowRightIcon, QuotesIcon } from "@phosphor-icons/react/ssr";

import { startCase } from "@/app/actions/cases";
import type { CaseListItem } from "@/lib/cases/queries";

/**
 * One case in the list.
 *
 * The presenting complaint is quoted in the patient's own words rather than
 * summarised, because that is exactly what she gets on the ward: a sentence in
 * lay language, and everything else has to be asked for.
 */
export function CaseCard({ item }: { item: CaseListItem }) {
  const router = useRouter();
  const [pending, setPending] = useState(false);
  const [failed, setFailed] = useState(false);

  const attempted = item.attempts > 0;
  const scored =
    item.bestScore === null ? null : Math.round(item.bestScore * 100);

  async function open() {
    setPending(true);
    setFailed(false);
    try {
      const result = await startCase({ caseId: item.id });
      router.push(`/cases/${result.sessionId}`);
    } catch {
      // A tap that silently does nothing reads as a broken app. Say so, and
      // the card itself is the "try again".
      setPending(false);
      setFailed(true);
    }
  }

  return (
    <button
      type="button"
      onClick={open}
      disabled={pending}
      className="btn-raised block w-full rounded-card border-2 border-line bg-surface p-5 text-left shadow-line transition hover:border-primary-line disabled:opacity-60"
    >
      <div className="flex items-start justify-between gap-4">
        <div className="min-w-0">
          <p className="eyebrow text-ink-subtle">{item.topicName}</p>
          <p className="mt-2 flex gap-2 text-lg font-bold leading-snug">
            <QuotesIcon className="mt-1 size-4 shrink-0 text-primary" aria-hidden />
            <span>{item.presentingComplaint}</span>
          </p>
          <p className="mt-2 text-sm text-ink-muted">{item.patientSummary}</p>
        </div>

        {scored !== null && (
          <span className="shrink-0 rounded-xl bg-correct-soft px-3 py-1.5 text-sm font-extrabold text-correct">
            {scored}%
          </span>
        )}
      </div>

      {failed && (
        <span role="alert" className="mt-4 block text-sm text-wrong">
          Could not open this patient — check your connection and tap to try
          again.
        </span>
      )}

      <span className="mt-4 flex items-center gap-1.5 text-sm font-bold text-primary">
        {pending
          ? "Opening…"
          : failed
            ? "Try again"
            : attempted
              ? "See this patient again"
              : "See this patient"}
        <ArrowRightIcon className="size-4" aria-hidden />
      </span>
    </button>
  );
}
