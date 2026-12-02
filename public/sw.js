// A small, hand-rolled service worker: the app shell installs up front, the
// comic strip is kept for offline reads, and the agenda falls back to the last
// answer it saw.

const CACHE = 'morning-standup-v22';
const SHELL = [
  '/',
  '/styles.css?v=18',
  '/app.js?v=20',
  '/comic-engine.js?v=20',
  '/comic-deck.js',
  '/ics.js',
  '/icons/icon-192.png',
  '/icons/icon-512.png',
  '/icons/apple-touch-icon.png',
];
const STRIP_KEY = '/strip-latest';
const SCHEDULE_KEY = '/schedule-latest';

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches
      .open(CACHE)
      // Cache each shell asset independently so one unavailable file (for
      // example a host-specific manifest) cannot break offline startup.
      .then((cache) => Promise.all(SHELL.map((url) => cache.add(url).catch(() => null))))
      .then(() => self.skipWaiting())
      .catch(() => self.skipWaiting())
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) =>
        Promise.all(keys.filter((key) => key !== CACHE).map((key) => caches.delete(key)))
      )
      .then(() => self.clients.claim())
  );
});

self.addEventListener('message', (event) => {
  const data = event.data || {};
  if (data.type === 'cache-schedule' && data.schedule) {
    event.waitUntil(
      (async () => {
        try {
          const cache = await caches.open(CACHE);
          await cache.put(
            SCHEDULE_KEY,
            new Response(JSON.stringify(data.schedule), {
              headers: { 'content-type': 'application/json' },
            })
          );
        } catch {
          // A failed cache write must never break the page.
        }
      })()
    );
    return;
  }

  if (data.type !== 'cache-strip' || typeof data.date !== 'string' || !data.strip) {
    return;
  }

  event.waitUntil(
    (async () => {
      try {
        const cache = await caches.open(CACHE);
        const payload = JSON.stringify({ strip: data.strip, themes: [] });
        const make = () =>
          new Response(payload, {
            headers: { 'content-type': 'application/json' },
          });
        await cache.put(`/api/strip?date=${encodeURIComponent(data.date)}`, make());
        await cache.put(STRIP_KEY, make());
      } catch {
        // A failed cache write must never break the page.
      }
    })()
  );
});

self.addEventListener('notificationclick', (event) => {
  const data = event.notification.data || {};
  const eventKey = typeof data.eventKey === 'string' ? data.eventKey : '';
  const date = typeof data.date === 'string' ? data.date : '';
  event.notification.close();

  event.waitUntil(
    (async () => {
      const tabs = await self.clients.matchAll({ type: 'window', includeUncontrolled: true });
      for (const tab of tabs) {
        try {
          if (new URL(tab.url).origin !== self.location.origin) continue;
          await tab.focus();
          tab.postMessage({ type: 'open-event', eventKey, date });
          return;
        } catch {
          // Keep looking for another app window.
        }
      }

      const params = new URLSearchParams();
      if (eventKey) params.set('reminder', eventKey);
      if (date) params.set('date', date);
      const query = params.toString();
      await self.clients.openWindow(`/${query ? `?${query}` : ''}`);
    })()
  );
});

async function cacheFirst(request) {
  const cache = await caches.open(CACHE);
  const cached = await cache.match(request);
  if (cached) return cached;

  const response = await fetch(request);
  if (response && response.ok) await cache.put(request, response.clone());
  return response;
}

async function networkFirst(request, fallbackKeys = []) {
  const cache = await caches.open(CACHE);
  try {
    const response = await fetch(request);
    if (response && response.ok) {
      await cache.put(request, response.clone());
      const pathname = new URL(request.url).pathname;
      if (pathname === '/api/strip') {
        await cache.put(STRIP_KEY, response.clone());
      }
      if (pathname === '/api/events') {
        await cache.put(SCHEDULE_KEY, response.clone());
      }
    }
    return response;
  } catch (error) {
    const cached = await cache.match(request);
    if (cached) return cached;
    for (const key of fallbackKeys) {
      const fallback = await cache.match(key);
      if (fallback) return fallback;
    }
    throw error;
  }
}

function offlineJson(message) {
  return new Response(JSON.stringify({ error: message }), {
    status: 503,
    headers: { 'content-type': 'application/json' },
  });
}

self.addEventListener('fetch', (event) => {
  const { request } = event;
  if (request.method !== 'GET') return;

  const url = new URL(request.url);
  if (url.origin !== self.location.origin) return;

  if (url.pathname === '/api/strip') {
    event.respondWith(
      networkFirst(request, [STRIP_KEY]).catch(() =>
        offlineJson('You are offline. The last saved strip will load when you reconnect.')
      )
    );
    return;
  }

  if (url.pathname === '/api/events') {
    event.respondWith(
      networkFirst(request, [SCHEDULE_KEY]).catch(() =>
        offlineJson('You are offline. The last synced schedule will load when you reconnect.')
      )
    );
    return;
  }

  if (url.pathname === '/manifest.webmanifest') {
    event.respondWith(
      networkFirst(request).catch(
        () => new Response('Manifest unavailable offline', { status: 503 })
      )
    );
    return;
  }

  if (url.pathname.startsWith('/api/')) {
    event.respondWith(
      networkFirst(request).catch(() =>
        offlineJson('You are offline. Reconnect to load the agenda.')
      )
    );
    return;
  }

  if (request.mode === 'navigate') {
    event.respondWith(
      networkFirst(request, ['/']).catch(() =>
        caches
          .match('/')
          .then((cached) => cached || new Response('Offline', { status: 503 }))
      )
    );
    return;
  }

  event.respondWith(
    cacheFirst(request).catch(
      () => new Response('Offline', { status: 504, headers: { 'content-type': 'text/plain' } })
    )
  );
});
