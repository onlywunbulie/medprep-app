import { computeTopicPath, type TopicStatus } from "@/lib/learning/path";
import { getTopicHeader, topicsForCourse } from "@/lib/quiz/queries";

/**
 * Whether a student may practise a given topic yet.
 *
 * The roadmap decides what is reachable, but the roadmap is a *rendering* —
 * it simply declines to draw a link to a locked topic. A URL typed, shared,
 * bookmarked or reached from an old browser tab bypasses it entirely. Since
 * opening a topic can trigger question generation, an ungated route is both a
 * hole in the progression and a way to spend money outside it.
 *
 * So the gate is enforced here, server-side, at every entry point into a
 * topic — quiz, theory and viva alike.
 */

export interface TopicAccess {
  allowed: boolean;
  status: TopicStatus;
  topic: NonNullable<Awaited<ReturnType<typeof getTopicHeader>>>;
  /** The topic she should be doing instead, when this one is locked. */
  unlockedTopic: { id: string; name: string } | null;
}

export async function topicAccess(
  topicId: string,
  userId: string,
): Promise<TopicAccess | null> {
  const topic = await getTopicHeader(topicId);
  if (!topic) return null;

  const siblings = await topicsForCourse(topic.courseId, userId);
  const path = computeTopicPath(siblings);
  const status = path.get(topicId)?.status ?? "locked";

  // Where to send her instead: the first topic in this course she can open.
  // Naming it beats a bare "locked", which leaves her to work out the way in.
  const unlocked = siblings.find((sibling) => {
    const siblingStatus = path.get(sibling.id)?.status;
    return siblingStatus !== "locked" && siblingStatus !== "passed";
  });

  return {
    allowed: status !== "locked",
    status,
    topic,
    unlockedTopic: unlocked ? { id: unlocked.id, name: unlocked.name } : null,
  };
}
