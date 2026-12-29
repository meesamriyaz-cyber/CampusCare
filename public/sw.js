/* CampusCare Offline App Shell Service Worker
 * Precache manifest (__PRECACHE_ASSETS__) and build version (__CACHE_VERSION__)
 * are injected automatically at build time by vite.config.js.
 *
 * Strict guarantees:
 * - Never intercepts or caches /api/* or /ws/* requests (live/offline data flows
 *   exclusively through CampusCare's scoped IndexedDB store & FIFO outbox).
 * - Only caches same-origin GET static shell assets and Google Fonts.
 * - Falls back to cached index.html for SPA navigation routes (e.g. /school-slug).
 */

const CACHE_VERSION = '__CACHE_VERSION__';
const SHELL_CACHE = `campuscare-shell-${CACHE_VERSION}`;
const FONT_CACHE = 'campuscare-fonts-v1';
const PRECACHE_ASSETS = ['/', '/index.html', '/cutting-edge-logo.png', '/manifest.webmanifest'];
const INJECTED_ASSETS = /*__PRECACHE_ASSETS__*/ [];

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(SHELL_CACHE).then(async (cache) => {
      const uniqueAssets = Array.from(new Set([...PRECACHE_ASSETS, ...INJECTED_ASSETS]));
      await Promise.allSettled(
        uniqueAssets.map((url) =>
          cache.add(new Request(url, { cache: 'reload' })).catch(() => undefined)
        )
      );
      await self.skipWaiting();
    })
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) =>
        Promise.all(
          keys
            .filter(
              (key) =>
                key.startsWith('campuscare-shell-') && key !== SHELL_CACHE
            )
            .map((key) => caches.delete(key))
        )
      )
      .then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', (event) => {
  const { request } = event;
  if (!request || request.method !== 'GET') return;

  let url;
  try {
    url = new URL(request.url);
  } catch {
    return;
  }

  // Never intercept API, WebSocket, or non-http(s) traffic
  if (url.protocol !== 'http:' && url.protocol !== 'https:') return;
  if (url.pathname.startsWith('/api/') || url.pathname === '/api') return;
  if (url.pathname.startsWith('/ws/')) return;

  // Cache-first for Google Fonts so typography and Material icons work offline
  if (
    url.origin === 'https://fonts.googleapis.com' ||
    url.origin === 'https://fonts.gstatic.com'
  ) {
    event.respondWith(
      caches.open(FONT_CACHE).then(async (cache) => {
        const cached = await cache.match(request);
        if (cached) return cached;
        try {
          const response = await fetch(request);
          if (response && (response.ok || response.type === 'opaque')) {
            cache.put(request, response.clone()).catch(() => undefined);
          }
          return response;
        } catch {
          return cached || Response.error();
        }
      })
    );
    return;
  }

  // Only handle same-origin static shell requests
  if (url.origin !== self.location.origin) return;

  // SPA navigation requests: network-first, fallback to cached index.html offline
  if (request.mode === 'navigate') {
    event.respondWith(
      fetch(request)
        .then((response) => {
          if (response && response.ok) {
            const copy = response.clone();
            caches.open(SHELL_CACHE).then((cache) => {
              cache.put('/index.html', copy).catch(() => undefined);
            });
          }
          return response;
        })
        .catch(async () => {
          const cache = await caches.open(SHELL_CACHE);
          return (
            (await cache.match('/index.html')) ||
            (await cache.match('/')) ||
            Response.error()
          );
        })
    );
    return;
  }

  // Static JS/CSS/images/fonts: stale-while-revalidate from shell cache
  event.respondWith(
    caches.open(SHELL_CACHE).then(async (cache) => {
      const cached = await cache.match(request);
      const networkFetch = fetch(request)
        .then((response) => {
          if (response && response.ok) {
            cache.put(request, response.clone()).catch(() => undefined);
          }
          return response;
        })
        .catch(() => null);

      if (cached) {
        event.waitUntil(networkFetch);
        return cached;
      }
      const fresh = await networkFetch;
      return fresh || Response.error();
    })
  );
});
