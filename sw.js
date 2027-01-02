/* AY Music Visualizer — Minimal Network-First Service Worker (v3.2)
 * Enables Android Chrome installability & fast repeat opens while ALWAYS
 * fetching fresh HTML, runtime, subscription, and auth responses from the network. */
const CACHE_NAME = 'ay-mv-static-v3.5';
const STATIC_ASSETS = [
  '/manifest.webmanifest?v=3.4',
  '/icons/icon-192.png?v=3.4',
  '/icons/icon-512.png?v=3.4',
  '/icons/icon-maskable-512.png?v=3.4'
];

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(CACHE_NAME)
      .then((cache) => cache.addAll(STATIC_ASSETS))
      .then(() => self.skipWaiting())
      .catch(() => self.skipWaiting())
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(keys.filter((k) => k !== CACHE_NAME).map((k) => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', (event) => {
  const req = event.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  // NEVER cache API calls, private paths, or cross-origin requests
  if (url.origin !== self.location.origin) return;
  if (url.pathname.startsWith('/api/') || url.pathname.startsWith('/private_admin') || url.pathname.startsWith('/.well-known/')) {
    return;
  }
  // Always fetch fresh HTML & manifest bypassing HTTP cache so installed PWAs update immediately
  if (req.mode === 'navigate' || url.pathname === '/' || url.pathname.endsWith('.html') || url.pathname === '/manifest.webmanifest') {
    event.respondWith(
      fetch(req, { cache: 'no-store' })
        .then((res) => {
          if (res && res.ok) {
            const copy = res.clone();
            caches.open(CACHE_NAME).then((c) => c.put(url.pathname === '/' ? '/' : req, copy)).catch(() => {});
          }
          return res;
        })
        .catch(() => caches.match(url.pathname === '/' ? '/' : req))
    );
    return;
  }
  // Cache-first for versioned icons
  event.respondWith(
    caches.match(req).then((cached) => cached || fetch(req).then((res) => {
      if (res && res.ok) {
        const copy = res.clone();
        caches.open(CACHE_NAME).then((c) => c.put(req, copy)).catch(() => {});
      }
      return res;
    }))
  );
});
