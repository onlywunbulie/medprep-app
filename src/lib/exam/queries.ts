import { and, desc, eq, inArray, isNull, or, sql } from "drizzle-orm";

import { db } from "@/db";
import {
  courses,
  examComponents,
  examSessions,
  phases,
  questionOptions,
  questions,
  topics,
  type ComponentDetail,
} from "@/db/schema";
import { taughtAt } from "@/lib/learning/levels";
import {
  COMPONENTS,
  gradeFor,
  specFor,
  type ComponentKind,
} from "@/lib/exam/config";
import { toPaper, type PaperQuestion, type QuizQuestion } from "@/lib/quiz/queries";

/** A component as the landing page needs it. */
export interface ComponentState {
  kind: ComponentKind;
  score: number | null;
  startedAt: Date | null;
  completedAt: Date | null;
  /** Seconds left on the clock, or null if not started. Zero means expired. */
  secondsLeft: number | null;
}

export interface ExamState {
  sessionId: string;
  level: number;
  startedAt: Date;
  components: ComponentState[];
  /** Weighted aggregate once every component is marked. */
  score: number | null;
  grade: ReturnType<typeof gradeFor> | null;
}

/**
 * Seconds remaining on a component.
 *
 * Computed from the stored start time rather than anything the browser
 * reports, so closing the tab and returning does not reset the clock — which
 * is the whole point of a timed paper.
 */
export function secondsLeftFor(
  kind: ComponentKind,
  startedAt: Date | null,
  completedAt: Date | null,
  now = new Date(),
): number | null {
  if (!startedAt) return null;
  if (completedAt) return 0;

  const limit = specFor(kind).minutes * 60;
  const elapsed = Math.floor((now.getTime() - startedAt.getTime()) / 1000);
  return Math.max(0, limit - elapsed);
}

/** The session she is part-way through, if there is one. */
export async function currentExam(userId: string): Promise<ExamState | null> {
  const [session] = await db
    .select()
    .from(examSessions)
    .where(
      and(
        eq(examSessions.userId, userId),
        eq(examSessions.status, "in_progress"),
      ),
    )
    .orderBy(desc(examSessions.startedAt))
    .limit(1);

  if (!session) return null;
  return hydrate(session);
}

/** The most recent finished session, for the results view. */
export async function lastFinishedExam(
  userId: string,
): Promise<ExamState | null> {
  const [session] = await db
    .select()
    .from(examSessions)
    .where(
      and(eq(examSessions.userId, userId), eq(examSessions.status, "completed")),
    )
    .orderBy(desc(examSessions.completedAt))
    .limit(1);

  if (!session) return null;
  return hydrate(session);
}

async function hydrate(
  session: typeof examSessions.$inferSelect,
): Promise<ExamState> {
  const rows = await db
    .select()
    .from(examComponents)
    .where(eq(examComponents.sessionId, session.id));

  const byKind = new Map(rows.map((row) => [row.kind, row]));

  const components: ComponentState[] = COMPONENTS.map((spec) => {
    const row = byKind.get(spec.kind);
    return {
      kind: spec.kind,
      score: row?.score ?? null,
      startedAt: row?.startedAt ?? null,
      completedAt: row?.completedAt ?? null,
      secondsLeft: secondsLeftFor(
        spec.kind,
        row?.startedAt ?? null,
        row?.completedAt ?? null,
      ),
    };
  });

  return {
    sessionId: session.id,
    level: session.level,
    startedAt: session.startedAt,
    components,
    score: session.score,
    grade: session.score === null ? null : gradeFor(session.score),
  };
}

/** The weighted aggregate, or null while any component is unmarked. */
export function aggregateScore(components: ComponentState[]): number | null {
  if (components.some((component) => component.score === null)) return null;

  return COMPONENTS.reduce((total, spec) => {
    const component = components.find((c) => c.kind === spec.kind);
    return total + (component?.score ?? 0) * spec.weight;
  }, 0);
}

/** Reads back a finished component so she can see what she was asked. */
export async function componentDetail(
  sessionId: string,
  kind: ComponentKind,
): Promise<ComponentDetail | null> {
  const [row] = await db
    .select({ detail: examComponents.detail })
    .from(examComponents)
    .where(
      and(
        eq(examComponents.sessionId, sessionId),
        eq(examComponents.kind, kind),
      ),
    )
    .limit(1);

  return row?.detail ?? null;
}

function visibleToUser(userId: string) {
  return or(isNull(questions.ownerUserId), eq(questions.ownerUserId, userId));
}

/**
 * The MCQ paper: questions from across every course at her level.
 *
 * Spread by course rather than taken outright, so a paper cannot end up being
 * thirty questions on Internal Medicine because that is the only course with a
 * full bank. A professional exam samples the whole year.
 */
export async function buildExamPaper(args: {
  level: number;
  userId: string;
  limit?: number;
}): Promise<QuizQuestion[]> {
  const { level, userId, limit = specFor("mcq").items } = args;

  const ranked = db
    .select({
      id: questions.id,
      type: questions.type,
      stem: questions.stem,
      explanation: questions.explanation,
      difficulty: questions.difficulty,
      rank: sql<number>`row_number() over (
        partition by ${courses.id} order by random()
      )`.as("rank"),
    })
    .from(questions)
    .innerJoin(topics, eq(questions.topicId, topics.id))
    .innerJoin(courses, eq(topics.courseId, courses.id))
    .innerJoin(phases, eq(courses.phaseId, phases.id))
    .where(
      and(
        taughtAt(level),
        eq(questions.status, "active"),
        inArray(questions.type, ["mcq", "true_false"]),
        visibleToUser(userId),
      ),
    )
    .as("ranked");

  const rows = await db
    .select({
      id: ranked.id,
      type: ranked.type,
      stem: ranked.stem,
      explanation: ranked.explanation,
      difficulty: ranked.difficulty,
    })
    .from(ranked)
    .orderBy(sql`${ranked.rank} asc`, sql`random()`)
    .limit(limit);

  if (rows.length === 0) return [];

  const options = await db
    .select()
    .from(questionOptions)
    .where(
      inArray(
        questionOptions.questionId,
        rows.map((row) => row.id),
      ),
    )
    .orderBy(questionOptions.orderIndex);

  const byQuestion = new Map<string, QuizQuestion["options"]>();
  for (const option of options) {
    const list = byQuestion.get(option.questionId) ?? [];
    list.push({
      id: option.id,
      label: option.label,
      text: option.text,
      isCorrect: option.isCorrect,
      rationale: option.rationale,
    });
    byQuestion.set(option.questionId, list);
  }

  return rows.map((row) => ({
    ...row,
    options: byQuestion.get(row.id) ?? [],
  }));
}

/**
 * The MCQ paper for a sitting, the same every time it is opened. Built once
 * and its question ids saved on the component row, so a reload neither
 * reshuffles it nor lets the server forget what was asked: the paper is
 * marked against this list (app/actions/exam.ts), never the browser's word.
 */
export async function mcqPaperFor(args: {
  sessionId: string;
  level: number;
  userId: string;
}): Promise<PaperQuestion[]> {
  const [row] = await db
    .select({ detail: examComponents.detail })
    .from(examComponents)
    .where(and(eq(examComponents.sessionId, args.sessionId), eq(examComponents.kind, "mcq")))
    .limit(1);

  const saved = row?.detail?.paper;
  if (saved && saved.length > 0) return loadPaper(saved);

  const built = await buildExamPaper({ level: args.level, userId: args.userId });
  await db
    .update(examComponents)
    .set({ detail: { items: [], paper: built.map((q) => q.id) } })
    .where(and(eq(examComponents.sessionId, args.sessionId), eq(examComponents.kind, "mcq")));
  return built.map(toPaper);
}

/** Questions by id, in the given order, without their answers. */
async function loadPaper(ids: string[]): Promise<PaperQuestion[]> {
  const [rows, options] = await Promise.all([
    db
      .select({ id: questions.id, type: questions.type, stem: questions.stem })
      .from(questions)
      .where(inArray(questions.id, ids)),
    db
      .select({
        id: questionOptions.id,
        questionId: questionOptions.questionId,
        label: questionOptions.label,
        text: questionOptions.text,
      })
      .from(questionOptions)
      .where(inArray(questionOptions.questionId, ids))
      .orderBy(questionOptions.orderIndex),
  ]);
  const byId = new Map(rows.map((r) => [r.id, r]));
  return ids.flatMap((id) => {
    const q = byId.get(id);
    if (!q) return [];
    return [{
      ...q,
      options: options
        .filter((o) => o.questionId === id)
        .map(({ id: optionId, label, text }) => ({ id: optionId, label, text })),
    }];
  });
}
