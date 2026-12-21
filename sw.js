const CACHE = "atlas-v160";
const ASSETS = [
  "./", "./index.html", "./styles.css", "./manifest.webmanifest",
  "./src/main.js", "./src/world.js", "./src/civilization.js", "./src/economy.js", "./src/experiments.js",
  "./src/render.js", "./src/render3d.js", "./src/ui.js", "./src/vendor/three.module.min.js", "./src/vendor/OrbitControls.js"
];

self.addEventListener("install", event => {
  event.waitUntil(
    caches.open(CACHE)
      .then(cache => cache.addAll(ASSETS))
      .then(() => self.skipWaiting())
  );
});

self.addEventListener("activate", event => {
  event.waitUntil((async () => {
    const keys = await caches.keys();
    await Promise.all(keys.filter(key => key !== CACHE).map(key => caches.delete(key)));
    await self.clients.claim();
  })());
});

self.addEventListener("fetch", event => {
  if (event.request.method !== "GET") return;
  const requestURL = new URL(event.request.url);
  const isNavigation = event.request.mode === "navigate" ||
    requestURL.pathname.endsWith("/index.html") ||
    requestURL.pathname.endsWith("/");

  if (isNavigation) {
    event.respondWith((async () => {
      try {
        const fresh = await fetch(event.request, { cache: "no-store" });
        const cache = await caches.open(CACHE);
        cache.put("./index.html", fresh.clone());
        return fresh;
      } catch {
        return (await caches.match("./index.html")) ||
          (await caches.match("./"));
      }
    })());
    return;
  }

  // JavaScript modules are network-first so an old PWA cache can never
  // keep running retired application code after a deployment.
  const isAppModule = requestURL.origin === self.location.origin &&
    requestURL.pathname.endsWith(".js");
  event.respondWith((async () => {
    if (isAppModule) {
      try {
        const fresh = await fetch(event.request, { cache: "no-store" });
        if (fresh.ok) {
          const cache = await caches.open(CACHE);
          cache.put(event.request, fresh.clone());
        }
        return fresh;
      } catch {
        return (await caches.match(event.request)) || (await caches.match("./index.html"));
      }
    }
    const cached = await caches.match(event.request);
    if (cached) return cached;
    try {
      const response = await fetch(event.request);
      if (response.ok && requestURL.origin === self.location.origin) {
        const cache = await caches.open(CACHE);
        cache.put(event.request, response.clone());
      }
      return response;
    } catch {
      return caches.match("./index.html");
    }
  })());
});
