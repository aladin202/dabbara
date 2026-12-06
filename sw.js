const CACHE = "dabbara-v6";
const SHELL = [
  "./",
  "./index.html",
  "./gourmet.css",
  "./gourmet.js",
  "./app.js",
  "./recipes.js",
  "./ingredients.js",
  "./ingredient-labels.js",
  "./cooking-steps.js",
  "./manifest.json",
  "./icon.svg",
  "./icon-192.png",
  "./icon-512.png",
  "./grocery-api.js",
  "./grocery-compare.js",
  "./assets/precache.json",
];

self.addEventListener("install", (event) => {
  event.waitUntil(
    (async () => {
      const response = await fetch("./assets/precache.json", {
        cache: "reload",
      });
      if (!response.ok) throw new Error("Missing asset manifest");
      const assets = await response.json();
      const cache = await caches.open(CACHE);
      await cache.addAll([...SHELL, ...assets]);
      await self.skipWaiting();
    })(),
  );
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    (async () => {
      const keys = await caches.keys();
      await Promise.all(
        keys
          .filter((key) => key.startsWith("dabbara-") && key !== CACHE)
          .map((key) => caches.delete(key)),
      );
      await self.clients.claim();
    })(),
  );
});

self.addEventListener("fetch", (event) => {
  const request = event.request;
  if (
    request.method !== "GET" ||
    new URL(request.url).origin !== self.location.origin
  )
    return;
  event.respondWith(
    (async () => {
      try {
        return await fetch(request);
      } catch {
        const cache = await caches.open(CACHE);
        return (
          (await cache.match(request)) ||
          (request.mode === "navigate" && (await cache.match("./"))) ||
          Response.error()
        );
      }
    })(),
  );
});
