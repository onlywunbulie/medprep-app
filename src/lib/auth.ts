import { betterAuth } from "better-auth";
import { drizzleAdapter } from "better-auth/adapters/drizzle";
import { nextCookies } from "better-auth/next-js";

import { db } from "@/db";
import * as schema from "@/db/schema";

const googleId = process.env.GOOGLE_CLIENT_ID;
const googleSecret = process.env.GOOGLE_CLIENT_SECRET;

/**
 * Origins allowed to sign in, beyond the configured base URL.
 *
 * Better Auth rejects a request whose Origin header it does not recognise —
 * correctly, since that check is what stops another site posting credentials
 * to yours. But it also means testing on a phone over the local network fails
 * with a bare "invalid origin": the base URL says localhost, and the phone
 * arrives as an IP address.
 *
 * Set BETTER_AUTH_TRUSTED_ORIGINS to a comma-separated list to allow more.
 * Private-range addresses are allowed automatically in development only —
 * never in production, where a permissive origin check is exactly the hole
 * this protects.
 */
const configuredOrigins = (process.env.BETTER_AUTH_TRUSTED_ORIGINS ?? "")
  .split(",")
  .map((origin) => origin.trim())
  .filter(Boolean);

/** 192.168.x.x, 10.x.x.x and 172.16–31.x.x, on any port. */
const PRIVATE_NETWORK =
  /^http:\/\/(192\.168\.\d{1,3}\.\d{1,3}|10\.\d{1,3}\.\d{1,3}\.\d{1,3}|172\.(1[6-9]|2\d|3[01])\.\d{1,3}\.\d{1,3})(:\d+)?$/;

function trustedOrigins(request?: Request): string[] {
  if (process.env.NODE_ENV !== "development") return configuredOrigins;

  // Echoing the caller's own origin back would defeat the check entirely, so
  // it is only ever done in development, and only for addresses that cannot
  // be routed from the internet.
  const origin = request?.headers.get("origin");
  return origin && PRIVATE_NETWORK.test(origin)
    ? [...configuredOrigins, origin]
    : configuredOrigins;
}

export const auth = betterAuth({
  trustedOrigins,

  database: drizzleAdapter(db, {
    provider: "pg",
    schema: {
      user: schema.user,
      session: schema.session,
      account: schema.account,
      verification: schema.verification,
    },
  }),

  emailAndPassword: {
    enabled: true,
    // No mail provider is wired up yet; requiring verification would lock her
    // out of her own app. Turn this on once transactional email exists.
    requireEmailVerification: false,
    minPasswordLength: 8,
    // Sign-up is closed for now: the page is gone, and this stops new
    // accounts being made by calling the API directly. Existing accounts
    // still sign in. Flip back to false when sign-up returns.
    disableSignUp: true,
  },

  // Google is optional so the app runs with only a database configured.
  socialProviders:
    googleId && googleSecret
      ? { google: { clientId: googleId, clientSecret: googleSecret } }
      : undefined,

  session: {
    expiresIn: 60 * 60 * 24 * 30, // 30 days — she should not be logging in weekly
    updateAge: 60 * 60 * 24,
    cookieCache: { enabled: true, maxAge: 5 * 60 },
  },

  // Must stay last: lets server actions set auth cookies.
  plugins: [nextCookies()],
});

export type Session = typeof auth.$Infer.Session;
