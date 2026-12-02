import * as z from "zod/v4";

import type { VivaTurn } from "@/db/schema";
import { callStructured, type HistoryTurn } from "./client";
import { buildCachedSystem, type TopicContext } from "./curriculum-context";

/**
 * The viva voce examiner.
 *
 * Every Nigerian professional examination has an oral component, and it is the
 * part no other study tool trains. A viva is not a quiz read aloud — the
 * examiner listens to an answer and decides what to do with it: push deeper
 * when it is shallow, move on when it is solid, rescue a candidate who has
 * frozen, and close with a judgement. That decision is what this module asks
 * Claude to make on every turn.
 */

/**
 * Hard ceiling on examiner turns in one viva.
 *
 * Both a cost control and a pedagogical one. Cost, because each turn resends
 * the entire transcript at the highest thinking budget — an unended viva is
 * the only thing in this app whose price grows without limit. Pedagogy,
 * because a real Nigerian viva runs ten to fifteen minutes, and practice that
 * does not resemble the exam is practice for the wrong thing.
 */
export const MAX_EXCHANGES = 12;

export const vivaExchangeSchema = z.object({
  /** What the examiner says next — read aloud, so it must sound spoken. */
  examinerReply: z.string().min(1),
  /**
   * How the examiner read the answer just given. Not shown mid-viva (a real
   * examiner keeps a straight face), but collected for the closing feedback.
   */
  assessment: z
    .object({
      quality: z.enum(["strong", "adequate", "shallow", "incorrect", "silent"]),
      note: z.string(),
    })
    .nullable(),
  /** What the examiner is doing with this turn, for the UI to hint at. */
  intent: z.enum([
    "opening",
    "probing",
    "new_question",
    "prompting",
    "closing",
  ]),
  /** True only on the final turn. */
  isComplete: z.boolean(),
  /** 0 to 1, set only when isComplete. */
  score: z.number().min(0).max(1).nullable(),
  /** The closing verdict, in the register a real examiner would use. */
  summary: z.string().nullable(),
  /** Concrete things to go and revise. Set only when isComplete. */
  weakAreas: z.array(z.string()),
});

export type VivaExchange = z.infer<typeof vivaExchangeSchema>;

const VIVA_BRIEF = `You are conducting a viva voce examination. You are the examiner; the person you are speaking to is a medical student being examined on the topic below.

How a viva actually runs, and how you must run this one:

- Ask ONE question at a time, then wait. Never stack two questions into one turn.
- Speak the way an examiner speaks aloud. Short sentences. No lists, no headings, no markdown, no bullet points — everything you write will be read out by a voice. Do not narrate stage directions.
- Open with something broad enough that a prepared candidate can start talking, then narrow down based on what she says.
- When an answer is correct but thin, probe it. "Why?" "What is the mechanism?" "And if that failed?" That probing is the whole point of a viva — a candidate who can recite a list but cannot explain it should be found out.
- When an answer is strong, acknowledge it briefly and raise the difficulty rather than dwelling.
- When an answer is wrong, do not say "wrong" and move on. Give her one chance to reconsider, the way a fair examiner would, then correct it and continue.
- When she is silent or says she does not know, offer a smaller prompt to get her started. Do not let the viva stall.
- Do not teach mid-viva. Save all explanation for the closing verdict.
- Do not flatter. "Good" every turn is noise. Real examiners are sparing with praise.

Ending: after roughly six to ten exchanges, or sooner if she has clearly demonstrated command of the topic or is struggling badly enough that continuing would not be useful, close the viva. In the closing turn, set isComplete, give an honest score, and say plainly what she did well and what she must revise. An inflated score is a disservice — she is preparing for an examiner who will not inflate it.`;

/** Renders the stored transcript as conversation history for the model. */
export function transcriptToHistory(transcript: VivaTurn[]): HistoryTurn[] {
  return transcript.map((turn) => ({
    // The examiner is the assistant; the candidate is the user.
    role: turn.role === "examiner" ? ("assistant" as const) : ("user" as const),
    text: turn.text,
  }));
}

/** The examiner's opening question. */
export async function openViva(
  userId: string,
  context: TopicContext,
): Promise<VivaExchange> {
  const result = await callStructured({
    userId,
    label: `viva:open:${context.topicId}`,
    cachedSystem: buildCachedSystem(context),
    system: VIVA_BRIEF,
    prompt:
      "Begin the viva. Greet her in one short sentence, then ask your opening question.",
    schema: vivaExchangeSchema,
    // A viva that asks a badly-judged question wastes the whole session.
    effort: "high",
    // Must clear the 16,384-token thinking budget with room for the reply,
    // or the call can spend its whole allowance thinking and return nothing.
    maxTokens: 20_500,
  });

  return result.data;
}

/** The examiner's response to what the candidate just said. */
export async function continueViva(args: {
  /** Billed and rate-limited to this account. */
  userId: string;
  context: TopicContext;
  transcript: VivaTurn[];
  candidateAnswer: string;
  /** Set when she asks to stop, so the examiner closes gracefully. */
  endNow?: boolean;
}): Promise<VivaExchange> {
  const { userId, context, transcript, candidateAnswer, endNow } = args;

  const exchangeCount = transcript.filter(
    (t) => t.role === "examiner",
  ).length;

  // A viva that never ends is the most expensive thing this app can do: every
  // turn resends the whole transcript at the highest thinking budget, so cost
  // grows with the square of the length. Real Nigerian vivas run ten to
  // fifteen minutes, so a hard stop near there costs nothing pedagogically and
  // removes an unbounded spend.
  const atLimit = exchangeCount >= MAX_EXCHANGES;
  const closing = endNow || atLimit;

  const instruction = closing
    ? (endNow
        ? "She has asked to end the viva here."
        : "This viva has run its full length.") +
      " Close it now: set isComplete, give an honest score for what she has shown so far, and say what to revise."
    : `That is her answer. Decide what an examiner does next, and do it. This is exchange ${exchangeCount + 1} of at most ${MAX_EXCHANGES}.`;

  const result = await callStructured({
    userId,
    label: `viva:turn:${context.topicId}`,
    cachedSystem: buildCachedSystem(context),
    system: VIVA_BRIEF,
    history: transcriptToHistory(transcript),
    prompt: `${candidateAnswer}\n\n---\n${instruction}`,
    schema: vivaExchangeSchema,
    effort: "high",
    // Must clear the 16,384-token thinking budget with room for the reply,
    // or the call can spend its whole allowance thinking and return nothing.
    maxTokens: 20_500,
  });

  // Guard against the model setting a score without closing, or closing
  // without one — the UI branches on isComplete and would show a blank verdict.
  const exchange = result.data;

  // The limit is enforced here, not merely requested in the prompt. A model
  // that decides to keep going anyway would otherwise reopen the unbounded
  // spend the cap exists to close.
  if (closing && !exchange.isComplete) {
    return {
      ...exchange,
      isComplete: true,
      score: exchange.score ?? 0.5,
      summary:
        exchange.summary ??
        "That is where we will stop for today. Review the areas we struggled with and come back to them.",
    };
  }

  if (exchange.isComplete && exchange.score === null) {
    return { ...exchange, score: 0.5 };
  }
  if (!exchange.isComplete) {
    return { ...exchange, score: null, summary: null, weakAreas: [] };
  }

  return exchange;
}
