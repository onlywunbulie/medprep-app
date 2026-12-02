import { GoogleGenAI } from "@google/genai";
import * as z from "zod/v4";

import { env } from "@/lib/env";
import { assertWithinBudget, recordUsage, releaseReservation } from "@/lib/ai/budget";
import {
  ModelOutputError,
  ModelRefusalError,
  ModelUnavailableError,
} from "@/lib/ai/errors";

/**
 * Shared model access for every AI feature in the app.
 *
 * Runs on Gemini's free tier. The types below are deliberately provider-neutral
 * — callers describe an attachment or a conversation turn in their own terms
 * and never import a vendor SDK — so moving to another provider is a rewrite of
 * this one file rather than of every feature.
 *
 * Conventions applied here once, rather than at each call site:
 *
 *  - Structured outputs on every call. A malformed question must never reach
 *    the database, so the model is constrained by a JSON schema derived from
 *    the caller's Zod schema, and the result is parsed through that same schema
 *    before being returned.
 *
 *  - Safety-block handling. Medical content sits close to safety filters —
 *    pharmacology, toxicology, self-harm in the psychiatry syllabus. A block
 *    arrives as a successful response with no usable candidate, so reading the
 *    text blindly would surface as a confusing empty screen.
 *
 *  - Usage logging, including cached prompt tokens. Gemini caches repeated
 *    prefixes implicitly rather than on an explicit breakpoint, so the only way
 *    to know it is working is to watch the numbers.
 */

/**
 * The model every feature runs on. Override with GEMINI_MODEL to try another
 * without editing code.
 *
 * `gemini-3.5-flash` rather than the newer `gemini-3.6-flash` for one blunt
 * reason: 3.6-flash allows only 20 free requests per day, which a single study
 * session exhausts before it finishes. Free-tier quotas are per-model, so
 * dropping one generation buys a usable allowance while keeping everything
 * this app needs — structured output, images, PDFs and audio.
 *
 * If AI features start failing, check quota before suspecting the code:
 *   npx tsx --env-file=.env.local scripts/probe-model.ts
 * That lists every model this key can reach and which still have quota today.
 */
export const MODEL = process.env.GEMINI_MODEL ?? "gemini-3.5-flash";

/**
 * Models to fall back to when the configured one has no free quota left.
 *
 * Free-tier allowances are per-model and reset daily, so one exhausted model
 * used to take every AI feature in the app down with it — she would upload a
 * slide deck and be told to "wait a minute and try again", with no minute
 * making any difference until midnight UTC.
 *
 * A lighter model answering is better than no answer for everything
 * interactive: reading a deck, marking an answer, replying in a viva. The
 * model that actually served a call is returned in the result, so a thin
 * response can be attributed rather than mystifying.
 */
const FALLBACK_MODELS = (
  process.env.GEMINI_FALLBACK_MODELS ??
  "gemini-3.1-flash-lite,gemini-3.5-flash-lite,gemini-flash-lite-latest"
)
  .split(",")
  .map((model) => model.trim())
  .filter(Boolean);

const globalForAi = globalThis as unknown as { genai?: GoogleGenAI };

function client(): GoogleGenAI {
  if (!globalForAi.genai) {
    globalForAi.genai = new GoogleGenAI({
      apiKey: env().GOOGLE_API_KEY,
      // A stuck call gives up instead of holding the request until the host
      // kills it. Generous, because writing a whole lesson takes a while.
      httpOptions: { timeout: 120_000 },
    });
  }
  return globalForAi.genai;
}

/** A file sent alongside a prompt: a slide deck, or a photograph of one. */
export interface Attachment {
  mimeType: string;
  /** Base64-encoded file contents. */
  data: string;
}

/** One prior turn in a conversation, for genuinely multi-turn features. */
export interface HistoryTurn {
  role: "user" | "assistant";
  text: string;
}

/**
 * Callers catch `AiError` rather than enumerating subclasses, so adding a new
 * failure mode cannot silently turn into an unhandled crash page in a server
 * action that only knew about the old ones. Defined in `./errors` and
 * re-exported here so existing imports keep working.
 */
export {
  AiError,
  BudgetExceededError,
  ModelOutputError,
  ModelRefusalError,
  ModelUnavailableError,
} from "@/lib/ai/errors";

export interface StructuredCallOptions<T extends z.ZodType> {
  /**
   * Who the call is billed to. Required, not optional: metering is enforced
   * here so that adding a new AI feature cannot accidentally add an unmetered
   * one. If a caller has no user, it has no business spending money.
   */
  userId: string;
  /**
   * Stable, reusable context — curriculum tree, exam-format rules, house style.
   * Gemini caches repeated prefixes implicitly, so this must be byte-identical
   * across calls about the same topic for the discount to apply. Never
   * interpolate a timestamp, a user name or a request ID.
   */
  cachedSystem: string;
  /** Volatile per-request instructions, appended after the stable block. */
  system?: string;
  /** The request itself. */
  prompt: string;
  /** Prior turns, for conversational features like the viva. */
  history?: HistoryTurn[];
  attachments?: Attachment[];
  schema: T;
  /**
   * Roughly how hard to think. Mapped to a thinking budget: `high` where
   * correctness outranks latency (grading, viva), `medium` for generation.
   */
  effort?: "low" | "medium" | "high";
  maxTokens?: number;
  /** Labels the call in logs so cache behaviour can be attributed. */
  label: string;
  /**
   * Overrides the configured model for this call.
   *
   * Free-tier quota is per-model and resets daily, so bulk work that exhausts
   * one model can continue on another rather than stopping for the day. Only
   * batch scripts should use this — the app itself should be predictable
   * about which model wrote what.
   */
  model?: string;
}

export interface StructuredCallResult<T> {
  data: T;
  usage: {
    inputTokens: number;
    outputTokens: number;
    cachedTokens: number;
  };
  model: string;
}

/**
 * Thinking budget in tokens. Higher effort buys more deliberation per call.
 *
 * `low` is 128 rather than 0 deliberately: gemini-3.6-flash rejects a zero
 * budget with INVALID_ARGUMENT, which surfaces as a confusing "invalid
 * argument" error that looks like a problem with the request content.
 */
const EFFORT_BUDGET: Record<"low" | "medium" | "high", number> = {
  low: 128,
  medium: 4_096,
  high: 16_384,
};

/**
 * Transient upstream failures. On a free tier these are routine rather than
 * exceptional — the shared capacity genuinely runs out — so they are retried
 * rather than surfaced on the first occurrence.
 */
const RETRYABLE_STATUSES = new Set([429, 500, 502, 503, 504]);
const MAX_ATTEMPTS = 4;

/**
 * Room reserved for the actual answer, on top of the thinking budget.
 *
 * Gemini counts thinking tokens towards `maxOutputTokens`. A call whose
 * ceiling is at or below its thinking budget can therefore spend the entire
 * allowance deliberating, hit MAX_TOKENS, and return no usable content — a
 * call billed in full for nothing, which the student then retries and pays
 * for again. Four call sites shipped in exactly that state.
 *
 * The floor is enforced here rather than trusted to each caller, because this
 * is a mistake that costs money silently and looks like a flaky model.
 */
const OUTPUT_HEADROOM = 4_000;

/** Pulls an HTTP status out of whatever shape the SDK threw. */
function statusOf(error: unknown): number | null {
  if (typeof error !== "object" || error === null) return null;

  const candidate = error as { status?: unknown; code?: unknown };
  for (const value of [candidate.status, candidate.code]) {
    if (typeof value === "number") return value;
  }

  // Some failures arrive only as a JSON string in the message.
  const message = error instanceof Error ? error.message : "";
  const match = message.match(/"code"\s*:\s*(\d{3})/);
  if (match) return Number(match[1]);
  if (/UNAVAILABLE|overloaded|high demand/i.test(message)) return 503;
  if (/RESOURCE_EXHAUSTED|rate limit/i.test(message)) return 429;

  return null;
}

const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

/**
 * Runs a call, retrying transient upstream failures with exponential backoff.
 *
 * Jitter matters here: question generation fires several calls in a row, and
 * without it a batch that hits an overloaded model would retry in lockstep and
 * hit it again together.
 */
async function withRetry<T>(label: string, call: () => Promise<T>): Promise<T> {
  let lastStatus: number | string = "unknown";

  for (let attempt = 1; attempt <= MAX_ATTEMPTS; attempt++) {
    try {
      return await call();
    } catch (error) {
      const status = statusOf(error);
      if (status === null || !RETRYABLE_STATUSES.has(status)) throw error;

      lastStatus = status;

      // A 429 is a per-minute quota, not congestion. Backing off one second
      // then two then four cannot clear a sixty-second window — those retries
      // are guaranteed to fail and only delay an honest error. One longer
      // wait catches a brief burst; past that, say so and let the caller
      // decide, rather than hanging for minutes.
      const isRateLimit = status === 429;
      const attemptsAllowed = isRateLimit ? 2 : MAX_ATTEMPTS;
      if (attempt >= attemptsAllowed) break;

      const backoff = isRateLimit ? 15_000 : 1_000 * 2 ** (attempt - 1);
      const delay = backoff + Math.random() * 500;
      console.warn(
        `[ai:${label}] upstream ${status}, retrying in ${Math.round(delay)}ms ` +
          `(attempt ${attempt} of ${attemptsAllowed})`,
      );
      await sleep(delay);
    }
  }

  throw new ModelUnavailableError(lastStatus);
}

/**
 * Runs a call against each model in turn, moving on only when one is out of
 * free quota.
 *
 * The distinction matters: a 429 says "this model has nothing left today",
 * which a different model fixes. A refusal or a malformed answer says
 * something about the request, which a different model probably will not fix
 * and would cost four times as much to discover.
 */
async function withFallback<T>(
  label: string,
  models: string[],
  call: (model: string) => Promise<T>,
): Promise<T> {
  let lastError: unknown;

  for (const [index, model] of models.entries()) {
    try {
      return await withRetry(label, () => call(model));
    } catch (error) {
      if (!(error instanceof ModelUnavailableError) || error.status !== 429) {
        throw error;
      }

      lastError = error;
      const next = models[index + 1];
      if (next) {
        console.warn(
          `[ai:${label}] ${model} is out of free quota, falling back to ${next}`,
        );
      }
    }
  }

  throw lastError;
}

/**
 * One structured, schema-validated, safety-aware call to the model.
 *
 * Throws rather than returning a partial result: callers persist to the
 * question bank, and a half-formed question is worse than a visible failure.
 */
export async function callStructured<T extends z.ZodType>(
  options: StructuredCallOptions<T>,
): Promise<StructuredCallResult<z.infer<T>>> {
  const {
    userId,
    cachedSystem,
    system,
    prompt,
    history = [],
    attachments = [],
    schema,
    effort = "medium",
    maxTokens = 16_000,
    label,
    model = MODEL,
  } = options;

  // The stable block goes first so the implicit prefix cache can match it.
  const systemInstruction = system ? `${cachedSystem}\n\n${system}` : cachedSystem;

  const thinkingBudget = EFFORT_BUDGET[effort];
  const outputCeiling = Math.max(maxTokens, thinkingBudget + OUTPUT_HEADROOM);
  if (outputCeiling > maxTokens) {
    console.warn(
      `[ai:${label}] maxTokens ${maxTokens} is below the ${effort} thinking ` +
        `budget of ${thinkingBudget}; raised to ${outputCeiling} so the call ` +
        `cannot bill in full and return nothing.`,
    );
  }

  const reservation = await assertWithinBudget(userId, label);

  // The configured model first, then lighter ones if its free allowance is
  // spent. Only a rate limit moves down the list — a refusal or a malformed
  // answer is not something a different model is likely to fix, and retrying
  // those across four models would quadruple the bill for the same failure.
  const candidates = [model, ...FALLBACK_MODELS.filter((m) => m !== model)];
  let served = model;

  // Released however the call ends; its real cost is recorded just below.
  const response = await withFallback(label, candidates, (attemptModel) => {
    served = attemptModel;
    return client().models.generateContent({
      model: attemptModel,
      contents: [
        ...history.map((turn) => ({
          // Gemini names the assistant role "model".
          role: turn.role === "assistant" ? "model" : "user",
          parts: [{ text: turn.text }],
        })),
        {
          role: "user",
          parts: [
            ...attachments.map((file) => ({
              inlineData: { mimeType: file.mimeType, data: file.data },
            })),
            { text: prompt },
          ],
        },
      ],
      config: {
        systemInstruction,
        maxOutputTokens: outputCeiling,
        responseMimeType: "application/json",
        // Passing the JSON Schema directly, rather than Gemini's OpenAPI
        // subset, keeps the constraint identical to what we validate below.
        responseJsonSchema: z.toJSONSchema(schema, { io: "output" }),
        thinkingConfig: { thinkingBudget },
      },
    });
  }).finally(() => releaseReservation(reservation));

  // Metered before any of the checks below, all of which throw. A refused,
  // truncated or malformed response is billed exactly like a good one, and
  // those are the responses a client is most likely to retry in a loop — so
  // they are precisely the ones that must count against the ceiling.
  const usage = {
    inputTokens: response.usageMetadata?.promptTokenCount ?? 0,
    // Thinking tokens are billed as output but reported separately, so
    // omitting them would under-count the expensive half of every call.
    outputTokens:
      (response.usageMetadata?.candidatesTokenCount ?? 0) +
      (response.usageMetadata?.thoughtsTokenCount ?? 0),
    cachedTokens: response.usageMetadata?.cachedContentTokenCount ?? 0,
  };

  logUsage(label, usage, served);
  await recordUsage(userId, label, usage);

  // Must come before any read of the text — a blocked request has no candidate.
  const blockReason = response.promptFeedback?.blockReason;
  if (blockReason) {
    throw new ModelRefusalError(String(blockReason));
  }

  const finishReason = response.candidates?.[0]?.finishReason;
  if (finishReason && !["STOP", "MAX_TOKENS"].includes(String(finishReason))) {
    throw new ModelRefusalError(String(finishReason));
  }

  const text = response.text;
  if (!text) {
    throw new ModelOutputError(
      `The model returned no output for "${label}" (finish reason: ${finishReason ?? "unknown"}).`,
    );
  }

  let parsed: unknown;
  try {
    parsed = JSON.parse(text);
  } catch {
    throw new ModelOutputError(
      `The model returned malformed JSON for "${label}". ` +
        (finishReason === "MAX_TOKENS"
          ? "It ran out of output tokens — raise maxTokens."
          : ""),
    );
  }

  const result = schema.safeParse(parsed);
  if (!result.success) {
    throw new ModelOutputError(
      `Output failed validation for "${label}": ` +
        result.error.issues
          .map((issue) => `${issue.path.join(".")} ${issue.message}`)
          .join("; "),
    );
  }

  return { data: result.data, usage, model: served };
}

/**
 * A silent cache miss looks identical to a hit apart from the bill and the
 * latency, so every call reports it.
 */
function logUsage(
  label: string,
  usage: StructuredCallResult<unknown>["usage"],
  model: string,
) {
  const cached = usage.cachedTokens > 0 ? "hit" : "miss";
  console.info(
    `[ai:${label}] model=${model} cache=${cached} ` +
      `in=${usage.inputTokens} out=${usage.outputTokens} cached=${usage.cachedTokens}`,
  );
}
