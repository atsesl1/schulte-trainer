const CACHE_PREFIX = 'schulte-shell-';
// Increment the version when any cached file changes so installed apps refresh together.
const CACHE_NAME = `${CACHE_PREFIX}v3`;
// Cache the canonical URL because Sites redirects /index.html to /.
const APP_SHELL = self.registration.scope;
const INDEX = new URL('./index.html', APP_SHELL).href;
const ASSETS = new Set([
  './', './styles.css', './app.mjs', './training.mjs', './manifest.webmanifest',
  './icon-192.png', './icon-512.png', './apple-touch-icon.png',
].map((path) => new URL(path, self.registration.scope).href));

self.addEventListener('install', (event) => {
  event.waitUntil((async () => {
    const cache = await caches.open(CACHE_NAME);
    await cache.addAll([...ASSETS].map((url) => new Request(url, { cache: 'reload' })));
  })());
});

self.addEventListener('activate', (event) => {
  event.waitUntil((async () => {
    const keys = await caches.keys();
    await Promise.all(keys.filter((key) => key.startsWith(CACHE_PREFIX) && key !== CACHE_NAME)
      .map((key) => caches.delete(key)));
    await self.clients.claim();
  })());
});

self.addEventListener('fetch', (event) => {
  const { request } = event;
  if (request.method !== 'GET') return;
  const url = new URL(request.url);
  url.search = '';
  const key = request.mode === 'navigate' && url.href === INDEX ? APP_SHELL : url.href;
  if (!ASSETS.has(key)) return;
  event.respondWith((async () => {
    const cache = await caches.open(CACHE_NAME);
    return await cache.match(key) ?? fetch(request);
  })());
});
