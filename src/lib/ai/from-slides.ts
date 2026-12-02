import { asc, eq } from "drizzle-orm";
import * as z from "zod/v4";

import { db } from "@/db";
import { courses, phases, topics } from "@/db/schema";
import { taughtAt } from "@/lib/learning/levels";
import { callStructured, type Attachment } from "./client";

/**
 * Turning a student's own lecture material into practice questions.
 *
 * PDFs are sent to Claude as native document blocks and photographs as image
 * blocks — there is no page-rendering pipeline, because Claude reads both the
 * text and the diagrams off the original. That removes the most fragile part
 * of a slide-ingestion feature (headless rendering of arbitrary PowerPoint
 * exports) entirely.
 *
 * PPTX is not accepted. Asking her to "Save as PDF" is a two-second step that
 * buys correct rendering of every font, chart and embedded image, which a
 * server-side converter would routinely mangle.
 */

export const slideAnalysisSchema = z.object({
  /** A human-readable name for the deck, for her upload list. */
  title: z.string().min(3),
  /** Must be one of the candidate topic IDs supplied in the prompt. */
  topicId: z.string().min(1),
  /** How confident the match is; a low match is worth telling her about. */
  confidence: z.enum(["high", "medium", "low"]),
  /** The main concepts this lecturer actually taught. */
  concepts: z.array(z.string()).min(1),
  /**
   * A condensed rendering of the teaching content, used to ground question
   * generation. Detail matters more than brevity here — this replaces the
   * slides in the generation prompt.
   *
   * Not shown to her: it is written for a model, not a reader.
   */
  sourceMaterial: z.string().min(100),
  /**
   * The revision summary she actually reads.
   *
   * Deliberately separate from `sourceMaterial`. That one is dense and
   * exhaustive because it has to substitute for the slides when questions are
   * written; this one is prose, ordered the way the lecture was, and short
   * enough to reread the night before. Collapsing the two would give her
   * either a wall of notes or a question generator working from a summary.
   */
  summary: z.string().min(200),
  /** Set when the material does not correspond to any candidate topic. */
  offSyllabusNote: z.string().nullable(),
});

export type SlideAnalysis = z.infer<typeof slideAnalysisSchema>;

const ANALYST_BRIEF = `You are reading a Nigerian medical student's own lecture material — slides handed out by her lecturer, or photographs she took of them.

Your job is to work out what was taught, and where it sits in her curriculum.

- Read everything: slide text, diagrams, tables, annotations, and anything handwritten in the margins.
- Match the material to exactly one topic from the candidate list. Choose the single best fit, using the topic ID verbatim.
- If the material genuinely does not correspond to any candidate topic, still pick the closest one, set confidence to low, and explain the mismatch in offSyllabusNote.
- In sourceMaterial, reproduce what the lecturer actually taught in enough detail to write examination questions from: definitions given, classifications used, mechanisms explained, drug regimens and doses stated, figures and cut-off values quoted, and any emphasis or examinable points the lecturer flagged. Preserve the lecturer's framing even where it differs from a standard textbook — she will be examined by that lecturer.
- In summary, write what she should read back before the exam. Prose, in the order the lecture ran, three to six short paragraphs. Keep every number, dose, cut-off and classification the lecturer gave; drop the throat-clearing, the learning-objectives slide and the references. Write it as revision notes a good student would have taken, not as a description of the slides — "Severe malaria is defined by…", never "The lecturer then discussed…". Where the lecturer stressed something as examinable, say so. Wrap the parts worth finding again in double asterisks — every dose, cut-off, figure, classification name, diagnostic criterion and defining phrase, so **haemoglobin below 5 g/dL** or **artemether-lumefantrine** stands out when she scans it. Mark the things she would need to recall in an exam, not whole sentences.
- Do not add material the slides do not contain. If a slide is unreadable, say so rather than guessing at it.`;

interface CandidateTopic {
  id: string;
  name: string;
  courseName: string;
}

/**
 * Topics she could plausibly be studying, given her level. Stable for a level,
 * so it sits in the cached block and the prefix hits across uploads.
 */
async function candidateTopics(level: number): Promise<CandidateTopic[]> {
  return db
    .select({
      id: topics.id,
      name: topics.name,
      courseName: courses.name,
    })
    .from(topics)
    .innerJoin(courses, eq(topics.courseId, courses.id))
    .innerJoin(phases, eq(courses.phaseId, phases.id))
    .where(taughtAt(level))
    .orderBy(asc(courses.orderIndex), asc(topics.orderIndex));
}

function buildCandidateBlock(candidates: CandidateTopic[]): string {
  const byCourse = new Map<string, CandidateTopic[]>();
  for (const topic of candidates) {
    const list = byCourse.get(topic.courseName) ?? [];
    list.push(topic);
    byCourse.set(topic.courseName, list);
  }

  const sections = [...byCourse.entries()].map(
    ([courseName, list]) =>
      `### ${courseName}\n` +
      list.map((t) => `- ${t.id} — ${t.name}`).join("\n"),
  );

  return `${ANALYST_BRIEF}\n\n## Candidate topics\n\nUse one of these IDs verbatim.\n\n${sections.join("\n\n")}`;
}

export class SlideAnalysisError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "SlideAnalysisError";
  }
}

/** Reads an uploaded deck and works out what it teaches. */
export async function analyseSlides(args: {
  /** Billed and rate-limited to this account. */
  userId: string;
  level: number;
  attachments: Attachment[];
  /**
   * Text pulled from a PowerPoint or Word file. Used instead of an attachment,
   * because those formats are not read natively and must be extracted first.
   */
  textContent?: string;
  filename: string;
}): Promise<SlideAnalysis> {
  const { userId, level, attachments, textContent, filename } = args;

  const candidates = await candidateTopics(level);
  if (candidates.length === 0) {
    throw new SlideAnalysisError(
      `No curriculum topics are seeded for level ${level}.`,
    );
  }

  const prompt = textContent
    ? [
        `This material was uploaded as "${filename}". Its text has been extracted below — read it and report what it teaches.`,
        "",
        "Note that only text could be recovered from this file format. Any diagrams, charts or images the lecturer used are missing, so do not infer their content or refer to figures you cannot see.",
        "",
        textContent,
      ].join("\n")
    : `This material was uploaded as "${filename}". Read it and report what it teaches.`;

  const result = await callStructured({
    userId,
    label: "slides:analyse",
    cachedSystem: buildCandidateBlock(candidates),
    prompt,
    attachments,
    schema: slideAnalysisSchema,
    // Misfiling a deck sends every generated question to the wrong topic.
    effort: "high",
    maxTokens: 24_000,
  });

  const allowed = new Set(candidates.map((c) => c.id));
  if (!allowed.has(result.data.topicId)) {
    throw new SlideAnalysisError(
      `Could not match this material to a topic in your curriculum.`,
    );
  }

  return result.data;
}

const SUPPORTED_UPLOAD_TYPES = new Set([
  "application/pdf",
  "image/png",
  "image/jpeg",
  "image/webp",
  "image/gif",
]);

/** Wraps an uploaded file for the model. PDFs and images are read natively. */
export function toAttachment(bytes: Buffer, mimeType: string): Attachment {
  if (!SUPPORTED_UPLOAD_TYPES.has(mimeType)) {
    throw new SlideAnalysisError(
      "Only PDFs and photographs are supported. Export PowerPoint as PDF first.",
    );
  }

  return { mimeType, data: bytes.toString("base64") };
}
