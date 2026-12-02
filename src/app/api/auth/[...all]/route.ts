import { NextResponse } from "next/server";

/**
 * Sign-in is switched off (the app opens straight in, no login form),
 * so the auth endpoints are closed rather than left answering.
 * To bring sign-in back, restore:
 *
 *   import { toNextJsHandler } from "better-auth/next-js";
 *   import { auth } from "@/lib/auth";
 *   export const { GET, POST } = toNextJsHandler(auth.handler);
 */
const closed = () => NextResponse.json({ error: "Not found" }, { status: 404 });

export const GET = closed;
export const POST = closed;
