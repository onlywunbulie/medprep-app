"use client";

import { useRouter } from "next/navigation";
import { useRef, useState } from "react";
import { CheckIcon, FileArrowUpIcon } from "@phosphor-icons/react/ssr";

import { claimFirst } from "@/app/actions/celebrate";
import { StagedProgress } from "@/components/motion/staged-progress";
import { showMoment } from "@/lib/celebrate/scenes";
import { haptic } from "@/lib/motion";

interface UploadResult {
  uploadId: string;
  title: string;
  topicId: string;
  confidence: "high" | "medium" | "low";
  concepts: string[];
  summary: string;
  offSyllabusNote: string | null;
  questionsCreated: number;
}

/**
 * Slide upload.
 *
 * The wait is genuinely long — reading a deck and writing ten questions takes
 * a minute or two — so the UI names each stage rather than showing an
 * unexplained spinner, which on a slow connection is indistinguishable from a
 * hang.
 */
export function SlideUploader() {
  const router = useRouter();
  const inputRef = useRef<HTMLInputElement | null>(null);
  const [stage, setStage] = useState<"idle" | "uploading" | "reading">("idle");
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<UploadResult | null>(null);

  const busy = stage !== "idle";

  async function upload(file: File) {
    setError(null);
    setResult(null);
    setStage("uploading");

    const form = new FormData();
    form.append("file", file);

    try {
      // The server does storage, reading and generation in one request, so
      // the stage flips as soon as the bytes are away.
      setStage("reading");
      const response = await fetch("/api/uploads", {
        method: "POST",
        body: form,
      });
      const data = await response.json();

      if (!response.ok) {
        setError(data.error ?? "Upload failed.");
        return;
      }

      setResult(data as UploadResult);
      router.refresh();
      // Her first upload ever gets the "First time" sheet.
      const first = await claimFirst("upload").catch(() => false);
      if (first) void showMoment("first-time", { which: "upload" });
      else haptic("success");
    } catch {
      setError("Could not reach the server. Check your connection.");
    } finally {
      setStage("idle");
      if (inputRef.current) inputRef.current.value = "";
    }
  }

  return (
    <div className="space-y-4">
      <div className="rounded-card border border-dashed border-line p-8 text-center">
        <FileArrowUpIcon className="mx-auto size-8 text-ink-subtle" aria-hidden />
        <h2 className="mt-3 font-semibold">Upload your lecture slides</h2>
        <p className="mx-auto mt-1 max-w-sm text-sm text-ink-muted">
          PDF, PowerPoint, Word, or a photo of the slides. You will get
          questions written from what your lecturer actually taught, not the
          topic in general.
        </p>
        <p className="mx-auto mt-2 max-w-sm text-xs text-ink-subtle">
          PDF works best — only the text can be read out of PowerPoint and Word,
          so diagrams in those are lost. Maximum 32 MB.
        </p>

        <input
          ref={inputRef}
          type="file"
          accept="application/pdf,image/png,image/jpeg,image/webp,image/gif,application/vnd.openxmlformats-officedocument.presentationml.presentation,application/vnd.openxmlformats-officedocument.wordprocessingml.document,.pdf,.pptx,.docx,.png,.jpg,.jpeg,.webp"
          disabled={busy}
          onChange={(e) => {
            const file = e.target.files?.[0];
            if (file) void upload(file);
          }}
          className="sr-only"
          id="slide-upload"
        />

        <label
          htmlFor="slide-upload"
          aria-disabled={busy}
          className="btn btn-primary mt-4 cursor-pointer aria-disabled:cursor-not-allowed"
        >
          {stage === "uploading"
            ? "Uploading…"
            : stage === "reading"
              ? "Working on it…"
              : "Choose a file"}
        </label>

        {stage === "reading" && (
          <div className="mt-3 space-y-1">
            <StagedProgress
              lines={[
                "Reading your slides…",
                "Finding the key points…",
                "Matching them to your course…",
                "Writing your summary and questions…",
              ]}
            />
            <p className="text-xs text-ink-subtle">
              This takes a minute or two. Keep this tab open.
            </p>
          </div>
        )}
      </div>

      {error && (
        <p
          role="alert"
          className="rounded-lg bg-wrong-soft p-4 text-sm text-wrong"
        >
          {error}
        </p>
      )}

      {/* A confirmation, not a second copy of the result. The summary and the
          questions both live on the row below, reachable whenever she wants
          them — repeating them here made the page long and implied this was
          the only chance to read them. */}
      {result && (
        <div
          role="status"
          className="animate-rise-lg flex items-start gap-3 rounded-card border-2 border-correct bg-correct-soft p-4"
        >
          <CheckIcon
            className="animate-swell mt-0.5 size-5 shrink-0 text-correct"
            weight="bold"
            aria-hidden
          />
          <p className="text-sm">
            <span className="font-bold">{result.title}</span> is ready —{" "}
            {result.questionsCreated} question
            {result.questionsCreated === 1 ? "" : "s"} and a summary, below.
            {result.confidence !== "high" && (
              <span className="mt-1 block text-ink-muted">
                {result.offSyllabusNote ??
                  "This did not match a curriculum topic cleanly — check the questions before relying on them."}
              </span>
            )}
          </p>
        </div>
      )}
    </div>
  );
}
