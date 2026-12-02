import { NextResponse, type NextRequest } from "next/server";

import { DEVICE_COOKIE, DEVICE_MAX_AGE, isDeviceToken, newDeviceToken } from "@/lib/device";

/**
 * Gives a device its token the first time it visits (lib/device.ts). The
 * account itself is created by lib/session.ts the first time a page needs
 * it; this only hands out the key, so it never touches the database.
 */
export function proxy(request: NextRequest) {
  if (isDeviceToken(request.cookies.get(DEVICE_COOKIE)?.value)) {
    return NextResponse.next();
  }

  const token = newDeviceToken();

  // Seen by the page rendering right now, not only by the next request.
  request.cookies.set(DEVICE_COOKIE, token);
  const response = NextResponse.next({ request: { headers: request.headers } });

  response.cookies.set(DEVICE_COOKIE, token, {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax",
    path: "/",
    maxAge: DEVICE_MAX_AGE,
  });
  return response;
}

export const config = {
  // Pages, actions and API routes; not build assets or the files a browser
  // fetches before any page (icons, manifest, service worker).
  matcher: [
    "/((?!_next/static|_next/image|favicon\.ico|icon|apple-icon|manifest\.webmanifest|sw\.js|celebrate/|offline).*)",
  ],
};
