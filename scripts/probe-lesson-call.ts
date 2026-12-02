/**
 * Splits the failing lesson request in two: the schema, and the prompt.
 *
 * Individually every schema feature it uses is accepted, and the thinking
 * budget is accepted, so the fault is in one of these two halves. Sending each
 * with the other replaced by something trivial says which.
 *
 *   npx tsx --env-file=.env.local scripts/probe-lesson-call.ts
 */
import { GoogleGenAI } from "@google/genai";
import * as z from "zod/v4";

import { MODEL } from "../src/lib/ai/client";
import { buildCachedSystem, loadTopicContext } from "../src/lib/ai/curriculum-context";
import { lessonSchema } from "../src/lib/ai/generate-lesson";
import { closePool } from "../src/db";

const ai = new GoogleGenAI({ apiKey: process.env.GOOGLE_API_KEY! });
const GAP_MS = 5_000;

async function attempt(
  label: string,
  config: Parameters<typeof ai.models.generateContent>[0]["config"],
  prompt: string,
) {
  try {
    await ai.models.generateContent({ model: MODEL, contents: prompt, config });
    console.log(`  OK        ${label}`);
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    const kind = /RESOURCE_EXHAUSTED|429/.test(message)
      ? "RATE-LIMIT"
      : "REJECTED ";
    console.log(`  ${kind} ${label}  -> ${message.slice(0, 80)}`);
  }
}

async function main() {
  const context = await loadTopicContext("clinical.medicine.malaria");
  if (!context) throw new Error("topic not found");

  const lessonJsonSchema = z.toJSONSchema(lessonSchema, { io: "output" });
  const trivialSchema = z.toJSONSchema(z.object({ a: z.string() }), {
    io: "output",
  });

  console.log(`model: ${MODEL}`);
  console.log(
    `lesson schema: ${JSON.stringify(lessonJsonSchema).length} chars\n`,
  );

  await attempt(
    "full lesson schema, trivial prompt",
    {
      responseMimeType: "application/json",
      responseJsonSchema: lessonJsonSchema,
      thinkingConfig: { thinkingBudget: 16_384 },
      maxOutputTokens: 24_000,
    },
    "Write three cards about malaria.",
  );
  await new Promise((r) => setTimeout(r, GAP_MS));

  await attempt(
    "trivial schema, full system + prompt",
    {
      systemInstruction: buildCachedSystem(context),
      responseMimeType: "application/json",
      responseJsonSchema: trivialSchema,
      thinkingConfig: { thinkingBudget: 16_384 },
      maxOutputTokens: 24_000,
    },
    "Write the lesson for Malaria.",
  );
}

main()
  .then(closePool)
  .catch((error) => {
    console.error(error);
    process.exit(1);
  });
