import { and, desc, eq, sql } from "drizzle-orm";

import { db } from "@/db";
import { caseSessions, clinicalCases, courses, topics } from "@/db/schema";
import type { ClinicalCase } from "@/lib/ai/clinical-case";

/**
 * Reading cases.
 *
 * One rule runs through this file: `clinical_cases.body` is the answer key and
 * never leaves the server. The list query selects columns explicitly rather
 * than taking the row, so a future column cannot quietly join the payload sent
 * to the browser — which is exactly how the diagnosis would end up in the
 * page source of the screen asking her to guess it.
 */

export interface CaseListItem {
  id: string;
  topicId: string;
  topicName: string;
  courseName: string;
  presentingComplaint: string;
  patientSummary: string;
  /** Her best score on this case so far, or null if never presented. */
  bestScore: number | null;
  attempts: number;
}

export async function listCases(userId: string): Promise<CaseListItem[]> {
  const rows = await db
    .select({
      id: clinicalCases.id,
      topicId: clinicalCases.topicId,
      topicName: topics.name,
      courseName: courses.name,
      presentingComplaint: clinicalCases.presentingComplaint,
      patientSummary: clinicalCases.patientSummary,
      bestScore: sql<number | null>`max(${caseSessions.score})`,
      attempts: sql<number>`count(${caseSessions.id})::int`,
    })
    .from(clinicalCases)
    .innerJoin(topics, eq(clinicalCases.topicId, topics.id))
    .innerJoin(courses, eq(topics.courseId, courses.id))
    // Left join, and scoped to her inside the join rather than in a WHERE, so a
    // case nobody has attempted still appears.
    .leftJoin(
      caseSessions,
      and(
        eq(caseSessions.caseId, clinicalCases.id),
        eq(caseSessions.userId, userId),
      ),
    )
    .groupBy(
      clinicalCases.id,
      topics.name,
      courses.name,
      clinicalCases.presentingComplaint,
      clinicalCases.patientSummary,
    )
    .orderBy(courses.name, topics.name);

  return rows;
}

/**
 * A session with its case, for the server only.
 *
 * Returns the full body because the actions need it to play the patient. The
 * caller is responsible for sending nothing but the reply to the client.
 */
export async function loadSession(sessionId: string, userId: string) {
  const [row] = await db
    .select({
      session: caseSessions,
      caseId: clinicalCases.id,
      topicId: clinicalCases.topicId,
      topicName: topics.name,
      courseName: courses.name,
      presentingComplaint: clinicalCases.presentingComplaint,
      patientSummary: clinicalCases.patientSummary,
      body: clinicalCases.body,
    })
    .from(caseSessions)
    .innerJoin(clinicalCases, eq(caseSessions.caseId, clinicalCases.id))
    .innerJoin(topics, eq(clinicalCases.topicId, topics.id))
    .innerJoin(courses, eq(topics.courseId, courses.id))
    // Ownership is enforced here, not by the caller. A session id is a uuid,
    // but guessability is not a permission model.
    .where(and(eq(caseSessions.id, sessionId), eq(caseSessions.userId, userId)))
    .limit(1);

  if (!row) return null;
  return { ...row, body: row.body as ClinicalCase };
}

/** Her most recent unfinished attempt at a case, so she can resume it. */
export async function activeSessionFor(caseId: string, userId: string) {
  const [row] = await db
    .select({ id: caseSessions.id })
    .from(caseSessions)
    .where(
      and(
        eq(caseSessions.caseId, caseId),
        eq(caseSessions.userId, userId),
        eq(caseSessions.status, "active"),
      ),
    )
    .orderBy(desc(caseSessions.startedAt))
    .limit(1);

  return row?.id ?? null;
}
