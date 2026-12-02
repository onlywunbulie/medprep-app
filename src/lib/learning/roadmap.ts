import {
  computeTopicPath,
  type TopicProgress,
  type TopicProgressInput,
} from "@/lib/learning/path";

/**
 * The roadmap: a level's courses in teaching order, each gated on the one
 * before it, with exactly one course current at any moment.
 *
 * This is what replaces the old "pick any course from a grid" dashboard. The
 * grid let her open anything, which meant the app never had an opinion about
 * what to do next; the roadmap always does. Courses unlock the same way
 * topics do — finish this one and the next opens — so there is a single rule
 * to learn rather than two.
 */

export type CourseStatus = "complete" | "current" | "locked";

/** What `buildRoadmap` needs per row. Satisfied by `LevelTopicRow`. */
export interface RoadmapTopicInput extends TopicProgressInput {
  name: string;
  description: string | null;
  courseId: string;
  courseName: string;
  courseShortName: string | null;
  courseOrder: number;
}

export interface RoadmapTopic extends RoadmapTopicInput, TopicProgress {}

export interface RoadmapCourse {
  id: string;
  name: string;
  shortName: string | null;
  status: CourseStatus;
  topics: RoadmapTopic[];
  passedCount: number;
  topicCount: number;
}

export interface Roadmap {
  courses: RoadmapCourse[];
  /** The course she should be working on, or null if the level is finished. */
  current: RoadmapCourse | null;
  /** The topic to open right now, within the current course. */
  currentTopic: RoadmapTopic | null;
  /** Courses after the current one, for the locked preview at the foot. */
  upcoming: RoadmapCourse[];
}

function isDone(status: TopicProgress["status"]) {
  return status === "passed" || status === "mastered";
}

/**
 * Groups a level's topics into courses and assigns each course a status.
 *
 * Rows must already be ordered by course then topic — the gate reads position,
 * so an unsorted input silently produces a wrong roadmap rather than an error.
 */
export function buildRoadmap(
  rows: RoadmapTopicInput[],
  /** Courses cleared by sitting the jump paper rather than by working through. */
  challenged: Set<string> = new Set(),
): Roadmap {
  const byCourse = new Map<string, RoadmapTopicInput[]>();
  for (const row of rows) {
    const list = byCourse.get(row.courseId) ?? [];
    list.push(row);
    byCourse.set(row.courseId, list);
  }

  const courses: RoadmapCourse[] = [];
  let currentFound = false;

  for (const [courseId, topics] of byCourse) {
    const path = computeTopicPath(topics);
    const withProgress: RoadmapTopic[] = topics.map((topic) => ({
      ...topic,
      ...path.get(topic.id)!,
    }));

    const passedCount = withProgress.filter((t) => isDone(t.status)).length;
    // Cleared by examination counts as complete without every topic being
    // worked through — that is the entire point of the jump paper.
    const complete =
      challenged.has(courseId) ||
      (passedCount === withProgress.length && passedCount > 0);

    // The first course that is not complete is the current one; everything
    // after it is locked, whatever its own internal progress says.
    let status: CourseStatus;
    if (complete) {
      status = "complete";
    } else if (!currentFound) {
      status = "current";
      currentFound = true;
    } else {
      status = "locked";
    }

    courses.push({
      id: courseId,
      name: topics[0].courseName,
      shortName: topics[0].courseShortName,
      status,
      topics: withProgress,
      passedCount,
      topicCount: withProgress.length,
    });
  }

  const current = courses.find((c) => c.status === "current") ?? null;
  const currentIndex = current ? courses.indexOf(current) : courses.length;

  return {
    courses,
    current,
    currentTopic:
      current?.topics.find((topic) => !isDone(topic.status)) ?? null,
    upcoming: courses.slice(currentIndex + 1),
  };
}
