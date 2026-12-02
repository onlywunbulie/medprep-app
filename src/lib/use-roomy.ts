"use client";

import { useSyncExternalStore } from "react";

/** A pointer that can hover, on a screen with room for a dropdown. */
const ROOMY_QUERY = "(hover: hover) and (min-width: 640px)";

/**
 * On a phone a sheet waits this long after the tap, so the button is seen to
 * spring back up before the sheet covers it.
 */
export const SHEET_DELAY_MS = 160;

/**
 * True with a mouse on a wide screen (menus drop down under their button),
 * false on a phone (menus are bottom sheets).
 */
export function useRoomy() {
  return useSyncExternalStore(
    (onChange) => {
      const query = window.matchMedia(ROOMY_QUERY);
      query.addEventListener("change", onChange);
      return () => query.removeEventListener("change", onChange);
    },
    () => window.matchMedia(ROOMY_QUERY).matches,
    () => false,
  );
}
