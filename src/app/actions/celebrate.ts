"use server";

import { and, count, eq } from "drizzle-orm";

import { db } from "@/db";
import {
  achievements,
  caseSessions,
  examSessions,
  lessonProgress,
  uploads,
} from "@/db/schema";
import { requireUser } from "@/lib/session";

export type FirstKind = "lesson" | "case" | "mock" | "upload";

const TITLES: Record<FirstKind, string> = {
  lesson: "First lesson",
  case: "First case",
  mock: "First mock exam",
  upload: "First slides upload",
};

async function howMany(kind: FirstKind, userId: string): Promise<number> {
  const [row] =
    kind === "lesson"
      ? await db.select({ n: count() }).from(lessonProgress).where(eq(lessonProgress.userId, userId))
      : kind === "case"
        ? await db.select({ n: count() }).from(caseSessions).where(and(eq(caseSessions.userId, userId), eq(caseSessions.status, "presented")))
        : kind === "mock"
          ? await db.select({ n: count() }).from(examSessions).where(and(eq(examSessions.userId, userId), eq(examSessions.status, "completed")))
          : await db.select({ n: count() }).from(uploads).where(eq(uploads.userId, userId));
  return row?.n ?? 0;
}

/**
 * Whether what she just finished was her first of its kind, ever — the cue
 * for the "First time" celebration. True at most once per kind: the moment is
 * recorded as an achievement, so it never plays twice, and someone with
 * history from before this existed never gets it late.
 */
export async function claimFirst(kind: FirstKind): Promise<boolean> {
  const user = await requireUser();
  if ((await howMany(kind, user.id)) !== 1) return false;

  const inserted = await db
    .insert(achievements)
    .values({
      userId: user.id,
      kind: `first.${kind}`,
      title: TITLES[kind],
      description: "Celebrated with the first-time moment.",
    })
    .onConflictDoNothing()
    .returning({ id: achievements.id });

  return inserted.length > 0;
}
