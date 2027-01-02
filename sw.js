/* Lets the dashboard open with no internet.
   Pages and scripts: newest version when online, saved copy when offline.
   Images: saved copy first. If you replace an image but keep its name, bump VERSION. */
const PREFIX = 'cyn-dashboard-';
const VERSION = 'v24';
const CACHE = PREFIX + VERSION;
const SHELL = ['./', 'index.html', 'styles.css', 'camera.css', 'js/brain.js', 'js/data.js', 'js/hud.js', 'js/catalog.js', 'js/commands.js', 'js/systems.js', 'js/systems-hook.js', 'js/filing.js', 'js/timer.js', 'js/persona.js', 'js/moods.js', 'js/devices.js', 'js/device-ai.js', 'js/lookup.js', 'js/ai.js', 'js/solver.js', 'js/download-box.js', 'js/camera.js', 'js/cyn-voice.js', 'js/voice-worker.js', 'js/say.js', 'js/robot-voice.js', 'js/hearing.js', 'js/cyn-hearing.js', 'js/hearing-worker.js', 'js/mic-tap.js', 'js/app.js', 'js/voice.js', 'js/mascot.js', 'js/boot.js'];
const NETWORK_WAIT_MS = 4000;

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(CACHE)
      .then((cache) => cache.addAll(SHELL.map((url) => new Request(url, { cache: 'reload' }))))
      .then(() => self.skipWaiting())
  );
});

/* Older saved copies stay until the new images are saved (see saveImages). Deleting them here
   left her without images or scripts when the internet dropped right after an update. */
self.addEventListener('activate', (event) => event.waitUntil(self.clients.claim()));

/* The page sends the images it uses, so the list lives in one place (index.html). */
self.addEventListener('message', (event) => {
  if (event.data?.type !== 'save-images') return;
  event.waitUntil(saveImages(event.data.urls));
});

async function saveImages(urls) {
  const cache = await caches.open(CACHE);
  let online = true;
  for (const url of urls) {
    if (await cache.match(url)) continue;
    try {
      const res = await fetch(url);
      if (res.ok) await cache.put(url, res);
    } catch (_) { online = false; } /* one failed image must not stop the rest */
  }
  if (online) await deleteOlderCaches();
}

/* Only older ones: a newer version may be installing while this one is still running. */
async function deleteOlderCaches() {
  const number = (name) => Number(name.slice(PREFIX.length + 1));
  const older = (await caches.keys()).filter((k) => k.startsWith(PREFIX + 'v') && number(k) < number(CACHE));
  await Promise.all(older.map((k) => caches.delete(k)));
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

/* Browsers let the on-device AI use several processor cores only on a page sent with these two
   headers. GitHub Pages cannot send them, so they are added here. */
async function withCores(response) {
  const res = await response;
  if (!res.ok || res.redirected || res.type === 'opaque') return res;
  const headers = new Headers(res.headers);
  headers.set('Cross-Origin-Opener-Policy', 'same-origin');
  headers.set('Cross-Origin-Embedder-Policy', 'require-corp');
  return new Response(res.body, { status: res.status, statusText: res.statusText, headers });
}

/* The engines for the on-device AI and her voice and hearing: big and never edited, so a saved copy always wins.
   js/device-ai.js and js/download-box.js save them in their own caches when he downloads those. */
async function engineFirst(request) {
  return await caches.match(request.url) || fetch(request);
}

async function cacheFirst(request) {
  const cache = await caches.open(CACHE);
  const saved = await cache.match(request);
  if (saved) return saved;
  let res;
  try { res = await fetch(request); } catch (error) {
    const older = await caches.match(request); // offline before the new images were saved
    if (older) return older;
    throw error;
  }
  if (res.ok) cache.put(request, res.clone());
  return res;
}

self.addEventListener('fetch', (event) => {
  const { request } = event;
  if (request.method !== 'GET' || new URL(request.url).origin !== self.location.origin) return;
  const engine = new URL(request.url).pathname.includes('/vendor/');
  // A page with the headers above only starts workers that carry them too.
  if (request.destination === 'worker') { event.respondWith(withCores(engine ? engineFirst(request) : networkFirst(request))); return; }
  if (engine) { event.respondWith(engineFirst(request)); return; }
  if (request.mode === 'navigate') { event.respondWith(withCores(networkFirst(request))); return; }
  event.respondWith(request.destination === 'image' ? cacheFirst(request) : networkFirst(request));
});
