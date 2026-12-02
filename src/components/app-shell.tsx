"use client";

import { usePathname } from "next/navigation";
import { useEffect, useLayoutEffect, useRef, ViewTransition } from "react";

import { AppNav } from "@/components/app-nav";
import { primeAudio } from "@/lib/celebrate/engine";
import { navDirection } from "@/lib/motion";

/**
 * Wraps every page in the desktop chrome, except the ones that must stand
 * alone: the landing redirect and the offline fallback.
 *
 * A pathname guard rather than a `(app)` route group purely to avoid moving
 * eight route folders for a layout decision that is still settling. If the
 * exception list grows past a handful, that is the signal to do the move
 * properly.
 */
const BARE_ROUTES = new Set(["/", "/offline"]);

/** iPhones and iPads slide pages themselves on a back swipe. */
const isApple = () =>
  typeof navigator !== "undefined" && /iP(hone|ad|od)/.test(navigator.userAgent);

export function AppShell({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const previous = useRef(pathname);
  const fromHistory = useRef(false);

  // Browser back and forward. Remembered so the slide can be skipped on Apple
  // devices, whose own swipe-back animation would otherwise play twice.
  useEffect(() => {
    const onPop = () => {
      fromHistory.current = true;
    };
    window.addEventListener("popstate", onPop);

    // Without a touch listener somewhere, iOS Safari never applies `:active`,
    // so buttons would not give under the finger.
    const noop = () => {};
    document.addEventListener("touchstart", noop, { passive: true });

    // Celebration sounds can only start after a tap; wake the audio on one.
    primeAudio();

    return () => {
      window.removeEventListener("popstate", onPop);
      document.removeEventListener("touchstart", noop);
    };
  }, []);

  // Tells the page slide which way to go. A layout effect runs inside the
  // navigation's commit, before the browser builds the slide, so the CSS sees
  // the right direction on its first frame.
  useLayoutEffect(() => {
    const direction =
      fromHistory.current && isApple()
        ? "none"
        : navDirection(previous.current, pathname);
    document.documentElement.dataset.nav = direction;
    previous.current = pathname;
    fromHistory.current = false;
  }, [pathname]);

  // Keyed by path: each navigation swaps one named page for another, which is
  // the pair the slide in app/motion.css animates. `default="none"` keeps
  // everything else (refreshes, loading states) still.
  const page = (
    <ViewTransition key={pathname} name="page" share="auto" default="none">
      <div className="flex min-h-full flex-1 flex-col bg-canvas">
        {children}
      </div>
    </ViewTransition>
  );

  if (BARE_ROUTES.has(pathname)) return page;

  return (
    <div className="flex min-h-full flex-1">
      <AppNav />
      {/* min-w-0: the page is never wider than the screen. Without it, one
          long line that is cut short with "…" (a course name at 400L) still
          stretched the whole page past a phone's edge. */}
      <div className="flex min-h-full min-w-0 flex-1 flex-col lg:pl-60">
        {page}
      </div>
    </div>
  );
}
