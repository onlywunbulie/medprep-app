import { describe, expect, it } from "vitest";

import { buildTopicUnits, OBJECTIVES_PER_UNIT } from "./units";

const OBJECTIVES = [
  "Describe the pathophysiology of Plasmodium falciparum infection",
  "Explain the diagnosis of severe malaria",
  "Discuss the management of uncomplicated malaria",
  "Outline malaria prevention in pregnancy",
  "State the complications of cerebral malaria",
];

function build(
  completed: number[] = [],
  quizPassed = false,
  objectives = OBJECTIVES,
) {
  return buildTopicUnits({
    topicId: "clinical.medicine.malaria",
    objectives,
    completedObjectives: new Set(completed),
    quizPassed,
  });
}

describe("buildTopicUnits", () => {
  it("splits objectives into units of lessons only", () => {
    const units = build();

    expect(units).toHaveLength(3); // 5 objectives, 2 per unit
    expect(units[0].nodes.map((n) => n.kind)).toEqual(["lesson", "lesson"]);
    expect(units[1].nodes.map((n) => n.kind)).toEqual(["lesson", "lesson"]);
  });

  it("puts a single quiz at the end of the topic, not of every unit", () => {
    const units = build();
    const quizzes = units.flatMap((u) => u.nodes).filter((n) => n.kind === "quiz");

    expect(quizzes).toHaveLength(1);
    expect(units.at(-1)!.nodes.at(-1)!.kind).toBe("quiz");
    expect(units.at(-1)!.nodes.at(-1)!.label).toBe("Topic quiz");
  });

  it("never splices an objective into a sentence", () => {
    // Objectives are whole clauses with their own verb, and the seed uses a
    // wide vocabulary, so "Covers take a complete history and perform an
    // examination" is the failure mode. Listing them avoids it entirely.
    const units = build([], false, [
      "Take a complete and systematic medical history",
      "Perform a full physical examination",
    ]);

    expect(units[0].blurb).toBe(
      "Take a complete and systematic medical history · Perform a full physical examination",
    );
  });

  it("opens exactly one node on a fresh topic", () => {
    const statuses = build().flatMap((u) => u.nodes.map((n) => n.status));

    expect(statuses[0]).toBe("current");
    expect(statuses.slice(1).every((s) => s === "locked")).toBe(true);
  });

  it("advances the current node as objectives are finished", () => {
    const nodes = build([0]).flatMap((u) => u.nodes);

    expect(nodes[0].status).toBe("done");
    expect(nodes[1].status).toBe("current");
    expect(nodes[2].status).toBe("locked");
  });

  it("marks every quiz done once the topic is passed", () => {
    // Passing is a property of the topic, not of one unit — otherwise the
    // last unit would sit unfinished forever once the bank is exhausted.
    const nodes = build([0, 1, 2, 3, 4], true).flatMap((u) => u.nodes);

    expect(nodes.every((n) => n.status === "done")).toBe(true);
  });

  it("shows a short objective exactly as the curriculum wrote it", () => {
    const objective = "Describe the management of severe malaria";
    const units = build([], false, [objective]);

    expect(units[0].nodes[0].detail).toBe(objective);
  });

  it("leaves a compound objective intact", () => {
    // Stripping the leading verb turned "Perform and present a full physical
    // examination" into "And present a full physical examination". Curated
    // text is shown verbatim for exactly this reason.
    const units = build([], false, [
      "Perform and present a full physical examination",
    ]);

    expect(units[0].nodes[0].detail).toBe(
      "Perform and present a full physical examination",
    );
  });

  it("truncates a long objective rather than letting it wrap forever", () => {
    const units = build([], false, [
      "Describe in exhaustive detail every single clinical feature, laboratory finding and management step of severe complicated falciparum malaria",
    ]);

    expect(units[0].nodes[0].detail.length).toBeLessThanOrEqual(60);
    expect(units[0].nodes[0].detail.endsWith("…")).toBe(true);
  });

  it("returns nothing for a topic with no objectives", () => {
    expect(build([], false, [])).toEqual([]);
  });

  it("puts the objective index in the lesson link so the node scopes it", () => {
    const [unit] = build();

    expect(unit.nodes[0].href).toContain("objective=0");
    expect(unit.nodes[1].href).toContain("objective=1");
  });

  it("keeps units to the configured size", () => {
    for (const unit of build()) {
      const lessons = unit.nodes.filter((n) => n.kind === "lesson");
      expect(lessons.length).toBeLessThanOrEqual(OBJECTIVES_PER_UNIT);
    }
  });
});
