/**
 * The parts of a history, in the order they are taught and examined.
 *
 * One list, shared by the patient simulation, the grader and the coverage
 * panel. When those three disagree — a section the model can mark covered that
 * the panel cannot show, or a heading the grader penalises her for missing that
 * was never on screen — the feature quietly stops making sense, and the
 * disagreement is invisible in every individual file.
 */
export const HISTORY_SECTIONS = [
  {
    key: "biodata",
    label: "Biodata",
    hint: "Name, age, sex, occupation, marital status, tribe, residence.",
  },
  {
    key: "presenting_complaint",
    label: "Presenting complaint",
    hint: "The problem in her own words, with duration.",
  },
  {
    key: "history_of_complaint",
    label: "History of complaint",
    hint: "Site, onset, character, radiation, associations, timing, aggravating and relieving factors, severity.",
  },
  {
    key: "past_medical",
    label: "Past medical & surgical",
    hint: "Admissions, operations, transfusions, chronic illness.",
  },
  {
    key: "drugs_allergies",
    label: "Drugs & allergies",
    hint: "Prescribed, over-the-counter, herbal, and any reactions.",
  },
  {
    key: "family",
    label: "Family history",
    hint: "Heritable illness, consanguinity, similar illness at home.",
  },
  {
    key: "social",
    label: "Social history",
    hint: "Alcohol, tobacco, occupation, housing, water, travel.",
  },
  {
    key: "systemic_review",
    label: "Systemic review",
    hint: "A sweep of the systems not already covered.",
  },
] as const;

export type HistorySectionKey = (typeof HISTORY_SECTIONS)[number]["key"];

export const SECTION_KEYS = HISTORY_SECTIONS.map((s) => s.key) as [
  HistorySectionKey,
  ...HistorySectionKey[],
];

export function sectionLabel(key: string): string {
  return HISTORY_SECTIONS.find((s) => s.key === key)?.label ?? key;
}
