import { GoogleGenAI } from "@google/genai";

/**
 * Isolates why Gemini rejects the transcription request.
 *
 * Builds a known-good 16 kHz mono WAV in Node (so the audio itself cannot be
 * the variable) and sends it with and without a zero thinking budget.
 *
 *   npx tsx --env-file=.env.local scripts/probe-audio.ts
 */
import { MODEL } from "../src/lib/ai/client";

const ai = new GoogleGenAI({ apiKey: process.env.GOOGLE_API_KEY! });

/** One second of a 440 Hz tone as 16-bit PCM mono WAV. */
function makeWav(seconds = 1, rate = 16_000): Buffer {
  const samples = seconds * rate;
  const buffer = Buffer.alloc(44 + samples * 2);

  buffer.write("RIFF", 0);
  buffer.writeUInt32LE(36 + samples * 2, 4);
  buffer.write("WAVE", 8);
  buffer.write("fmt ", 12);
  buffer.writeUInt32LE(16, 16);
  buffer.writeUInt16LE(1, 20);
  buffer.writeUInt16LE(1, 22);
  buffer.writeUInt32LE(rate, 24);
  buffer.writeUInt32LE(rate * 2, 28);
  buffer.writeUInt16LE(2, 32);
  buffer.writeUInt16LE(16, 34);
  buffer.write("data", 36);
  buffer.writeUInt32LE(samples * 2, 40);

  for (let i = 0; i < samples; i++) {
    const value = Math.sin((2 * Math.PI * 440 * i) / rate) * 0x3fff;
    buffer.writeInt16LE(Math.round(value), 44 + i * 2);
  }

  return buffer;
}

const wav = makeWav();
console.log(`WAV: ${wav.length} bytes\n`);

async function attempt(label: string, config: Record<string, unknown>) {
  try {
    const response = await ai.models.generateContent({
      model: MODEL,
      contents: [
        {
          role: "user",
          parts: [
            {
              inlineData: {
                mimeType: "audio/wav",
                data: wav.toString("base64"),
              },
            },
            { text: "Transcribe this audio. Return only the transcript." },
          ],
        },
      ],
      config,
    });
    console.log(`${label}: OK -> ${JSON.stringify(response.text?.slice(0, 60))}`);
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    console.log(`${label}: FAILED -> ${message.slice(0, 200)}`);
  }
}

async function main() {
  await attempt("no config at all   ", {});
  await attempt("thinkingBudget: 0  ", { thinkingConfig: { thinkingBudget: 0 } });
  await attempt("thinkingBudget: 128", { thinkingConfig: { thinkingBudget: 128 } });
}

main().then(() => process.exit(0));
