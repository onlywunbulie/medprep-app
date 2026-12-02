import { NextResponse } from "next/server";
import { eq } from "drizzle-orm";

import { db } from "@/db";
import { uploads, userProfile } from "@/db/schema";
import { generateQuestions } from "@/lib/ai/generate-questions";
import {
  analyseSlides,
  SlideAnalysisError,
  toAttachment,
} from "@/lib/ai/from-slides";
import { AiError } from "@/lib/ai/client";
import { isStorageConfigured } from "@/lib/env";
import {
  extractDocxText,
  extractPptxText,
  OoxmlExtractionError,
} from "@/lib/uploads/ooxml";
import { getSessionUser } from "@/lib/session";
import { putObject, storageKeys } from "@/lib/storage";

/**
 * Slide upload.
 *
 * A route handler rather than a server action: decks are several megabytes,
 * and streaming multipart through a route avoids the server-action body limit
 * and the base64 inflation that comes with it.
 *
 * The whole pipeline runs inline — store, analyse, generate — because she is
 * watching a spinner and expects questions at the end of it. If deck sizes
 * grow enough for this to time out, this is the piece to move to a queue.
 */
export const runtime = "nodejs";
export const maxDuration = 300;

const MAX_BYTES = 32 * 1024 * 1024;

/**
 * PDFs and images are read natively by the model. PowerPoint and Word are
 * OOXML archives that must be unzipped and have their text extracted first —
 * which recovers the words but not the diagrams.
 */
const ACCEPTED: Record<string, "pdf" | "image" | "pptx" | "docx"> = {
  "application/pdf": "pdf",
  "image/png": "image",
  "image/jpeg": "image",
  "image/webp": "image",
  "image/gif": "image",
  "application/vnd.openxmlformats-officedocument.presentationml.presentation":
    "pptx",
  "application/vnd.openxmlformats-officedocument.wordprocessingml.document":
    "docx",
};

/** The extension a stored original gets, from its checked type. */
const EXTENSION: Record<string, string> = {
  "application/pdf": "pdf",
  "image/png": "png",
  "image/jpeg": "jpg",
  "image/webp": "webp",
  "image/gif": "gif",
  "application/vnd.openxmlformats-officedocument.presentationml.presentation": "pptx",
  "application/vnd.openxmlformats-officedocument.wordprocessingml.document": "docx",
};

/** Pre-2007 binary formats. Not OOXML, so extraction cannot read them. */
const LEGACY_OFFICE: Record<string, string> = {
  "application/msword": "Word 97–2003 (.doc)",
  "application/vnd.ms-powerpoint": "PowerPoint 97–2003 (.ppt)",
};

export async function POST(request: Request) {
  const user = await getSessionUser();
  if (!user) {
    return NextResponse.json({ error: "Not signed in" }, { status: 401 });
  }

  // Refused before the body is read, so an oversized request costs nothing.
  const declared = Number(request.headers.get("content-length") ?? 0);
  if (!declared || declared > MAX_BYTES + 64 * 1024) {
    return NextResponse.json({ error: "That file is too large." }, { status: 413 });
  }

  const form = await request.formData();
  const file = form.get("file");

  if (!(file instanceof File)) {
    return NextResponse.json({ error: "No file supplied" }, { status: 400 });
  }

  const legacy = LEGACY_OFFICE[file.type];
  if (legacy) {
    return NextResponse.json(
      {
        error: `${legacy} files cannot be read. Open it and use File → Save As to save it as .${
          file.type === "application/msword" ? "docx" : "pptx"
        } or PDF, then upload that.`,
      },
      { status: 415 },
    );
  }

  const kind = ACCEPTED[file.type];
  if (!kind) {
    return NextResponse.json(
      {
        error:
          "Upload a PDF, PowerPoint, Word document, or a photo of your slides.",
      },
      { status: 415 },
    );
  }

  if (file.size > MAX_BYTES) {
    return NextResponse.json(
      { error: "That file is over 32 MB. Split it, or export at lower quality." },
      { status: 413 },
    );
  }

  const bytes = Buffer.from(await file.arrayBuffer());

  const [profile] = await db
    .select({ level: userProfile.level })
    .from(userProfile)
    .where(eq(userProfile.userId, user.id))
    .limit(1);
  const level = profile?.level ?? 500;

  // Record the upload before doing any slow work, so a timeout leaves a row
  // she can see and retry rather than a silent disappearance.
  const [upload] = await db
    .insert(uploads)
    .values({
      userId: user.id,
      filename: file.name,
      kind,
      storageKey: "",
      sizeBytes: file.size,
      status: "extracting",
    })
    .returning({ id: uploads.id });

  try {
    // Keeping the original is a convenience (re-processing later), not a
    // requirement — the questions come from the bytes we already hold. So when
    // R2 is not configured the upload still works; it just is not archived.
    if (isStorageConfigured()) {
      const storageKey = storageKeys.upload(user.id, upload.id, EXTENSION[file.type] ?? "bin");
      await putObject(storageKey, bytes, file.type);
      await db
        .update(uploads)
        .set({ storageKey })
        .where(eq(uploads.id, upload.id));
    }

    // Office formats are extracted to text; everything else is read natively.
    const isOffice = kind === "pptx" || kind === "docx";
    const textContent = isOffice
      ? kind === "pptx"
        ? extractPptxText(bytes)
        : extractDocxText(bytes)
      : undefined;

    if (isOffice && !textContent?.trim()) {
      throw new OoxmlExtractionError(
        "No text could be read from that file. If the slides are pictures rather than typed text, export to PDF instead.",
      );
    }

    const analysis = await analyseSlides({
      userId: user.id,
      level,
      attachments: isOffice ? [] : [toAttachment(bytes, file.type)],
      textContent,
      filename: file.name,
    });

    // Questions are scoped to her: they came from her lecturer's material and
    // must never appear in another student's bank.
    const generated = await generateQuestions({
      userId: user.id,
      topicId: analysis.topicId,
      type: "mcq",
      count: 10,
      ownerUserId: user.id,
      uploadId: upload.id,
      sourceMaterial: analysis.sourceMaterial,
    });

    await db
      .update(uploads)
      .set({
        status: "ready",
        summary: analysis.summary,
        matchedTopicId: analysis.topicId,
        processedAt: new Date(),
      })
      .where(eq(uploads.id, upload.id));

    return NextResponse.json({
      uploadId: upload.id,
      title: analysis.title,
      topicId: analysis.topicId,
      confidence: analysis.confidence,
      concepts: analysis.concepts,
      summary: analysis.summary,
      offSyllabusNote: analysis.offSyllabusNote,
      questionsCreated: generated.inserted,
    });
  } catch (error) {
    const message =
      error instanceof SlideAnalysisError ||
      error instanceof AiError ||
      error instanceof OoxmlExtractionError
        ? error.message
        : "Something went wrong reading that file.";

    await db
      .update(uploads)
      .set({ status: "failed", error: message })
      .where(eq(uploads.id, upload.id));

    if (!(error instanceof SlideAnalysisError)) {
      console.error("[uploads] processing failed:", error);
    }

    return NextResponse.json({ error: message }, { status: 422 });
  }
}
