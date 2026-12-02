/**
 * Prints a link that moves a device onto an existing account — used to give
 * the student back her history from before every device had its own account.
 *
 *   npm run claim-link                      (the old shared account)
 *   npm run claim-link -- someone@email     (a different account)
 *
 * Open the link on each of her devices within 7 days. It only works on this
 * account, only until it expires, and the database keeps just its hash.
 * Treat it like a password: send it to her privately.
 */
import { eq } from "drizzle-orm";

import { closePool, db } from "../src/db";
import { user, verification } from "../src/db/schema";
import { hashDeviceToken, newDeviceToken } from "../src/lib/device";

const email = process.argv[2] || process.env.OPEN_AS_EMAIL || "student@medprep.local";
const base = process.env.CLAIM_BASE_URL || "https://medprep-sepia.vercel.app";

async function main() {
  const [account] = await db.select().from(user).where(eq(user.email, email)).limit(1);
  if (!account) throw new Error(`No account with the email ${email}`);

  const token = newDeviceToken();
  await db.insert(verification).values({
    id: crypto.randomUUID(),
    identifier: `claim:${account.id}`,
    value: await hashDeviceToken(token),
    expiresAt: new Date(Date.now() + 7 * 24 * 60 * 60 * 1000),
  });

  console.log(`Account: ${account.name} <${account.email}>`);
  console.log(`Link (valid 7 days): ${base}/claim?t=${token}`);
}

main()
  .catch((error) => {
    console.error(error instanceof Error ? error.message : error);
    process.exitCode = 1;
  })
  .finally(closePool);
