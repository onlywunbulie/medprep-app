/**
 * Splits a topic into units, and each unit into nodes.
 *
 * The hierarchy the path renders is course → topic → unit → node. A unit is a
 * pair of the topic's curriculum objectives, and its nodes are one lesson per
 * objective. The quiz comes once, at the end of the topic — the way a
 * Nigerian exam tests a subject whole rather than in fragments, and it stops
 * the path from interrupting every two lessons to ask the same questions
 * from the same bank.
 *
 * Built from **objectives, not lesson cards**. Objectives are seeded, curated
 * and free to read, so the whole path renders instantly and without a model
 * call. Building it from cards would mean generating every lesson in the
 * course just to know how many nodes to draw.
 */

/** Objectives per unit. Two keeps a unit to three nodes, which fits a screen. */
export const OBJECTIVES_PER_UNIT = 2;

export type NodeKind = "lesson" | "quiz";

export type NodeStatus =
  /** Finished. */
  | "done"
  /** The one to do next. */
  | "current"
  /** Reachable but not next — she has already passed this one's predecessor. */
  | "open"
  /** Behind an unfinished node. */
  | "locked";

export interface UnitNode {
  kind: NodeKind;
  status: NodeStatus;
  /** Objective this node teaches. Null for a quiz, which spans the unit. */
  objectiveIndex: number | null;
  /** What the node's card says it is. */
  label: string;
  /** The objective text, or the unit's objectives for a quiz. */
  detail: string;
  href: string;
}

export interface TopicUnit {
  /** 1-based, within the topic. */
  number: number;
  title: string;
  /** One line on what the unit covers, taken from its objectives. */
  blurb: string;
  nodes: UnitNode[];
}

export interface BuildUnitsInput {
  topicId: string;
  /** The topic's objectives, in teaching order. */
  objectives: string[];
  /** Objective indices she has already worked through. */
  completedObjectives: Set<number>;
  /** Whether the topic's question bank has been passed. */
  quizPassed: boolean;
  /**
   * The topic itself is not reachable yet, so every node in it is shut
   * regardless of internal progress. Lets a whole course be laid out in order
   * without earlier topics' state leaking into later ones.
   */
  locked?: boolean;
}

/**
 * Trims an objective to fit a node label. Truncation only — the words are
 * left exactly as the curriculum wrote them.
 *
 * An earlier version stripped the leading verb, on the theory that "Describe
 * the clinical features of malaria" reads better as "Clinical features of
 * malaria" under a node already marked "Lesson". It does. But many objectives
 * are compound — "Perform and present a full physical examination", "Elicit
 * and interpret the cardinal signs" — and removing the first verb left
 * "And present a full physical examination". The transformation damaged real
 * data to tidy a hypothetical case, so it is gone. These are curated,
 * human-written lines; showing them verbatim is both safer and honest.
 */
function shortLabel(objective: string): string {
  const trimmed = objective.trim();
  return trimmed.length > 60 ? `${trimmed.slice(0, 57).trimEnd()}…` : trimmed;
}

export function buildTopicUnits(input: BuildUnitsInput): TopicUnit[] {
  const { topicId, objectives, completedObjectives, quizPassed, locked } =
    input;
  if (objectives.length === 0) return [];

  const units: TopicUnit[] = [];

  for (
    let start = 0;
    start < objectives.length;
    start += OBJECTIVES_PER_UNIT
  ) {
    const slice = objectives.slice(start, start + OBJECTIVES_PER_UNIT);
    const indices = slice.map((_, offset) => start + offset);
    const isLastUnit = start + OBJECTIVES_PER_UNIT >= objectives.length;

    const nodes: UnitNode[] = indices.map((objectiveIndex) => ({
      kind: "lesson" as const,
      status: "locked" as NodeStatus,
      objectiveIndex,
      label: "Lesson",
      detail: shortLabel(objectives[objectiveIndex]),
      href: `/lesson/${encodeURIComponent(topicId)}?objective=${objectiveIndex}`,
    }));

    // One quiz per topic, on the last unit only. Every unit ending in a quiz
    // meant three rounds drawn from the same bank a few minutes apart, which
    // is repetition rather than assessment.
    if (isLastUnit) {
      nodes.push({
        kind: "quiz",
        status: "locked",
        objectiveIndex: null,
        label: "Topic quiz",
        detail: "Questions on the whole topic",
        href: `/quiz/${encodeURIComponent(topicId)}`,
      });
    }

    units.push({
      number: units.length + 1,
      title: `Unit ${units.length + 1}`,
      // Joined with a separator rather than spliced into a sentence. An
      // objective is a whole clause with its own verb, so "Covers take a
      // complete history and perform an examination" reads as broken English.
      blurb: slice.map(shortLabel).join(" · "),
      nodes,
    });
  }

  if (locked) return units; // Every node already defaults to locked.

  applyProgression(units, completedObjectives, quizPassed);
  return units;
}

/**
 * Walks every node in order and assigns its status.
 *
 * Strictly sequential, matching the topic gate: a node opens when the one
 * before it is finished, and exactly one node is `current` at any moment.
 */
function applyProgression(
  units: TopicUnit[],
  completedObjectives: Set<number>,
  quizPassed: boolean,
) {
  const all = units.flatMap((unit) => unit.nodes);
  let currentAssigned = false;

  for (const node of all) {
    const done =
      node.kind === "lesson"
        ? completedObjectives.has(node.objectiveIndex!)
        : quizPassed;

    if (done) {
      node.status = "done";
      continue;
    }

    if (!currentAssigned) {
      node.status = "current";
      currentAssigned = true;
    } else {
      node.status = "locked";
    }
  }

  // A quiz she has already passed marks every later quiz done too, since
  // passing is a property of the topic rather than of one unit. Without this
  // the last unit would sit unfinished forever once the bank is exhausted.
  if (quizPassed) {
    for (const node of all) {
      if (node.kind === "quiz") node.status = "done";
    }
  }
}
