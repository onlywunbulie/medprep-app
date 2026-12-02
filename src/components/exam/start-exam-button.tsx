"use client";

import { useRouter } from "next/navigation";
import { useTransition } from "react";
import { ExamIcon } from "@phosphor-icons/react/ssr";

import { startExam } from "@/app/actions/exam";

/**
 * Opens a sitting. Only one can be in progress at a time, which the action
 * enforces — two open sittings would let her take the better mark from each
 * paper, and an aggregate she can game is not practice for anything.
 */
export function StartExamButton({ hasPrevious }: { hasPrevious: boolean }) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();

  return (
    <button
      type="button"
      disabled={pending}
      onClick={() =>
        startTransition(async () => {
          const result = await startExam();
          if (result.ok) router.refresh();
        })
      }
      className="btn btn-primary w-full"
    >
      <ExamIcon className="size-5" aria-hidden />
      {pending
        ? "Setting the paper…"
        : hasPrevious
          ? "Sit it again"
          : "Start a mock exam"}
    </button>
  );
}
