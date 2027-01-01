const CACHE_PREFIXES = ['veyra-chess-', 'checkmate-arena-'];
const CACHE_NAME = 'veyra-chess-shell-v0.28.1';
const MAX_CACHE_ENTRIES = 100;
const MAX_CACHEABLE_RESPONSE_BYTES = 8 * 1024 * 1024;
const APP_BASE = new URL('.', self.registration.scope);
const INDEX_URL = new URL('index.html', APP_BASE).href;
const APP_SHELL = ['', 'index.html', 'manifest.webmanifest', 'chess-icon.svg']
  .map((path) => new URL(path, APP_BASE).href);
const APP_SHELL_SET = new Set(APP_SHELL);

async function trimCache(cache) {
  const keys = await cache.keys();
  const removable = keys.filter(request => !APP_SHELL_SET.has(request.url));
  const excess = Math.max(0, keys.length - MAX_CACHE_ENTRIES);
  await Promise.all(removable.slice(0, excess).map(request => cache.delete(request)));
}

function isCacheableAsset(request, response) {
  if (response.type === 'opaque' || !response.ok) return false;
  if (/no-store/i.test(response.headers.get('cache-control') || '')) return false;
  const size = Number(response.headers.get('content-length') || 0);
  if (size > MAX_CACHEABLE_RESPONSE_BYTES) return false;
  const url = new URL(request.url);
  return request.destination === 'script' ||
    request.destination === 'style' ||
    request.destination === 'image' ||
    request.destination === 'font' ||
    request.destination === 'worker' ||
    /\\.(?:js|css|wasm|nnue|svg|png|webp|jpe?g|woff2?|ttf|json|webmanifest)$/i.test(url.pathname);
}

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(CACHE_NAME)
      .then((cache) => cache.addAll(APP_SHELL))
      .then(() => self.skipWaiting()),
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(
        keys
          .filter((key) => CACHE_PREFIXES.some(prefix => key.startsWith(prefix)) && key !== CACHE_NAME)
          .map((key) => caches.delete(key)),
      ))
      .then(() => self.clients.claim()),
  );
});

self.addEventListener('fetch', (event) => {
  const request = event.request;
  if (request.method !== 'GET') return;

  const requestUrl = new URL(request.url);
  if (requestUrl.origin !== self.location.origin) return;
  if (!requestUrl.pathname.startsWith(new URL(self.registration.scope).pathname)) return;

  if (request.mode === 'navigate') {
    event.respondWith((async () => {
      try {
        const response = await fetch(request);
        if (response.ok) {
          const cache = await caches.open(CACHE_NAME);
          await cache.put(INDEX_URL, response.clone());
          await trimCache(cache);
        }
        return response;
      } catch {
        const cachedIndex = await caches.match(INDEX_URL);
        return cachedIndex || new Response('VEYRA CHESS çevrimdışı. Uygulamayı önce çevrimiçiyken açın.', {
          status: 503,
          headers: { 'Content-Type': 'text/plain; charset=utf-8' },
        });
      }
    })());
    return;
  }

  if (!/^(script|style|image|font|worker)$/.test(request.destination) &&
      !/\\.(?:js|css|wasm|nnue|svg|png|webp|jpe?g|woff2?|ttf|json|webmanifest)$/i.test(requestUrl.pathname)) {
    return;
  }

  event.respondWith((async () => {
    const cache = await caches.open(CACHE_NAME);
    const cached = await cache.match(request);
    if (cached) return cached;

    const response = await fetch(request);
    if (isCacheableAsset(request, response)) {
      await cache.put(request, response.clone());
      await trimCache(cache);
    }
    return response;
  })());
});
