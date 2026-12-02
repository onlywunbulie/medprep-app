"use client";

import { useEffect } from "react";

/**
 * Registers the service worker in production only.
 *
 * In development a service worker caches stale bundles and makes every edit
 * look like it did not apply, so it is left unregistered — and any worker
 * left over from a previous production visit on the same origin is torn down.
 */
export function ServiceWorkerRegistrar() {
  useEffect(() => {
    if (!("serviceWorker" in navigator)) return;

    if (process.env.NODE_ENV !== "production") {
      // Unregistering is not enough on its own. It removes the registration
      // but leaves the Cache Storage it filled, and on iOS a tab that is
      // already controlled keeps being served by the old worker. So: tear down
      // the registration *and* empty every cache, then reload once so the page
      // comes back uncontrolled and fetches the current bundles.
      //
      // This is not hypothetical tidying. A phone that first loaded this app
      // while the worker was live went on serving that first visit's JS and
      // CSS for days, which made a run of correct fixes look like they had
      // done nothing.
      void (async () => {
        try {
          const registrations = await navigator.serviceWorker.getRegistrations();
          const had = registrations.length > 0;
          await Promise.all(registrations.map((r) => r.unregister()));

          const keys = await caches.keys();
          await Promise.all(keys.map((key) => caches.delete(key)));

          if (had) window.location.reload();
        } catch {
          // Nothing actionable — a failed cleanup only affects local dev.
        }
      })();
      return;
    }

    const register = () => {
      navigator.serviceWorker.register("/sw.js").catch((error) => {
        console.error("Service worker registration failed:", error);
      });
    };

    // Registering during load competes with the page's own requests on a slow
    // connection, which is exactly when first paint matters most.
    if (document.readyState === "complete") {
      register();
    } else {
      window.addEventListener("load", register, { once: true });
      return () => window.removeEventListener("load", register);
    }
  }, []);

  return null;
}
