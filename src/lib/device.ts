/**
 * Device accounts: every device gets its own account the first time it
 * opens MedPrep, with no sign-up form. The device keeps a random token in a
 * cookie; the server stores only its SHA-256 hash, so the database alone
 * cannot be used to sign in as anyone.
 *
 * Web Crypto only, so the proxy can use it too.
 */

export const DEVICE_COOKIE = "medprep_device";
/** Long enough that she never loses her progress by leaving the app alone. */
export const DEVICE_MAX_AGE = 60 * 60 * 24 * 400;

const TOKEN = /^[0-9a-f]{64}$/;

export function isDeviceToken(value: string | undefined): value is string {
  return !!value && TOKEN.test(value);
}

/** 32 random bytes, as hex. */
export function newDeviceToken(): string {
  const bytes = crypto.getRandomValues(new Uint8Array(32));
  return Array.from(bytes, (b) => b.toString(16).padStart(2, "0")).join("");
}

export async function hashDeviceToken(token: string): Promise<string> {
  const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(token));
  return Array.from(new Uint8Array(digest), (b) => b.toString(16).padStart(2, "0")).join("");
}
