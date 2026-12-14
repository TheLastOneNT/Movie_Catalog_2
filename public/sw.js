/* Cache only public application files, NEVER private family API data or posters from /api. */
const CACHE_NAME = "movie-catalog-shell-v8";
const POSTER_CACHE = "movie-catalog-thumbs-v1";
const POSTER_LIMIT = 400;
const SHELL = ["/", "/apple-touch-icon.png", "/icon-v5-192.png", "/favicon-v5.png", "/poster-placeholder.svg", "/offline.html"];

self.addEventListener("install", event => {
  event.waitUntil(caches.open(CACHE_NAME).then(cache => cache.addAll(SHELL)).then(() => self.skipWaiting()));
});
self.addEventListener("activate", event => {
  event.waitUntil(Promise.all([
    caches.keys().then(names => Promise.all(names
      .filter(name => name !== CACHE_NAME && name !== POSTER_CACHE)
      .map(name => caches.delete(name)))),
    self.clients.claim(),
  ]));
});
// Signing out removes everything this worker stored on the device.
self.addEventListener("message", event => {
  if (event.data?.type === "CLEAR_PRIVATE") {
    event.waitUntil(caches.keys().then(names => Promise.all(names.map(name => caches.delete(name)))));
  }
});

async function trim(cacheName, limit) {
  const cache = await caches.open(cacheName);
  const keys = await cache.keys();
  await Promise.all(keys.slice(0, Math.max(0, keys.length - limit)).map(key => cache.delete(key)));
}

// Hashed build files and static thumbnails never change under the same URL.
async function cacheFirst(request, cacheName) {
  const cached = await caches.match(request);
  if (cached) return cached;
  const response = await fetch(request);
  if (response.ok && response.type === "basic") {
    const cache = await caches.open(cacheName);
    await cache.put(request, response.clone());
    if (cacheName === POSTER_CACHE) await trim(POSTER_CACHE, POSTER_LIMIT);
  }
  return response;
}

self.addEventListener("fetch", event => {
  const request = event.request;
  const url = new URL(request.url);
  if (request.method !== "GET" || url.origin !== self.location.origin) return;
  if (url.pathname.startsWith("/api/")) return;

  if (url.pathname.startsWith("/_next/static/")) {
    event.respondWith(cacheFirst(request, CACHE_NAME));
    return;
  }
  if (url.pathname.startsWith("/posters/")) {
    event.respondWith(cacheFirst(request, POSTER_CACHE));
    return;
  }
  // Pages: network first, so a new version shows up at once; "/?movie=5" shares the "/" copy.
  const key = request.mode === "navigate" ? "/" : request;
  event.respondWith(fetch(request).then(response => {
    if (response.ok && response.type === "basic") {
      const copy = response.clone();
      event.waitUntil(caches.open(CACHE_NAME).then(cache => cache.put(key, copy)));
    }
    return response;
  }).catch(async () => (await caches.match(key)) ||
    (request.mode === "navigate" ? await caches.match("/offline.html") : Response.error())));
});
