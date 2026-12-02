/**
 * Finds the thinking budgets this model actually accepts.
 *
 * `EFFORT_BUDGET.high` is 16,384. If the model caps lower, every high-effort
 * feature — viva, theory grading, slide reading, lessons — fails with
 * `INVALID_ARGUMENT`, which reads like a problem with the request content.
 * A zero budget is already known to be rejected; this checks the upper end.
 *
 *   npx tsx --env-file=.env.local scripts/probe-thinking.ts
 */
import { GoogleGenAI } from "@google/genai";

import { MODEL } from "../src/lib/ai/client";

const ai = new GoogleGenAI({ apiKey: process.env.GOOGLE_API_KEY! });

/** The free tier allows 15 requests a minute; a 429 is not a rejection. */
const GAP_MS = 5_000;

const BUDGETS = [128, 1_024, 4_096, 8_192, 16_384, 24_576, -1];

async function attempt(budget: number) {
  try {
    const response = await ai.models.generateContent({
      model: MODEL,
      contents: "Reply with the single word: OK",
      config: {
        thinkingConfig: { thinkingBudget: budget },
        maxOutputTokens: 24_000,
      },
    });
    console.log(
      `  OK        budget=${String(budget).padStart(6)}  -> ${JSON.stringify(response.text?.trim().slice(0, 20))}`,
    );
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    const kind = /RESOURCE_EXHAUSTED|429/.test(message)
      ? "RATE-LIMIT"
      : "REJECTED ";
    console.log(`  ${kind} budget=${String(budget).padStart(6)}  -> ${message.slice(0, 70)}`);
  }
}

async function main() {
  console.log(`model: ${MODEL}\n`);
  for (const budget of BUDGETS) {
    await attempt(budget);
    await new Promise((resolve) => setTimeout(resolve, GAP_MS));
  }
}

main().then(() => process.exit(0));
