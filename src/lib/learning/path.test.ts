import { describe, expect, it } from "vitest";

import {
  computeTopicPath,
  PASS_QUESTION_TARGET,
  type TopicProgressInput,
} from "./path";

/**
 * The gate decides what she is allowed to see, so the cases that matter are
 * the ones where being wrong is costly: locking a topic she has already
 * started, or letting an empty topic unlock the whole course behind it.
 */

function topic(
  id: string,
  overrides: Partial<TopicProgressInput> = {},
): TopicProgressInput {
  return {
    id,
    questionCount: 10,
    attemptedCount: 0,
    averageScore: null,
    masteredCount: 0,
    ...overrides,
  };
}

const passing = {
  attemptedCount: PASS_QUESTION_TARGET,
  averageScore: 0.8,
};

describe("computeTopicPath", () => {
  it("opens the first topic and locks the rest", () => {
    const path = computeTopicPath([topic("a"), topic("b"), topic("c")]);

    expect(path.get("a")?.status).toBe("open");
    expect(path.get("b")?.status).toBe("locked");
    expect(path.get("c")?.status).toBe("locked");
  });

  it("unlocks only the next topic when one is passed", () => {
    const path = computeTopicPath([
      topic("a", passing),
      topic("b"),
      topic("c"),
    ]);

    expect(path.get("a")?.status).toBe("passed");
    expect(path.get("b")?.status).toBe("open");
    expect(path.get("c")?.status).toBe("locked");
  });

  it("keeps a started topic reachable even when the one before it is not passed", () => {
    // She can reach a locked topic deliberately; having done so, it must not
    // snap shut again on the next page load.
    const path = computeTopicPath([topic("a"), topic("b", { attemptedCount: 2 })]);

    expect(path.get("b")?.status).toBe("in_progress");
  });

  it("does not pass a topic answered enough times but answered badly", () => {
    const path = computeTopicPath([
      topic("a", { attemptedCount: PASS_QUESTION_TARGET, averageScore: 0.5 }),
      topic("b"),
    ]);

    expect(path.get("a")?.status).toBe("in_progress");
    expect(path.get("a")?.requirement).toContain("50%");
    expect(path.get("b")?.status).toBe("locked");
  });

  it("bends the target down for a topic with a small bank", () => {
    const path = computeTopicPath([
      topic("a", { questionCount: 3, attemptedCount: 3, averageScore: 0.9 }),
      topic("b"),
    ]);

    expect(path.get("a")?.status).toBe("passed");
    expect(path.get("b")?.status).toBe("open");
  });

  it("never passes an empty topic, and keeps it blocking the next one", () => {
    // Empty topics must not fall through: banks are generated on demand, so a
    // fresh course is entirely empty, and letting empty topics pass would
    // unlock every topic at once and defeat the roadmap.
    const path = computeTopicPath([topic("a", { questionCount: 0 }), topic("b")]);

    expect(path.get("a")?.status).toBe("open");
    expect(path.get("b")?.status).toBe("locked");
  });

  it("opens exactly one topic on a brand new course", () => {
    const path = computeTopicPath([
      topic("a", { questionCount: 0 }),
      topic("b", { questionCount: 0 }),
      topic("c", { questionCount: 0 }),
    ]);

    expect([...path.values()].map((p) => p.status)).toEqual([
      "open",
      "locked",
      "locked",
    ]);
  });

  it("marks a topic mastered once enough of its bank has held up over time", () => {
    const path = computeTopicPath([
      topic("a", { ...passing, questionCount: 10, masteredCount: 6 }),
    ]);

    expect(path.get("a")?.status).toBe("mastered");
  });

  it("does not master a topic on recall that has not yet been retained", () => {
    const path = computeTopicPath([
      topic("a", { ...passing, questionCount: 10, masteredCount: 2 }),
    ]);

    expect(path.get("a")?.status).toBe("passed");
  });

  it("counts down the questions left before the gate opens", () => {
    const path = computeTopicPath([topic("a", { attemptedCount: 3 })]);

    expect(path.get("a")?.requirement).toBe(
      `${PASS_QUESTION_TARGET - 3} more questions to unlock the next topic`,
    );
    expect(path.get("a")?.progress).toBeCloseTo(3 / PASS_QUESTION_TARGET);
  });
});
