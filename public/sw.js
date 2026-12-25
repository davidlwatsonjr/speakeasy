/* A new, complete cache is populated before the updated service worker activates.
   These two declarations are replaced with the build's complete local file list. */
const CACHE_REVISION = 'DEV';
const PRECACHE_URLS = [];
const APP_RELEASE = null;
const CACHE_PREFIX = 'speakeasy-offline-';
const CACHE_NAME = CACHE_PREFIX + CACHE_REVISION;
const FALLBACK_PAGE = '/index.html';

self.addEventListener('install', event => {
  event.waitUntil((async () => {
    const cache = await caches.open(CACHE_NAME);
    // If even one required file is missing, installation fails and the previous
    // working service worker remains in control instead of leaving a partial app.
    // Fetch this revision's HTML and assets past the browser HTTP cache.
    const requests = PRECACHE_URLS.map(path => new Request(new URL(path, self.location.origin), {cache: 'reload'}));
    await cache.addAll(requests);
    await self.skipWaiting();
  })());
});

self.addEventListener('activate', event => {
  event.waitUntil((async () => {
    const names = await caches.keys();
    await Promise.all(names
      .filter(name => (name.startsWith(CACHE_PREFIX) || name.startsWith('speakeasy-app-')) && name !== CACHE_NAME)
      .map(name => caches.delete(name)));
    await self.clients.claim();
  })());
});

self.addEventListener('message', event => {
  if (event.data?.type === 'APP_RELEASE') event.ports[0]?.postMessage(APP_RELEASE);
});

self.addEventListener('fetch', event => {
  const request = event.request;
  if (request.method !== 'GET' || new URL(request.url).origin !== self.location.origin) return;
  if (new URL(request.url).pathname === '/version.json') return;

  if (request.mode === 'navigate') {
    // Each published HTML page has its own cache entry. Never overwrite the
    // app shell with a guide or a newer build's HTML; the service worker
    // update installs a coherent revision of the entire site.
    const path = new URL(request.url).pathname;
    const key = path === '/' ? FALLBACK_PAGE : path === '/privacy/' ? '/privacy/index.html' : path;
    event.respondWith((async () => {
      const cache = await caches.open(CACHE_NAME);
      const cached = await cache.match(key);
      if (cached) return cached;
      try { return await fetch(request); }
      catch { return new Response('This page is not available offline.', {status: 503}); }
    })());
    return;
  }

  // All Vite bundles, local fonts, manifest, icons and ASL diagrams are precached.
  // Same-origin assets loaded later are cached after the first successful fetch.
  event.respondWith((async () => {
    const cached = await caches.match(request);
    if (cached) return cached;
    try {
      const response = await fetch(request);
      if (response.ok) {
        const copy = response.clone();
        event.waitUntil(caches.open(CACHE_NAME)
          .then(cache => cache.put(request, copy)).catch(() => {}));
      }
      return response;
    } catch {
      return Response.error();
    }
  })());
});
