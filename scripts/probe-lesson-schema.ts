/**
 * Bisects the lesson schema itself.
 *
 * Established already: the prompt is fine, and every feature the schema uses
 * is accepted on its own. So the fault is in how they combine. Each variant
 * below removes one suspect from the real shape.
 *
 *   npx tsx --env-file=.env.local scripts/probe-lesson-schema.ts
 */
import { GoogleGenAI } from "@google/genai";
import * as z from "zod/v4";

import { MODEL } from "../src/lib/ai/client";

const ai = new GoogleGenAI({ apiKey: process.env.GOOGLE_API_KEY! });
const GAP_MS = 5_000;

const pair = z.object({
  left: z.string().max(60),
  right: z.string().max(90),
});

const VARIANTS: [string, z.ZodType][] = [
  [
    "three small arrays, one per card type",
    z.object({
      teach: z.array(
        z.object({
          objectiveIndex: z.number().int().min(0),
          order: z.number().int().min(0),
          heading: z.string().max(80),
          body: z.string().max(700),
          keyPoint: z.string().max(200),
        }),
      ),
      reveal: z.array(
        z.object({
          objectiveIndex: z.number().int().min(0),
          order: z.number().int().min(0),
          prompt: z.string().max(200),
          term: z.string().max(80),
          meaning: z.string().max(300),
          note: z.string().max(200),
        }),
      ),
      match: z.array(
        z.object({
          objectiveIndex: z.number().int().min(0),
          order: z.number().int().min(0),
          instruction: z.string().max(120),
          pairs: z.array(pair),
        }),
      ),
    }),
  ],
];

async function attempt(label: string, schema: z.ZodType) {
  try {
    await ai.models.generateContent({
      model: MODEL,
      contents: "Return a plausible example about malaria.",
      config: {
        responseMimeType: "application/json",
        responseJsonSchema: z.toJSONSchema(schema, { io: "output" }),
        thinkingConfig: { thinkingBudget: 128 },
        maxOutputTokens: 4_000,
      },
    });
    console.log(`  OK        ${label}`);
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    const kind = /RESOURCE_EXHAUSTED|429/.test(message)
      ? "RATE-LIMIT"
      : "REJECTED ";
    console.log(`  ${kind} ${label}`);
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
