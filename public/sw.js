/**
 * MedPrep service worker.
 *
 * Scope is deliberately narrow. Offline support exists for one scenario: she
 * is on campus data that has dropped out, and the app still opens with the
 * pages and assets she has already visited.
 *
 * Deliberate non-goals:
 *   - API responses are never cached. A stale question bank, or an answer
 *     submission that appears to succeed and silently vanishes, is worse than
 *     an honest error.
 *   - Nothing under /api/auth is touched, so sign-in never sees a stale state.
 */

// Bumped so that activating this worker drops everything the previous one
// cached under the broader rule below — otherwise the bad entries outlive the
// fix that removed the rule which created them.
const VERSION = "v2";
const STATIC_CACHE = `medprep-static-${VERSION}`;
const PAGE_CACHE = `medprep-pages-${VERSION}`;
const OFFLINE_URL = "/offline";

self.addEventListener("install", (event) => {
  event.waitUntil(
    (async () => {
      const cache = await caches.open(PAGE_CACHE);
      await cache.add(new Request(OFFLINE_URL, { cache: "reload" }));
      await self.skipWaiting();
    })(),
  );
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    (async () => {
      // Drop caches from previous versions so a deploy cannot serve a mix.
      const keys = await caches.keys();
      await Promise.all(
        keys
          .filter((key) => key !== STATIC_CACHE && key !== PAGE_CACHE)
          .map((key) => caches.delete(key)),
      );
      await self.clients.claim();
    })(),
  );
});

/**
 * Build assets under /_next/static are content-hashed, so a cached copy can
 * never be stale — serve from cache and only hit the network on a miss.
 */
async function cacheFirst(request) {
  const cache = await caches.open(STATIC_CACHE);
  const cached = await cache.match(request);
  if (cached) return cached;

  const response = await fetch(request);
  if (response.ok) cache.put(request, response.clone());
  return response;
}

/**
 * Pages go to the network first so she always sees current data when online,
 * falling back to the last successful copy and finally to the offline shell.
 */
async function networkFirst(request) {
  const cache = await caches.open(PAGE_CACHE);
  try {
    const response = await fetch(request);
    if (response.ok) cache.put(request, response.clone());
    return response;
  } catch {
    const cached = await cache.match(request);
    if (cached) return cached;
    return (await cache.match(OFFLINE_URL)) ?? Response.error();
  }
}

self.addEventListener("fetch", (event) => {
  const { request } = event;

  if (request.method !== "GET") return;

  const url = new URL(request.url);
  if (url.origin !== self.location.origin) return;

  // Never interfere with the API — see the non-goals above.
  if (url.pathname.startsWith("/api/")) return;

  // Only content-hashed build output is cached forever. The previous version
  // also matched on `request.destination` being script, style, or font, which
  // swept in every URL that merely *serves* one of those — including dev
  // chunks, whose paths are reused as their contents change. Those were then
  // held permanently with no revalidation, so edits stopped reaching the
  // browser and the app looked frozen at whichever version it first saw.
  if (
    url.pathname.startsWith("/_next/static/") ||
    url.pathname.startsWith("/_next/image")
  ) {
    event.respondWith(cacheFirst(request));
    return;
  }

  if (request.mode === "navigate") {
    event.respondWith(networkFirst(request));
  }
});
