import { GoogleGenAI } from "@google/genai";

import { env } from "@/lib/env";
import { assertWithinBudget, recordUsage, releaseReservation } from "@/lib/ai/budget";

/**
 * Speech-to-text for the viva.
 *
 * Gemini reads audio natively, so this uses the same free-tier key as the rest
 * of the app rather than a second paid provider. That matters: the viva is the
 * feature with no equivalent elsewhere, and it should not be the one gated
 * behind a card.
 *
 * Text-to-speech is deliberately NOT here. The examiner's voice is produced by
 * the browser's built-in speech synthesis, client-side — free, instant, works
 * offline, and avoids shipping audio back over a slow connection for every
 * turn. See src/components/viva/use-speech.ts.
 */

const globalForVoice = globalThis as unknown as { genaiVoice?: GoogleGenAI };

function client(): GoogleGenAI {
  if (!globalForVoice.genaiVoice) {
    globalForVoice.genaiVoice = new GoogleGenAI({
      apiKey: env().GOOGLE_API_KEY,
      // A recording of a few minutes transcribes well inside this.
      httpOptions: { timeout: 45_000 },
    });
  }
  return globalForVoice.genaiVoice;
}

import { MODEL } from "@/lib/ai/client";

/** Same model as everything else, so there is one quota to reason about. */
const TRANSCRIBE_MODEL = MODEL;

/**
 * The smallest thinking budget that is safe across models. Zero is rejected
 * outright by gemini-3.6-flash with INVALID_ARGUMENT, which reads like a
 * problem with the audio and is not.
 */
export const MIN_THINKING_BUDGET = 128;

/**
 * Biases the model towards medical vocabulary. The input here is
 * Nigerian-accented English full of drug names and anatomical terms, which is
 * where a general recogniser falls apart — and a viva that mishears
 * "hydralazine" then marks an answer she did not give.
 */
const TRANSCRIBE_PROMPT = `Transcribe this audio exactly as spoken. It is a medical student in a Nigerian medical school answering a viva voce examination question, so expect clinical terminology, drug names, anatomical structures and abbreviations — for example artemisinin-based combination therapy, hydralazine, magnesium sulphate, pre-eclampsia, Plasmodium falciparum, GeneXpert, NYHA, GCS, ECG, FBC, MCV.

Return only the transcript. Do not summarise it, do not answer the question, do not add commentary or speaker labels. If nothing intelligible was said, return an empty string.`;

/**
 * Audio containers Gemini will accept. WebM is deliberately absent — it is
 * what Chrome's MediaRecorder produces and the API rejects it with
 * INVALID_ARGUMENT, which is why the client converts to WAV before uploading.
 */
export const SUPPORTED_AUDIO_TYPES = new Set([
  "audio/wav",
  "audio/x-wav",
  "audio/mpeg",
  "audio/mp3",
  "audio/aiff",
  "audio/aac",
  "audio/ogg",
  "audio/flac",
]);

export function isSupportedAudioType(mimeType: string): boolean {
  return SUPPORTED_AUDIO_TYPES.has(mimeType.split(";")[0].trim().toLowerCase());
}

/**
 * Transcribes a spoken answer.
 *
 * Metered like every other model call. This one bypasses `callStructured` —
 * it needs plain text out, not JSON — so the budget guard has to be invoked
 * by hand here. Audio bills at roughly 32 tokens per second, so a client
 * stuck in a record-and-post loop is a genuine cost, not a rounding error.
 */
export async function transcribe(
  userId: string,
  audio: File,
): Promise<string> {
  const reservation = await assertWithinBudget(userId, "transcribe");

  const bytes = Buffer.from(await audio.arrayBuffer());

  const response = await client().models.generateContent({
    model: TRANSCRIBE_MODEL,
    contents: [
      {
        role: "user",
        parts: [
          {
            inlineData: {
              mimeType: audio.type || "audio/wav",
              data: bytes.toString("base64"),
            },
          },
          { text: TRANSCRIBE_PROMPT },
        ],
      },
    ],
    config: {
      // Transcription is mechanical, so the budget is small — but NOT zero.
      // gemini-3.6-flash rejects thinkingBudget: 0 with INVALID_ARGUMENT,
      // which reads like a problem with the audio and is not.
      thinkingConfig: { thinkingBudget: MIN_THINKING_BUDGET },
    },
  }).finally(() => releaseReservation(reservation));

  await recordUsage(userId, "transcribe", {
    inputTokens: response.usageMetadata?.promptTokenCount ?? 0,
    outputTokens:
      (response.usageMetadata?.candidatesTokenCount ?? 0) +
      (response.usageMetadata?.thoughtsTokenCount ?? 0),
    cachedTokens: response.usageMetadata?.cachedContentTokenCount ?? 0,
  });

  return (response.text ?? "").trim();
}
