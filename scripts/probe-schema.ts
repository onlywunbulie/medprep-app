/**
 * Finds which part of a response schema Gemini rejects.
 *
 * `INVALID_ARGUMENT` says nothing about *what* was invalid, so the only way to
 * learn it is to send progressively simpler schemas until one is accepted.
 *
 *   npx tsx --env-file=.env.local scripts/probe-schema.ts
 */
import { GoogleGenAI } from "@google/genai";
import * as z from "zod/v4";

import { MODEL } from "../src/lib/ai/client";

const ai = new GoogleGenAI({ apiKey: process.env.GOOGLE_API_KEY! });

const pair = z.object({ left: z.string(), right: z.string() });

/**
 * The free tier allows 15 requests a minute. Without this pause the probe
 * exhausts it and every later variant comes back 429, which reads exactly like
 * a schema rejection and sent me looking in the wrong place once already.
 */
const GAP_MS = 5_000;

const VARIANTS: [string, z.ZodType][] = [
  ["array of objects", z.object({ a: z.array(pair) })],
  ["nullable array of objects", z.object({ a: z.array(pair).nullable() })],
  ["array with bounds", z.object({ a: z.array(pair).min(1).max(4) })],
  ["array of exact length", z.object({ a: z.array(pair).length(4) })],
  [
    "nested array in array",
    z.object({ a: z.array(z.object({ b: z.array(pair) })) }),
  ],
];

async function attempt(label: string, schema: z.ZodType) {
  try {
    await ai.models.generateContent({
      model: MODEL,
      contents: "Return a plausible example.",
      config: {
        responseMimeType: "application/json",
        responseJsonSchema: z.toJSONSchema(schema, { io: "output" }),
        thinkingConfig: { thinkingBudget: 128 },
        maxOutputTokens: 2_000,
      },
    });
    console.log(`  OK       ${label}`);
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    // Distinguished explicitly: a 429 says nothing about the schema.
    const kind = /RESOURCE_EXHAUSTED|429/.test(message)
      ? "RATE-LIMIT"
      : "REJECTED ";
    console.log(`  ${kind} ${label}  -> ${message.slice(0, 80)}`);
  }
}

async function main() {
  console.log(`model: ${MODEL}\n`);
  for (const [label, schema] of VARIANTS) {
    await attempt(label, schema);
    await new Promise((resolve) => setTimeout(resolve, GAP_MS));
  }
}

main().then(() => process.exit(0));
