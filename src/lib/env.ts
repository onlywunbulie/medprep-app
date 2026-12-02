import * as z from "zod/v4";

/**
 * Environment validation.
 *
 * Split into a core set that every request needs and per-feature sets that are
 * only checked when that feature is actually used. This is deliberate: making
 * R2 credentials mandatory would mean you could not try the quiz without first
 * configuring object storage that only slide upload touches.
 */

const coreSchema = z.object({
  DATABASE_URL: z.string().min(1),
  /** Gemini. Free tier at aistudio.google.com/apikey. */
  GOOGLE_API_KEY: z.string().min(1),
  BETTER_AUTH_SECRET: z.string().min(32),
});

const storageSchema = z.object({
  R2_ACCOUNT_ID: z.string().min(1),
  R2_ACCESS_KEY_ID: z.string().min(1),
  R2_SECRET_ACCESS_KEY: z.string().min(1),
  R2_BUCKET: z.string().min(1),
});

const voiceSchema = z.object({
  OPENAI_API_KEY: z.string().min(1),
});

function parse<T extends z.ZodType>(
  schema: T,
  feature: string,
): z.infer<T> {
  const result = schema.safeParse(process.env);
  if (!result.success) {
    const missing = result.error.issues
      .map((issue) => `  ${issue.path.join(".")}: ${issue.message}`)
      .join("\n");
    throw new Error(
      `Missing or invalid environment variables for ${feature}:\n${missing}\n\n` +
        `Copy .env.example to .env.local and fill these in.`,
    );
  }
  return result.data;
}

let coreCache: z.infer<typeof coreSchema> | null = null;
let storageCache: z.infer<typeof storageSchema> | null = null;
let voiceCache: z.infer<typeof voiceSchema> | null = null;

/** Database, Claude and auth — needed by essentially every request. */
export function env() {
  coreCache ??= parse(coreSchema, "the core app");
  return coreCache;
}

/** Cloudflare R2. Only slide upload and diagram serving need this. */
export function storageEnv() {
  storageCache ??= parse(storageSchema, "file storage (slide upload)");
  return storageCache;
}

/** OpenAI. Only the viva's speech-to-text and text-to-speech need this. */
export function voiceEnv() {
  voiceCache ??= parse(voiceSchema, "the viva's voice features");
  return voiceCache;
}

/** True when slide upload can work, so the UI can hide it rather than fail. */
export function isStorageConfigured(): boolean {
  return storageSchema.safeParse(process.env).success;
}

/** True when the viva can speak and listen. Typing still works without it. */
export function isVoiceConfigured(): boolean {
  return voiceSchema.safeParse(process.env).success;
}
