// Shell and last-seen pages for offline reads. Writes are NOT handled here: they go through the app's queue.
// Never cached: /api responses (except private photos that loaded cleanly), anything that was redirected
// (an Access login), anything not from this origin.
const VERSION = "v1";
const PAGES = `pages-${VERSION}`;
const STATIC = `static-${VERSION}`;
const PHOTOS = `photos-${VERSION}`;

self.addEventListener("install", () => self.skipWaiting());
self.addEventListener("activate", (e) => {
  e.waitUntil(
    caches.keys().then((keys) => Promise.all(keys.filter((k) => ![PAGES, STATIC, PHOTOS].includes(k)).map((k) => caches.delete(k)))).then(() => self.clients.claim()),
  );
});

const clean = (res) => res && res.ok && !res.redirected && res.type === "basic";

async function networkFirst(req, cacheName, fallbackUrl) {
  const cache = await caches.open(cacheName);
  try {
    const res = await fetch(req);
    if (clean(res)) cache.put(req, res.clone());
    return res;
  } catch (err) {
    const hit = (await cache.match(req)) || (fallbackUrl && (await cache.match(fallbackUrl)));
    if (hit) return hit;
    throw err;
  }
}

async function cacheFirst(req, cacheName) {
  const cache = await caches.open(cacheName);
  const hit = await cache.match(req);
  if (hit) return hit;
  const res = await fetch(req);
  if (clean(res)) cache.put(req, res.clone());
  return res;
}

async function photo(req) {
  const cache = await caches.open(PHOTOS);
  const hit = await cache.match(req);
  const refresh = fetch(req)
    .then((res) => {
      if (clean(res) && (res.headers.get("content-type") || "").startsWith("image/")) cache.put(req, res.clone());
      return res;
    })
    .catch(() => null);
  if (hit) return hit;
  return (await refresh) || Response.error();
}

self.addEventListener("fetch", (e) => {
  const req = e.request;
  const url = new URL(req.url);
  if (req.method !== "GET" || url.origin !== self.location.origin) return;
  if (url.pathname.startsWith("/api/photos/")) return e.respondWith(photo(req));
  if (url.pathname.startsWith("/api/")) return; // data and writes always hit the network
  if (url.pathname.startsWith("/_next/static/") || url.pathname.startsWith("/icons/")) return e.respondWith(cacheFirst(req, STATIC));
  if (req.mode === "navigate" || req.headers.get("RSC")) return e.respondWith(networkFirst(req, PAGES, "/"));
});
