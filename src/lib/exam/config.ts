/**
 * The shape of a mock professional examination.
 *
 * Nigerian MBBS professional exams are sat as several papers on the same
 * candidate, and the pass is decided on the aggregate — not paper by paper. A
 * strong written performance can carry a shaky viva, and a good viva cannot
 * rescue a failed written. That is why this is one session with four
 * components and one verdict, rather than four separate quizzes.
 *
 * Weights and durations below are modelled on how the Final MB is actually
 * run. They are approximate — schools differ, and any given faculty may weight
 * differently — but the shape is right, which is what makes practising against
 * it useful.
 */

export type ComponentKind = "mcq" | "theory" | "practical" | "viva";

export interface ComponentSpec {
  kind: ComponentKind;
  label: string;
  /** What she is actually sitting, in the register the exam uses. */
  description: string;
  /** Share of the final mark, 0..1. The four sum to 1. */
  weight: number;
  /** Time allowed, in minutes. */
  minutes: number;
  /** Questions, stations, or examiner turns, depending on the component. */
  items: number;
  tone: "primary" | "blue" | "green" | "purple";
}

export const COMPONENTS: ComponentSpec[] = [
  {
    kind: "mcq",
    label: "Multiple choice",
    description:
      "Single-best-answer questions drawn from across every course at your level.",
    weight: 0.3,
    minutes: 15,
    items: 15,
    tone: "primary",
  },
  {
    kind: "theory",
    label: "Theory",
    description:
      "Short-answer questions marked against a scheme, criterion by criterion.",
    weight: 0.3,
    minutes: 20,
    items: 2,
    tone: "blue",
  },
  {
    kind: "practical",
    label: "Practical",
    description:
      "OSPE-style stations: results, findings and images to interpret and act on.",
    weight: 0.25,
    minutes: 15,
    items: 2,
    tone: "green",
  },
  {
    kind: "viva",
    label: "Viva voce",
    description:
      "An examiner questions you aloud, following up wherever you are weakest.",
    weight: 0.15,
    minutes: 8,
    items: 4,
    tone: "purple",
  },
];

export function specFor(kind: ComponentKind): ComponentSpec {
  const spec = COMPONENTS.find((component) => component.kind === kind);
  if (!spec) throw new Error(`Unknown exam component: ${kind}`);
  return spec;
}

/**
 * The aggregate needed to pass.
 *
 * 50% is the conventional Nigerian professional-exam pass mark. Deliberately
 * not softened: an encouraging mock that passes her at 45% teaches her the
 * wrong thing about where she stands.
 */
export const PASS_MARK = 0.5;

/**
 * Marks at or above this are a clear pass rather than a scrape, and worth
 * saying so — the gap between 52% and 70% matters to someone deciding how
 * much revision is left.
 */
export const CREDIT_MARK = 0.6;
export const DISTINCTION_MARK = 0.75;

export function gradeFor(score: number): {
  label: string;
  passed: boolean;
  tone: "correct" | "amber" | "wrong";
} {
  if (score >= DISTINCTION_MARK) {
    return { label: "Distinction", passed: true, tone: "correct" };
  }
  if (score >= CREDIT_MARK) {
    return { label: "Credit", passed: true, tone: "correct" };
  }
  if (score >= PASS_MARK) {
    return { label: "Pass", passed: true, tone: "amber" };
  }
  return { label: "Fail", passed: false, tone: "wrong" };
}

/** Total time for the whole paper, for the landing page. */
export const TOTAL_MINUTES = COMPONENTS.reduce(
  (total, component) => total + component.minutes,
  0,
);
