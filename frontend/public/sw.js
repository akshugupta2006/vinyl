/* Vinyl Service Worker */
const CACHE_VERSION = 'vinyl-v3';
const AUDIO_CACHE = 'vinyl-audio-v1';

const STATIC_PRECACHE = ['/', '/search', '/library', '/manifest.json'];

// ── Install: precache shell routes ──────────────────────────────────────────
self.addEventListener('install', (event) => {
  event.waitUntil(
    caches
      .open(CACHE_VERSION)
      .then((cache) => cache.addAll(STATIC_PRECACHE))
      .then(() => self.skipWaiting())
  );
});

// ── Activate: purge old caches ───────────────────────────────────────────────
self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) =>
        Promise.all(
          keys
            .filter((k) => k !== CACHE_VERSION && k !== AUDIO_CACHE)
            .map((k) => caches.delete(k))
        )
      )
      .then(() => self.clients.claim())
  );
});

// ── Fetch: routing strategy ───────────────────────────────────────────────────
self.addEventListener('fetch', (event) => {
  const { request } = event;
  const url = new URL(request.url);

  // Skip non-GET and browser extensions
  if (request.method !== 'GET') return;
  if (url.protocol === 'chrome-extension:') return;

  // 1. Backend API calls → network-first, no caching
  if (
    url.hostname === 'localhost' ||
    url.hostname === '127.0.0.1' ||
    url.port === '8000'
  ) {
    event.respondWith(
      fetch(request).catch(() => new Response(JSON.stringify({ error: 'offline' }), {
        status: 503,
        headers: { 'Content-Type': 'application/json' },
      }))
    );
    return;
  }

  // 2. Audio streams from saavncdn → check audio cache first
  if (url.hostname.includes('saavncdn.com') && url.pathname.includes('.mp4')) {
    event.respondWith(
      caches.open(AUDIO_CACHE).then((cache) =>
        cache.match(request).then((cached) => {
          if (cached) return cached;
          return fetch(request);
        })
      )
    );
    return;
  }

  // 3. Everything else → stale-while-revalidate
  event.respondWith(
    caches.open(CACHE_VERSION).then((cache) =>
      cache.match(request).then((cached) => {
        const networkFetch = fetch(request)
          .then((response) => {
            if (response.ok && request.method === 'GET') {
              cache.put(request, response.clone());
            }
            return response;
          })
          .catch(() => cached || new Response('Offline', { status: 503 }));
        return cached || networkFetch;
      })
    )
  );
});

// ── Message: cache audio for offline playback ─────────────────────────────────
self.addEventListener('message', (event) => {
  if (!event.data) return;

  if (event.data.type === 'CACHE_AUDIO') {
    const { url, cacheKey } = event.data;
    caches.open(AUDIO_CACHE).then((cache) => {
      fetch(url)
        .then((response) => {
          if (response.ok) {
            cache.put(cacheKey, response);
            event.source?.postMessage({ type: 'CACHE_AUDIO_DONE', cacheKey });
          }
        })
        .catch((err) => {
          console.error('[SW] Failed to cache audio:', err);
        });
    });
  }

  if (event.data.type === 'DELETE_AUDIO') {
    const { cacheKey } = event.data;
    caches.open(AUDIO_CACHE).then((cache) => cache.delete(cacheKey));
  }
});
