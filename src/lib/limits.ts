import { z } from "zod";

/**
 * Limits on what server actions accept. An action is a public endpoint: a
 * script can send anything, so every field is checked here before it reaches
 * the database or a paid model call. Extra fields are dropped.
 */

/** Topic, course and other text ids ("clinical.medicine.malaria"). */
export const id = z.string().min(1).max(200);
/** Row ids made by the database. */
export const uuid = z.uuid();

/** Free text sent to a model: long enough for a real answer, no more. */
export const shortText = (max = 1_000) => z.string().max(max);

/** How many questions one request may ask a model to write. */
export const MAX_QUESTIONS_PER_REQUEST = 20;
export const questionCount = z.number().int().min(1).max(MAX_QUESTIONS_PER_REQUEST);

export class InvalidInputError extends Error {
  constructor() {
    super("That request was not valid.");
  }
}

/** Parses an action's input against its schema, or throws a plain refusal. */
export function parse<T extends z.ZodType>(schema: T, input: unknown): z.infer<T> {
  const result = schema.safeParse(input);
  if (!result.success) throw new InvalidInputError();
  return result.data;
}
