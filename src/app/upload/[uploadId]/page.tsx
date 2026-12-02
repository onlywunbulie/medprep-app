import Link from "next/link";
import { notFound } from "next/navigation";
import { CaretLeftIcon, FileTextIcon, PillIcon } from "@phosphor-icons/react/ssr";

import { EmptyState } from "@/components/empty-state";
import { SummaryText } from "@/components/summary-text";
import { getUpload, questionsFromUpload } from "@/lib/quiz/upload-questions";
import { requireUser } from "@/lib/session";

export const metadata = { title: "Slide summary — MedPrep" };

/**
 * The summary written from one of her decks, kept so she can reread it.
 *
 * It used to exist only in the response to the upload itself, which meant
 * leaving the page threw it away — she had paid for a model to read her
 * lecture and got one look at the result.
 */
export default async function UploadSummaryPage({
  params,
}: {
  params: Promise<{ uploadId: string }>;
}) {
  const user = await requireUser();
  const { uploadId } = await params;

  const upload = await getUpload(uploadId, user.id);
  if (!upload) notFound();

  const questions = await questionsFromUpload(uploadId, user.id);

  return (
    <main className="mx-auto w-full max-w-2xl flex-1 space-y-6 p-4 pb-28 sm:p-6 sm:pb-24">
      <Link
        href="/upload"
        className="btn btn-quiet btn-sm -ml-2 self-start"
      >
        <CaretLeftIcon className="size-4" aria-hidden />
        Your slides
      </Link>

      <header>
        <p className="eyebrow flex items-center gap-1.5 text-blue">
          <FileTextIcon className="size-3.5" aria-hidden />
          Summary
        </p>
        <h1 className="mt-1 text-2xl font-extrabold tracking-tight wrap-anywhere">
          {upload.filename}
        </h1>
      </header>

      {upload.summary ? (
        <section className="rounded-card border-2 border-line bg-surface p-5">
          <SummaryText text={upload.summary} />
        </section>
      ) : (
        <EmptyState
          icon={FileTextIcon}
          tone="pink"
          title="No summary yet"
          action={{ href: "/upload", label: "Back to your slides" }}
        >
          {upload.status === "ready"
            ? "This deck was read before summaries existed. Upload it again to get one."
            : "This deck has not been read yet."}
        </EmptyState>
      )}

      {questions.length > 0 && (
        <Link
          href={`/upload/${encodeURIComponent(uploadId)}/practise`}
          className="btn btn-primary"
        >
          <PillIcon className="size-4" aria-hidden />
          Practise these {questions.length} questions
        </Link>
      )}
    </main>
  );
}
