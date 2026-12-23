// Lets the website open without signal. scripts/write-sw.mjs fills in the two placeholders on
// every build; the Android app has its files on the phone and doesn't use this.
const CACHE = "app-__VERSION__";
const FILES = __FILES__;

self.addEventListener("install", (e) =>
  e.waitUntil(caches.open(CACHE).then((c) => c.addAll(FILES))),
);

// Runs once no page of the old version is open, so none of them loses its files.
self.addEventListener("activate", (e) =>
  e.waitUntil(
    caches
      .keys()
      .then((all) =>
        Promise.all(
          all.filter((k) => k.startsWith("app-") && k !== CACHE).map((k) => caches.delete(k)),
        ),
      ),
  ),
);

self.addEventListener("fetch", (e) => {
  const url = new URL(e.request.url);
  // Everything else (the database, and Google sign-in under /__/) goes straight through.
  if (
    e.request.method !== "GET" ||
    url.origin !== location.origin ||
    url.pathname.startsWith("/__/")
  )
    return;
  if (e.request.mode === "navigate")
    // The newest page when there is signal, the kept one when there isn't.
    e.respondWith(
      fetch(e.request, { signal: AbortSignal.timeout(6000) }).catch(
        async () => (await caches.match("/", { cacheName: CACHE })) ?? Response.error(),
      ),
    );
  else if (url.pathname !== "/version.json")
    e.respondWith(
      caches.match(e.request, { cacheName: CACHE }).then((hit) => hit ?? fetch(e.request)),
    );
});
