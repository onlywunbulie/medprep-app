import { GoogleGenAI } from "@google/genai";

/**
 * Lists the models this key can reach, then checks which still have free-tier
 * quota left today.
 *
 * Worth running whenever AI features start failing: free-tier daily limits are
 * per-model and differ by an order of magnitude between generations, so an
 * exhausted quota looks exactly like a broken integration.
 *
 *   npx tsx --env-file=.env.local scripts/probe-model.ts
 */
const ai = new GoogleGenAI({ apiKey: process.env.GOOGLE_API_KEY! });

async function main() {
  const usable: string[] = [];

  for await (const model of await ai.models.list()) {
    const name = model.name?.replace(/^models\//, "") ?? "";
    const supportsGenerate = model.supportedActions?.includes("generateContent");
    // Skip embedding, image and TTS models — this app needs text generation.
    if (!supportsGenerate || /embedding|imagen|tts|image|veo|live/i.test(name)) {
      continue;
    }
    usable.push(name);
  }

  console.log(`${usable.length} text-generation models available:\n`);

  for (const model of usable) {
    try {
      const response = await ai.models.generateContent({
        model,
        contents: "Reply with the single word: OK",
      });
      console.log(`  ${model.padEnd(38)} OK    ${JSON.stringify(response.text?.trim())}`);
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error);
      const label = /RESOURCE_EXHAUSTED|exceeded your current quota/.test(message)
        ? "QUOTA GONE"
        : /404|not available|not found/i.test(message)
          ? "UNAVAILABLE"
          : "FAILED";
      console.log(`  ${model.padEnd(38)} ${label}`);
    }
  }
}

main().then(() => process.exit(0));
