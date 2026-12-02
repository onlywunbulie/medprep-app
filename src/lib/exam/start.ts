import { and, eq } from "drizzle-orm";

import { db } from "@/db";
import { examComponents, examSessions } from "@/db/schema";
import { COMPONENTS, type ComponentKind } from "@/lib/exam/config";
import { secondsLeftFor } from "@/lib/exam/queries";
import { requireUser } from "@/lib/session";

/**
 * Opens a paper and starts its clock.
 *
 * The clock lives on the row, not in the browser, so the timer survives a
 * refresh and cannot be reset by closing the tab. Re-opening a paper already
 * started returns the time that is left rather than granting more.
 *
 * This is a plain function rather than a server action because the only caller
 * is the paper's page, which runs it while rendering. An action would drag
 * `revalidatePath` into a render, and Next refuses that — revalidation has to
 * happen outside a render or the cache and the page can disagree about what is
 * current. There is nothing to revalidate here in any case: `/exam` reads the
 * session on every request, so it already sees a clock that has just started.
 */
export async function openComponent(input: {
  sessionId: string;
  kind: ComponentKind;
}) {
  const user = await requireUser();

  const [session] = await db
    .select()
    .from(examSessions)
    .where(
      and(
        eq(examSessions.id, input.sessionId),
        eq(examSessions.userId, user.id),
      ),
    )
    .limit(1);

  if (!session) return { ok: false as const, error: "Exam not found" };

  const [existing] = await db
    .select()
    .from(examComponents)
    .where(
      and(
        eq(examComponents.sessionId, input.sessionId),
        eq(examComponents.kind, input.kind),
      ),
    )
    .limit(1);

  if (existing?.completedAt) {
    return { ok: false as const, error: "You have already sat this paper" };
  }

  if (existing?.startedAt) {
    return {
      ok: true as const,
      secondsLeft: secondsLeftFor(input.kind, existing.startedAt, null) ?? 0,
    };
  }

  await db
    .insert(examComponents)
    .values({
      sessionId: input.sessionId,
      kind: input.kind,
      startedAt: new Date(),
    })
    .onConflictDoUpdate({
      target: [examComponents.sessionId, examComponents.kind],
      set: { startedAt: new Date() },
    });

  return {
    ok: true as const,
    secondsLeft: COMPONENTS.find((c) => c.kind === input.kind)!.minutes * 60,
  };
}
