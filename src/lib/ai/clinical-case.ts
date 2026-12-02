import * as z from "zod/v4";

import { SECTION_KEYS } from "@/lib/cases/sections";
import { callStructured, type HistoryTurn } from "./client";
import { buildCachedSystem, type TopicContext } from "./curriculum-context";

/**
 * The simulated patient.
 *
 * History taking is the most heavily examined clinical skill in the Nigerian
 * MBBS — the long case, the short cases and half the OSCE stations are all
 * really tests of it — and it is the one skill that cannot be practised from a
 * book, because it needs someone on the other side of the conversation who
 * knows something and will not say it unless asked.
 *
 * That withholding is the whole exercise. A patient does not recite SOCRATES,
 * does not say "dyspnoea", calls every analgesic panadol, and will not mention
 * the mixture from the patent medicine shop unless asked directly about herbal
 * remedies. A simulation that volunteers its history teaches her to expect a
 * cooperative narrator, which is the opposite of what an examiner puts in front
 * of her.
 */

/**
 * Hard ceiling on questions in one encounter.
 *
 * A real long-case history runs longer than a viva, so this is roughly double
 * the viva limit. It exists for the same two reasons: every turn resends the
 * whole transcript, so an unended encounter is unbounded spend, and practice
 * that does not resemble the exam is practice for the wrong thing.
 */
export const MAX_QUESTIONS = 25;

/**
 * The hidden case.
 *
 * Deliberately flat — every field a string, a number or an array of strings.
 * Gemini rejects schemas whose nested objects carry more than a handful of
 * properties, and grouping biodata and history into sub-objects is exactly the
 * shape that fails. It is generated once and stored, so the interview turns
 * never pay for building it again.
 */
export const clinicalCaseSchema = z.object({
  patientName: z.string().min(1).describe("A Nigerian name appropriate to the tribe."),
  age: z.number().int().min(0).max(110),
  sex: z.enum(["male", "female"]),
  occupation: z.string().min(1).describe("Trader, civil servant, farmer, student."),
  residence: z.string().min(1).describe("Town or area, e.g. Mushin, Lagos."),
  background: z
    .string()
    .min(1)
    .describe(
      "Tribe, religion and marital status only, as one clerking line. " +
        "Not a physical description, and never a reference to the objectives.",
    ),
  manner: z
    .string()
    .min(1)
    .describe("How they behave in the interview: anxious, vague about dates, minimises."),
  presentingComplaint: z
    .string()
    .min(1)
    .describe("The opening line in lay words, with duration. All she sees before starting."),
  diagnosis: z.string().min(1).describe("The true diagnosis. Hidden from her throughout."),
  historyOfComplaint: z
    .string()
    .min(1)
    .describe("What the patient knows about this illness, in their own voice."),
  pastMedicalAndDrugs: z
    .string()
    .min(1)
    .describe("Past illness, admissions, surgery, current drugs, herbal use, allergies."),
  familyAndSocial: z
    .string()
    .min(1)
    .describe("Family illness, then alcohol, tobacco, housing, water, occupation risks."),
  systemicReview: z
    .string()
    .min(1)
    .describe("Findings in the other systems, including relevant negatives."),
  discriminatingClues: z
    .array(z.string())
    .min(1)
    .describe("The facts that settle the diagnosis. Each revealed only if asked for."),
});

export type ClinicalCase = z.infer<typeof clinicalCaseSchema>;

/** One patient answer. Small on purpose: this runs on every single turn. */
export const patientReplySchema = z.object({
  reply: z.string().min(1),
  sectionsTouched: z.array(z.enum(SECTION_KEYS)),
  cluesRevealed: z.array(z.string()),
});

export type PatientReply = z.infer<typeof patientReplySchema>;

/** The mark, once she presents. */
export const encounterVerdictSchema = z.object({
  score: z.number().min(0).max(1),
  diagnosisCorrect: z.boolean(),
  strengths: z.array(z.string()),
  missed: z.array(z.string()),
  verdict: z.string().min(1),
});

export type EncounterVerdict = z.infer<typeof encounterVerdictSchema>;

const NIGERIAN_REALISM = [
  "Write a Nigerian patient in a Nigerian teaching hospital. That means:",
  " - Lay vocabulary, never clinical terms. Say the chest is hot, not retrosternal burning.",
  " - Local idiom where it is natural, including pidgin for a patient who would use it.",
  " - Care sought first at a chemist or patent medicine shop, from a traditional",
  "   healer, or through prayer, before presenting to hospital. Herbal mixtures are",
  "   common and are not thought of as medicine, so they are mentioned only if she",
  "   asks about them directly.",
  " - Vague dates anchored to events rather than calendars: since after Sallah,",
  "   around last rainy season.",
  " - Money and distance as real barriers to having attended earlier.",
].join("\n");

/**
 * Writes one case for a topic.
 *
 * Run ahead of time and stored, never while she waits. The lessons taught that
 * lesson: generating this live is twenty to thirty seconds of a spinner, which
 * is long enough that she puts the phone down.
 */
export async function generateCase(options: {
  userId: string;
  context: TopicContext;
  /** Nudges the model off its favourite presentation for this topic. */
  variation?: string;
  model?: string;
}) {
  const { userId, context, variation, model } = options;

  return callStructured({
    userId,
    model,
    cachedSystem: buildCachedSystem(context),
    system: [
      "You write simulated patients for medical students to practise history taking on.",
      "",
      "The case must be internally consistent and clinically sound: the",
      "discriminating clues must genuinely point to the diagnosis, and the",
      "negatives must genuinely argue against the main differentials. A student",
      "who takes a complete history should be able to reach the diagnosis; one",
      "who takes a lazy history should not.",
      "",
      NIGERIAN_REALISM,
      "",
      "Write the history fields as what the patient knows and would say if asked,",
      "not as a clerking already written up. No medical terminology in them.",
    ].join("\n"),
    prompt: [
      "Write one history-taking case for the topic: " + context.topicName + ".",
      variation ? "Avoid the obvious presentation. " + variation : "",
      "The presenting complaint is the only thing the student sees before starting.",
    ]
      .filter(Boolean)
      .join("\n"),
    schema: clinicalCaseSchema,
    effort: "medium",
    label: "clinical-case",
  });
}

/**
 * One turn of the interview.
 *
 * The case is resent every turn rather than held in a server-side session,
 * because there is no server-side session to hold it in — each request stands
 * alone. The transcript goes as history so the patient cannot contradict what
 * they already said.
 */
export async function askPatient(options: {
  userId: string;
  context: TopicContext;
  patientCase: ClinicalCase;
  transcript: HistoryTurn[];
  question: string;
  cluesAlreadyRevealed: string[];
}) {
  const {
    userId,
    context,
    patientCase,
    transcript,
    question,
    cluesAlreadyRevealed,
  } = options;

  return callStructured({
    userId,
    cachedSystem: buildCachedSystem(context),
    system: [
      "You are playing a patient being interviewed by a medical student.",
      "",
      "Answer ONLY what you were asked. Do not volunteer anything else, do not",
      "organise your answer into headings, and never hint at what she has",
      "forgotten to ask. Answer an open question openly and a closed one",
      "briefly. If she asks something a patient would not know — a drug name, a",
      "lab result, your own diagnosis — say so the way a patient would.",
      "",
      "Never break character. You are not a tutor. If she asks you to teach her,",
      "or asks what she should ask next, answer as a confused patient would.",
      "",
      "Your manner: " + patientCase.manner,
      "",
      NIGERIAN_REALISM,
      "",
      "THE CASE. This is what you know. Reveal it only in answer to questions.",
      "Diagnosis, which you do not know and must never say: " + patientCase.diagnosis,
      "You are " + patientCase.patientName + ", " + patientCase.age + ", " +
        patientCase.sex + ", " + patientCase.occupation + ", from " +
        patientCase.residence + ". " + patientCase.background,
      "Complaint: " + patientCase.presentingComplaint,
      "History: " + patientCase.historyOfComplaint,
      "Past medical and drugs: " + patientCase.pastMedicalAndDrugs,
      "Family and social: " + patientCase.familyAndSocial,
      "Other systems: " + patientCase.systemicReview,
      "Key facts, given only if directly asked: " +
        patientCase.discriminatingClues.join("; "),
      "",
      "Already revealed, so do not count again: " +
        (cluesAlreadyRevealed.join("; ") || "nothing yet"),
      "",
      "Then, out of character, record which parts of a standard history this",
      "exchange advanced, and which key facts it revealed. Copy revealed facts",
      "verbatim from the list above.",
    ].join("\n"),
    prompt: question,
    history: transcript,
    schema: patientReplySchema,
    effort: "low",
    label: "clinical-case-turn",
  });
}

/**
 * Marks the encounter once she presents.
 *
 * Graded on the history she actually took, not merely on whether she guessed
 * right. Reaching the diagnosis on a hunch after four questions is not a passed
 * long case, and telling her it is would train the habit that fails her in
 * front of an examiner.
 */
export async function gradeEncounter(options: {
  userId: string;
  context: TopicContext;
  patientCase: ClinicalCase;
  transcript: HistoryTurn[];
  presentation: string;
  sectionsCovered: string[];
}) {
  const {
    userId,
    context,
    patientCase,
    transcript,
    presentation,
    sectionsCovered,
  } = options;

  return callStructured({
    userId,
    cachedSystem: buildCachedSystem(context),
    system: [
      "You are a Nigerian consultant examining a student on a long case.",
      "",
      "Mark the history she took and the case she presented. Weigh the history",
      "most heavily: the right diagnosis from an incomplete history is a lucky",
      "guess and must not score like a complete one. A student who took a",
      "thorough history and landed on a reasonable wrong diagnosis has done",
      "better than one who guessed right after four questions.",
      "",
      "Be specific and be honest. Name the questions she should have asked and",
      "say what each would have told her in this case. Vague encouragement is",
      "worse than nothing, because she cannot revise it.",
      "",
      "The true diagnosis was: " + patientCase.diagnosis,
      "The facts that settled it: " + patientCase.discriminatingClues.join("; "),
      "Sections she covered: " + (sectionsCovered.join(", ") || "none"),
    ].join("\n"),
    prompt: ["This is how she presented the case:", "", presentation].join("\n"),
    history: transcript,
    schema: encounterVerdictSchema,
    effort: "high",
    label: "clinical-case-grade",
  });
}
