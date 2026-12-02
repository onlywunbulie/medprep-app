"use client";

import { useRouter } from "next/navigation";
import { useRef, useState, useTransition } from "react";
import { TrashIcon } from "@phosphor-icons/react/ssr";

import { deleteUpload } from "@/app/actions/uploads";
import { animateRemoval } from "@/lib/motion";

/**
 * Removes an upload, after confirming.
 *
 * Confirmation is inline rather than a dialogue, and the copy names the
 * consequence — the questions go too. Deleting a deck she has practised on
 * also removes that practice, which is not obvious from a bin icon.
 */
export function DeleteUploadButton({
  uploadId,
  filename,
}: {
  uploadId: string;
  filename: string;
}) {
  const router = useRouter();
  const [confirming, setConfirming] = useState(false);
  const [pending, startTransition] = useTransition();
  const self = useRef<HTMLSpanElement>(null);

  if (confirming) {
    return (
      <span ref={self} className="flex w-full items-center gap-2 text-xs">
        <span className="text-ink-muted">Delete this and its questions?</span>
        <button
          type="button"
          disabled={pending}
          onClick={() =>
            startTransition(async () => {
              await deleteUpload({ uploadId });
              // The row leaves before the list redraws without it.
              const row = self.current?.closest("li");
              if (row) await animateRemoval(row);
              router.refresh();
            })
          }
          className="btn btn-danger btn-sm"
        >
          {pending ? "Deleting…" : "Delete"}
        </button>
        <button
          type="button"
          disabled={pending}
          onClick={() => setConfirming(false)}
          className="btn btn-quiet btn-sm"
        >
          Cancel
        </button>
      </span>
    );
  }

  return (
    <button
      type="button"
      onClick={() => setConfirming(true)}
      aria-label={`Delete ${filename}`}
      title="Delete this upload"
      className="btn btn-secondary btn-sm btn-icon shrink-0 text-ink-subtle hover:text-wrong"
    >
      <TrashIcon className="size-4" aria-hidden />
    </button>
  );
}
