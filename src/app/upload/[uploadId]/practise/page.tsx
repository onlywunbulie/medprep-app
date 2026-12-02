import Link from "next/link";
import { notFound } from "next/navigation";
import { CaretLeftIcon, ListChecksIcon } from "@phosphor-icons/react/ssr";

import { EmptyState } from "@/components/empty-state";
import { QuizRunner } from "@/components/quiz-runner";
import { getUpload, questionsFromUpload } from "@/lib/quiz/upload-questions";
import { requireUser } from "@/lib/session";

export const metadata = { title: "Practise your slides — MedPrep" };

/**
 * Practice on her own uploaded material, outside the roadmap gate.
 *
 * The gate sequences the curriculum so she meets things in a sensible order.
 * A deck her lecturer handed out is not part of that sequence — she has been
 * taught it and will be examined on it, whether or not the roadmap has reached
 * the matching topic. Making her unlock her own lecture was the app arguing
 * with her timetable, which is a fight it should never pick.
 *
 * Ownership is still enforced: the query matches both the upload and the
 * owner, so this can only ever show her own questions.
 */
export default async function PractiseUploadPage({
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
        href={`/upload/${encodeURIComponent(uploadId)}`}
        className="btn btn-quiet btn-sm -ml-2 max-w-full self-start text-left wrap-anywhere"
      >
        <CaretLeftIcon className="size-4" aria-hidden />
        {upload.filename}
      </Link>

      {questions.length === 0 ? (
        <EmptyState
          icon={ListChecksIcon}
          tone="pink"
          title="No questions from this deck"
          action={{ href: "/upload", label: "Back to your slides" }}
        >
          Nothing on these slides could be turned into questions. Try a deck
          with more text on it.
        </EmptyState>
      ) : (
        <QuizRunner
          topicId={upload.topicId ?? uploadId}
          topicName={upload.filename}
          questions={questions}
        />
      )}
    </main>
  );
}
