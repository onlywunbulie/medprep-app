import { NextResponse, type NextRequest } from "next/server";
import { and, eq, gt, like } from "drizzle-orm";

import { db } from "@/db";
import { session, verification } from "@/db/schema";
import {
  DEVICE_COOKIE,
  DEVICE_MAX_AGE,
  hashDeviceToken,
  isDeviceToken,
  newDeviceToken,
} from "@/lib/device";

/**
 * Opens a claim link (scripts/claim-link.ts): this device joins the account
 * the link was made for, then goes to the path. The device gets its own new
 * token; the link only proves which account it may join, and stops working
 * when it expires. A bad or expired link just opens the app as usual.
 */
export async function GET(request: NextRequest) {
  const home = NextResponse.redirect(new URL("/learn", request.url));
  const t = request.nextUrl.searchParams.get("t") ?? undefined;
  if (!isDeviceToken(t)) return home;

  const [claim] = await db
    .select({ identifier: verification.identifier })
    .from(verification)
    .where(
      and(
        eq(verification.value, await hashDeviceToken(t)),
        like(verification.identifier, "claim:%"),
        gt(verification.expiresAt, new Date()),
      ),
    )
    .limit(1);
  if (!claim) return home;

  const userId = claim.identifier.slice("claim:".length);
  const token = newDeviceToken();
  await db.insert(session).values({
    id: crypto.randomUUID(),
    token: await hashDeviceToken(token),
    userId,
    expiresAt: new Date(Date.now() + DEVICE_MAX_AGE * 1000),
    ipAddress: request.headers.get("x-forwarded-for")?.split(",")[0]?.trim().slice(0, 64) || null,
    userAgent: request.headers.get("user-agent")?.slice(0, 300) ?? null,
  });

  home.cookies.set(DEVICE_COOKIE, token, {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax",
    path: "/",
    maxAge: DEVICE_MAX_AGE,
  });
  return home;
}
