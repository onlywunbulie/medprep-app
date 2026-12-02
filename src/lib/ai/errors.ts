/**
 * The error hierarchy for every AI feature.
 *
 * Extracted from `client.ts` so that `budget.ts` can extend `AiError` without
 * a circular import — `client.ts` imports the budget guard, so the budget
 * module cannot import back from it.
 *
 * That inheritance is load-bearing, not cosmetic: every server action catches
 * `AiError` and turns it into a message on screen. An AI failure that does not
 * extend it becomes an unhandled exception and a crash page.
 */

export class AiError extends Error {
  /** Shown to the student. Safe to display verbatim. */
  constructor(message: string) {
    super(message);
    this.name = new.target.name;
  }
}

/** Thrown when safety filters declined the request. */
export class ModelRefusalError extends AiError {
  constructor(readonly category: string | null | undefined) {
    super(
      `The model declined this request${category ? ` (${category})` : ""}. ` +
        `This is usually a false positive on clinical content — try rephrasing.`,
    );
  }
}

/** Thrown when the model answered but the answer did not satisfy the schema. */
export class ModelOutputError extends AiError {}

/** Thrown when the model is overloaded or rate-limited and retries ran out. */
export class ModelUnavailableError extends AiError {
  constructor(readonly status: number | string) {
    super(
      status === 429
        ? "You have hit the free tier's rate limit. Wait a minute and try again."
        : "The model is busy right now. This usually clears in a moment — try again.",
    );
  }
}

/** Thrown when an account has hit its burst or daily spending limit. */
export class BudgetExceededError extends AiError {}
