import { describe, expect, it } from "vitest";

import { buildRoadmap, type RoadmapTopicInput } from "./roadmap";
import { PASS_QUESTION_TARGET } from "./path";

/**
 * The roadmap decides the single thing the dashboard tells her to do, so the
 * cases that matter are the ones where it could point at the wrong course:
 * a finished course, a fresh account, and the end of the level.
 */

let seq = 0;

function topic(
  courseId: string,
  courseOrder: number,
  overrides: Partial<RoadmapTopicInput> = {},
): RoadmapTopicInput {
  return {
    id: `${courseId}.t${seq++}`,
    name: "Topic",
    description: null,
    courseId,
    courseName: courseId.toUpperCase(),
    courseShortName: null,
    courseOrder,
    questionCount: 10,
    attemptedCount: 0,
    averageScore: null,
    masteredCount: 0,
    ...overrides,
  };
}

const passed = {
  attemptedCount: PASS_QUESTION_TARGET,
  averageScore: 0.9,
};

describe("buildRoadmap", () => {
  it("makes the first course current and locks the rest", () => {
    const roadmap = buildRoadmap([
      topic("med", 0),
      topic("med", 0),
      topic("surg", 1),
    ]);

    expect(roadmap.courses.map((c) => c.status)).toEqual([
      "current",
      "locked",
    ]);
    expect(roadmap.current?.id).toBe("med");
  });

  it("moves on once every topic in a course is passed", () => {
    const roadmap = buildRoadmap([
      topic("med", 0, passed),
      topic("med", 0, passed),
      topic("surg", 1),
    ]);

    expect(roadmap.courses[0].status).toBe("complete");
    expect(roadmap.current?.id).toBe("surg");
    expect(roadmap.upcoming).toHaveLength(0);
  });

  it("points at the first unfinished topic inside the current course", () => {
    const first = topic("med", 0, passed);
    const second = topic("med", 0);

    const roadmap = buildRoadmap([first, second, topic("surg", 1)]);

    expect(roadmap.currentTopic?.id).toBe(second.id);
  });

  it("lists the courses after the current one as upcoming", () => {
    const roadmap = buildRoadmap([
      topic("med", 0),
      topic("surg", 1),
      topic("obs", 2),
    ]);

    expect(roadmap.upcoming.map((c) => c.id)).toEqual(["surg", "obs"]);
  });

  it("reports no current course when the whole level is done", () => {
    const roadmap = buildRoadmap([
      topic("med", 0, passed),
      topic("surg", 1, passed),
    ]);

    expect(roadmap.current).toBeNull();
    expect(roadmap.currentTopic).toBeNull();
    expect(roadmap.upcoming).toHaveLength(0);
  });

  it("does not treat an empty course as complete", () => {
    // A course with no topics at all would otherwise pass vacuously and hand
    // the roadmap on to the next one, skipping it silently.
    const roadmap = buildRoadmap([
      topic("med", 0, { questionCount: 0 }),
      topic("surg", 1),
    ]);

    expect(roadmap.courses[0].status).toBe("current");
    expect(roadmap.current?.id).toBe("med");
  });
});
