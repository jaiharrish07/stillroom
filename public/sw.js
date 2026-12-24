/*
 * Stillroom service worker. Caches the app itself, never your data: tasks live in
 * IndexedDB and API calls go straight to the network.
 *
 * Every address is the same static page, so one cached copy answers them all offline.
 */
const CACHE = "stillroom-v1";
const SHELL = "/";
/** Hosts may add a deployment id to asset addresses; file names already contain a hash. */
const ANY_QUERY = { ignoreSearch: true };
const EXTRAS = ["/manifest.webmanifest", "/icons/icon.svg", "/icons/icon-192.png"];

self.addEventListener("install", (event) => {
  event.waitUntil(
    (async () => {
      const cache = await caches.open(CACHE);
      await cache.addAll(EXTRAS);
      await keepShell(await fetch(SHELL, { cache: "reload" }));
      await self.skipWaiting();
    })(),
  );
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    (async () => {
      for (const name of await caches.keys()) if (name !== CACHE) await caches.delete(name);
      await self.clients.claim();
    })(),
  );
});

self.addEventListener("fetch", (event) => {
  const { request } = event;
  const url = new URL(request.url);
  if (request.method !== "GET" || url.origin !== self.location.origin) return;

  if (request.mode === "navigate") event.respondWith(openPage(event));
  else if (url.pathname.startsWith("/_next/static/") || url.pathname.startsWith("/icons/")) event.respondWith(cacheFirst(request));
  else if (url.pathname === "/manifest.webmanifest") event.respondWith(fetch(request).catch(() => caches.match(request)));
});

/** Fresh page when online, the kept one when offline or when the network is very slow. */
async function openPage(event) {
  const kept = await caches.match(SHELL);
  const fresh = fetch(event.request).then((response) => {
    if (response.ok && response.type === "basic" && !response.redirected) event.waitUntil(keepShell(response.clone()));
    return response;
  });
  if (!kept) return fresh;
  const slow = new Promise((resolve) => setTimeout(() => resolve(kept), 4000));
  return Promise.race([fresh.catch(() => kept), slow]);
}

/**
 * Stores the page only after every script, style and font it needs is stored, so a deploy
 * or a dropped connection can never leave a half-cached version behind.
 */
async function keepShell(response) {
  if (!response.ok) throw new Error(`App shell returned ${response.status}`);
  const cache = await caches.open(CACHE);
  const wanted = new Set(assetsIn(await response.clone().text()));
  await Promise.all([...wanted].map(async (path) => {
    const asset = await keepAsset(cache, path);
    if (!path.endsWith(".css")) return;
    const fonts = assetsIn(await asset.text(), path);
    for (const font of fonts) wanted.add(font);
    await Promise.all(fonts.map((font) => keepAsset(cache, font)));
  }));
  await cache.put(SHELL, response);
  for (const old of await cache.keys()) {
    const { pathname } = new URL(old.url);
    if (pathname.startsWith("/_next/static/") && !wanted.has(pathname)) await cache.delete(old);
  }
}

async function keepAsset(cache, path) {
  const kept = await cache.match(path, ANY_QUERY);
  if (kept) return kept;
  const response = await fetch(path);
  if (!response.ok) throw new Error(`${path} returned ${response.status}`);
  await cache.put(path, response.clone());
  return response;
}

function assetsIn(text, base) {
  if (base) {
    return [...text.matchAll(/url\(["']?([^"')]+\.woff2)["']?\)/g)].map((m) => new URL(m[1], new URL(base, self.location.origin)).pathname);
  }
  return [...text.matchAll(/(?:\/_next\/)?static\/[\w\-./~%]+?\.(?:js|css|woff2)/g)].map((m) => (m[0].startsWith("/") ? m[0] : `/_next/${m[0]}`));
}

async function cacheFirst(request) {
  const kept = await caches.match(request, ANY_QUERY);
  if (kept) return kept;
  const response = await fetch(request);
  if (response.ok) (await caches.open(CACHE)).put(request, response.clone());
  return response;
}

self.addEventListener("notificationclick", (event) => {
  event.notification.close();
  event.waitUntil(
    (async () => {
      const [open] = await self.clients.matchAll({ type: "window" });
      return open ? open.focus() : self.clients.openWindow("/focus");
    })(),
  );
});
