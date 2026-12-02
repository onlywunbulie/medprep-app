/**
 * Topic path progression — which topic is open, which is next, which is done.
 *
 * The shape is Duolingo's: an ordered path where finishing one unit opens the
 * next, so there is always exactly one obvious thing to do. Two deliberate
 * departures, both because this is exam preparation rather than a language
 * course with unlimited time:
 *
 *  1. The gate is accuracy, not retention over days. FSRS stability is the
 *     better measure of whether something is actually learnt, but it accrues
 *     in real time — gating on it would mean a student revising the night
 *     before an exam could not unlock anything at all. Stability is used for
 *     the "mastered" tier instead, which rewards without blocking.
 *
 *  2. Progression is strictly sequential and enforced, not advisory. A topic
 *     opens only when the one before it is passed. This is a deliberate
 *     reversal of an earlier soft-lock design: the point of the roadmap is
 *     that there is exactly one thing to do next, and a lock she can click
 *     through is not a roadmap.
 *
 *     The cost of that choice is real and worth naming: when her lecturer
 *     covers topic 9 next week, the app will not let her practise it. If that
 *     becomes the reason she stops using it, the fix is a deliberate override
 *     — "I need this for a lecture" — not a return to locks that do nothing.
 */

/** Distinct questions to answer in a topic before it can count as passed. */
export const PASS_QUESTION_TARGET = 5;

/** Mean score across those answers required to open the next topic. */
export const PASS_ACCURACY = 0.7;

/**
 * FSRS stability, in days, at which a question counts as mastered — i.e. the
 * model expects her to still recall it a week later. Stability is the honest
 * measure of learning; accuracy on the day only shows it went in.
 */
export const MASTERY_STABILITY_DAYS = 7;

/** Fraction of a topic's bank that must be mastered for the topic to be. */
export const MASTERY_COVERAGE = 0.6;

export type TopicStatus =
  /** Reachable, but nothing done yet. */
  | "open"
  /** Some attempts recorded, not yet at the pass mark. */
  | "in_progress"
  /** Pass mark met — the next topic is unlocked. */
  | "passed"
  /** Passed, and the material has held up over time. */
  | "mastered"
  /** The previous topic is not passed. Still reachable; just not recommended. */
  | "locked";

/** The per-topic facts the gate reads. Comes straight from `topicsForCourse`. */
export interface TopicProgressInput {
  id: string;
  questionCount: number;
  attemptedCount: number;
  /** Mean of every attempt score on this topic, 0..1. Null if never attempted. */
  averageScore: number | null;
  /** Distinct questions whose FSRS stability has passed the mastery bar. */
  masteredCount: number;
}

export interface TopicProgress {
  status: TopicStatus;
  /** 0..1 — how far through the pass requirement she is. Drives the bar. */
  progress: number;
  /** What she still has to do, phrased for the card. Null once passed. */
  requirement: string | null;
}

/**
 * How many answers still count towards the gate.
 *
 * A topic with only three questions in the bank cannot demand five, so the
 * target bends down to what actually exists. It is never zero for an empty
 * topic, though — an empty topic must not silently pass and unlock the rest of
 * the course.
 */
function questionTarget(questionCount: number): number {
  if (questionCount === 0) return PASS_QUESTION_TARGET;
  return Math.min(PASS_QUESTION_TARGET, questionCount);
}

function isPassed(topic: TopicProgressInput): boolean {
  if (topic.questionCount === 0) return false;
  if (topic.attemptedCount < questionTarget(topic.questionCount)) return false;
  return (topic.averageScore ?? 0) >= PASS_ACCURACY;
}

function isMastered(topic: TopicProgressInput): boolean {
  if (!isPassed(topic)) return false;
  return (
    topic.masteredCount >= Math.ceil(topic.questionCount * MASTERY_COVERAGE)
  );
}

/**
 * Walks a course's topics in order and assigns each one a status.
 *
 * Order matters: a topic's status depends on the one before it, so the input
 * must already be sorted the way the course is taught.
 */
export function computeTopicPath(
  topics: TopicProgressInput[],
): Map<string, TopicProgress> {
  const result = new Map<string, TopicProgress>();
  let blockedBy: TopicProgressInput | null = null;

  for (const topic of topics) {
    const passed = isPassed(topic);
    const target = questionTarget(topic.questionCount);

    let status: TopicStatus;
    if (isMastered(topic)) {
      status = "mastered";
    } else if (passed) {
      status = "passed";
    } else if (topic.attemptedCount > 0) {
      // Never lock something she has already started. Retroactively closing a
      // door she has walked through reads as the app breaking, not as guidance.
      status = "in_progress";
    } else if (blockedBy === null) {
      status = "open";
    } else {
      status = "locked";
    }

    result.set(topic.id, {
      status,
      progress: passed ? 1 : Math.min(1, topic.attemptedCount / target),
      requirement: passed ? null : describeRequirement(topic, target),
    });

    // Strictly sequential: nothing but passing opens the next topic.
    //
    // An empty topic still blocks. That looks alarming on a fresh account —
    // one open topic and a column of padlocks — but it is correct, because
    // question banks are generated on demand when a topic is opened. She
    // opens topic 1, its questions are written, she passes it, topic 2 opens.
    // The alternative, letting empty topics fall through, would unlock the
    // entire course on a fresh account and defeat the roadmap.
    blockedBy = passed ? null : topic;
  }

  return result;
}

function describeRequirement(
  topic: TopicProgressInput,
  target: number,
): string {
  if (topic.questionCount === 0) {
    return "Open to generate a question set";
  }

  const remaining = target - topic.attemptedCount;
  if (remaining > 0) {
    return `${remaining} more question${remaining === 1 ? "" : "s"} to unlock the next topic`;
  }

  // She has answered enough but not well enough. Say so plainly — "keep
  // practising" with no number is the kind of feedback that teaches nothing.
  const percent = Math.round((topic.averageScore ?? 0) * 100);
  return `${percent}% so far — reach ${Math.round(PASS_ACCURACY * 100)}% to unlock the next topic`;
}
