const RELEASE = "sha256-H/ZntlBKhP01qZOiHT+VPOKIKYQpuPfdTylXMAMc0VE=";
const CACHE = "dabbara-v7-" + RELEASE;
const manifestURL = new URL("./release-files.json", self.registration.scope);
const scope = new URL(self.registration.scope);

self.addEventListener("install", (event) => {
  event.waitUntil(
    (async () => {
      const existing = await caches.match(manifestURL, { cacheName: CACHE });
      if (existing) return;
      const manifestRequest = new Request(manifestURL, {
        cache: "reload",
        integrity: RELEASE,
      });
      const response = await fetch(manifestRequest);
      if (!response.ok) throw new Error("Missing release manifest");
      const files = await response.json();
      const requests = Object.entries(files).map(
        ([file, integrity]) =>
          new Request(new URL(file, scope), { cache: "reload", integrity }),
      );
      const cache = await caches.open(CACHE);
      try {
        // Cache.addAll commits the complete snapshot only if every request succeeds.
        await cache.addAll([manifestRequest, ...requests]);
      } catch (error) {
        await caches.delete(CACHE);
        throw error;
      }
    })(),
  );
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    (async () => {
      // The browser activates this worker after clients of the previous worker leave.
      const keys = await caches.keys();
      await Promise.all(
        keys
          .filter((key) => key.startsWith("dabbara-") && key !== CACHE)
          .map((key) => caches.delete(key)),
      );
    })(),
  );
});

self.addEventListener("fetch", (event) => {
  const { request } = event;
  const url = new URL(request.url);
  if (request.method !== "GET" || !url.href.startsWith(scope.href)) return;

  event.respondWith(
    (async () => {
      const cache = await caches.open(CACHE);
      // Pin the shell and its dependency URLs (including cache-busting queries)
      // to the release that controls this client.
      const cached = await cache.match(request, { ignoreSearch: true });
      if (cached) return cached;

      let response;
      try {
        response = await fetch(request);
        if (response.status !== 404 && response.status < 500) return response;
      } catch {
        // An unreachable server and HTTP failures use the same fallback.
      }
      if (request.mode === "navigate") {
        const shell = await cache.match(scope.href);
        if (shell) return shell;
      }
      return response || Response.error();
    })(),
  );
});

self.addEventListener("message", (event) => {
  if (event.data?.type !== "journal-migration" || !event.ports[0]) return;
  event.waitUntil((async () => {
    const windows = await self.clients.matchAll({ type: "window", includeUncontrolled: true });
    const inScope = windows.filter((client) => client.url.startsWith(scope.href));
    event.ports[0].postMessage(inScope.length === 1 && inScope[0].id === event.source?.id);
  })());
});
