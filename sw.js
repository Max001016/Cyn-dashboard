/* Lets the dashboard open with no internet.
   Pages and scripts: newest version when online, saved copy when offline.
   Images: saved copy first. If you replace an image but keep its name, bump VERSION. */
const PREFIX = 'cyn-dashboard-';
const VERSION = 'v4';
const CACHE = PREFIX + VERSION;
const SHELL = ['./', 'index.html', 'styles.css', 'js/brain.js', 'js/data.js', 'js/catalog.js', 'js/commands.js', 'js/timer.js', 'js/persona.js', 'js/device-ai.js', 'js/ai.js', 'js/app.js', 'js/mascot.js', 'js/boot.js'];
const NETWORK_WAIT_MS = 4000;

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(CACHE)
      .then((cache) => cache.addAll(SHELL.map((url) => new Request(url, { cache: 'reload' }))))
      .then(() => self.skipWaiting())
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(keys.filter((k) => k.startsWith(PREFIX) && k !== CACHE).map((k) => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

/* The page sends the images it uses, so the list lives in one place (index.html). */
self.addEventListener('message', (event) => {
  if (event.data?.type !== 'save-images') return;
  event.waitUntil(saveImages(event.data.urls));
});

async function saveImages(urls) {
  const cache = await caches.open(CACHE);
  for (const url of urls) {
    if (await cache.match(url)) continue;
    try { await cache.add(url); } catch (_) { /* one missing image must not stop the rest */ }
  }
}

async function networkFirst(request) {
  const cache = await caches.open(CACHE);
  const fromNetwork = fetch(request).then((res) => {
    if (res.ok) cache.put(request, res.clone());
    return res;
  });
  const saved = await cache.match(request, { ignoreSearch: true });
  if (!saved) return fromNetwork;
  const tooSlow = new Promise((resolve) => setTimeout(() => resolve(saved), NETWORK_WAIT_MS));
  return Promise.race([fromNetwork.catch(() => saved), tooSlow]);
}

/* The on-device AI engine: 17 MB and never edited, so the saved copy always wins.
   js/device-ai.js saves it in its own cache when the person downloads the AI. */
async function engineFirst(request) {
  return await caches.match(request.url) || fetch(request);
}

async function cacheFirst(request) {
  const cache = await caches.open(CACHE);
  const saved = await cache.match(request);
  if (saved) return saved;
  const res = await fetch(request);
  if (res.ok) cache.put(request, res.clone());
  return res;
}

self.addEventListener('fetch', (event) => {
  const { request } = event;
  if (request.method !== 'GET' || new URL(request.url).origin !== self.location.origin) return;
  if (new URL(request.url).pathname.includes('/vendor/')) { event.respondWith(engineFirst(request)); return; }
  event.respondWith(request.destination === 'image' ? cacheFirst(request) : networkFirst(request));
});
