import Link from "next/link";
import { desc, eq } from "drizzle-orm";
import { CaretLeftIcon } from "@phosphor-icons/react/ssr";

import { db } from "@/db";
import { topics, uploads } from "@/db/schema";
import { DeleteUploadButton } from "@/components/delete-upload-button";
import { SlideUploader } from "@/components/slide-uploader";
import { requireUser } from "@/lib/session";

export const metadata = { title: "Upload slides — MedPrep" };

export default async function UploadPage() {
  const user = await requireUser();

  // Scoped to her own uploads — nothing here is shared between accounts.
  const previous = await db
    .select({
      id: uploads.id,
      filename: uploads.filename,
      status: uploads.status,
      error: uploads.error,
      createdAt: uploads.createdAt,
      topicId: uploads.matchedTopicId,
      topicName: topics.name,
    })
    .from(uploads)
    .leftJoin(topics, eq(uploads.matchedTopicId, topics.id))
    .where(eq(uploads.userId, user.id))
    .orderBy(desc(uploads.createdAt))
    .limit(20);

  return (
    <main className="mx-auto w-full max-w-2xl flex-1 space-y-6 p-4 pb-28 sm:p-6 sm:pb-24">
      <Link
        href="/learn"
        className="btn btn-quiet btn-sm -ml-2 self-start"
      >
        <CaretLeftIcon className="size-4" aria-hidden />
        Learn
      </Link>

      <header>
        <h1 className="text-2xl font-bold tracking-tight">Your slides</h1>
        <p className="text-ink-muted">
          Uploads stay private to your account.
        </p>
      </header>

      <SlideUploader />

      {previous.length > 0 && (
        <section className="space-y-2">
          <h2 className="text-sm font-medium text-ink-subtle">Uploaded</h2>
          <ul className="space-y-2">
            {previous.map((upload) => (
              <li
                key={upload.id}
                className="rounded-card border border-line bg-surface p-4"
              >
                <div className="flex flex-col gap-3">
                  <span className="min-w-0 flex-1">
                    <span className="block truncate font-medium">
                      {upload.filename}
                    </span>
                    <span className="block text-sm text-ink-subtle">
                      {upload.status === "ready" && upload.topicName
                        ? upload.topicName
                        : upload.status === "failed"
                          ? (upload.error ?? "Failed")
                          : "Processing…"}
                    </span>
                  </span>

                  {/* Both routes go through the upload rather than the topic:
                      her own lecture material is hers to practise whether or
                      not the roadmap has reached the matching topic. */}
                  <span className="flex w-full items-center gap-2">
                    {upload.status === "ready" && (
                      <>
                        <Link
                          href={`/upload/${encodeURIComponent(upload.id)}`}
                          className="btn btn-secondary btn-sm"
                        >
                          Summary
                        </Link>
                        <Link
                          href={`/upload/${encodeURIComponent(upload.id)}/practise`}
                          className="btn btn-secondary btn-sm"
                        >
                          Practise
                        </Link>
                      </>
                    )}

                    {/* Offered on failed uploads too — a row that only ever
                        said "rate limit" is exactly what she wants gone. */}
                    <DeleteUploadButton
                      uploadId={upload.id}
                      filename={upload.filename}
                    />
                  </span>
                </div>
              </li>
            ))}
          </ul>
        </section>
      )}
    </main>
  );
}
