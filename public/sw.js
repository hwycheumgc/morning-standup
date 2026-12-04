// Offline-first service worker for the client-only Morning Standup PWA.
//
// The app shell is served cache-first with a background revalidation, so a
// launch from a desktop icon or a phone home screen is instant and works with
// no network and no server, including after sleep, lock or a reboot.

const CACHE = 'morning-standup-v2-1';
const SHELL = [
  './',
  './index.html',
  './styles.css',
  './app.js',
  './db.js',
  './demo.js',
  './comic-engine.js',
  './comic-deck.js',
  './ics.js',
  './manifest.webmanifest',
  './icons/icon-192.png',
  './icons/icon-512.png',
  './icons/apple-touch-icon.png',
];

const SCOPE_URL = new URL('./', self.location).toString();
const INDEX_URL = new URL('./index.html', self.location).toString();
const SHELL_URLS = new Set([
  ...SHELL.map((path) => new URL(path, self.location).toString()),
  INDEX_URL,
  SCOPE_URL,
]);

self.addEventListener('install', (event) => {
  event.waitUntil(
    (async () => {
      const cache = await caches.open(CACHE);
      // Cache each asset independently: one host-specific failure must never
      // block the offline shell from installing.
      await Promise.all(SHELL.map((url) => cache.add(url).catch(() => null)));
      await self.skipWaiting();
    })()
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    (async () => {
      const keys = await caches.keys();
      await Promise.all(keys.filter((key) => key !== CACHE).map((key) => caches.delete(key)));
      await self.clients.claim();
    })()
  );
});

self.addEventListener('message', (event) => {
  const data = event.data || {};
  if (data.type === 'cache-strip' && typeof data.date === 'string' && data.strip) {
    event.waitUntil(
      (async () => {
        try {
          const cache = await caches.open(CACHE);
          await cache.put(
            './strip-latest',
            new Response(JSON.stringify({ strip: data.strip, themes: [] }), {
              headers: { 'content-type': 'application/json' },
            })
          );
        } catch {
          // Caching is a bonus; the page keeps its own copy.
        }
      })()
    );
    return;
  }

  if (data.type === 'cache-schedule' && data.schedule) {
    event.waitUntil(
      (async () => {
        try {
          const cache = await caches.open(CACHE);
          await cache.put(
            './schedule-latest',
            new Response(JSON.stringify(data.schedule), {
              headers: { 'content-type': 'application/json' },
            })
          );
        } catch {
          // A failed cache write must never break the page.
        }
      })()
    );
  }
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
      await self.clients.openWindow(`${SCOPE_URL}${query ? `?${query}` : ''}`);
    })()
  );
});

async function revalidate(request) {
  try {
    const cache = await caches.open(CACHE);
    const response = await fetch(request, { cache: 'no-cache' });
    if (response && response.ok) await cache.put(request, response.clone());
  } catch {
    // Offline: the cached copy already answered.
  }
}

async function handleNavigation(request) {
  const cache = await caches.open(CACHE);
  const cached =
    (await cache.match(request, { ignoreSearch: true })) ||
    (await cache.match(INDEX_URL)) ||
    (await cache.match(SCOPE_URL));
  void revalidate(request);
  if (cached) return cached;
  try {
    return await fetch(request);
  } catch {
    return new Response('Offline. Open the app once while online to install it.', {
      status: 503,
      headers: { 'content-type': 'text/plain; charset=utf-8' },
    });
  }
}

async function staleWhileRevalidate(request) {
  const cache = await caches.open(CACHE);
  const cached = await cache.match(request, { ignoreSearch: true });
  const network = fetch(request)
    .then((response) => {
      if (response && response.ok) cache.put(request, response.clone());
      return response;
    })
    .catch(() => null);
  if (cached) return cached;
  const response = await network;
  if (response) return response;
  return new Response('Offline', {
    status: 504,
    headers: { 'content-type': 'text/plain; charset=utf-8' },
  });
}

self.addEventListener('fetch', (event) => {
  const { request } = event;
  if (request.method !== 'GET') return;

  let url;
  try {
    url = new URL(request.url);
  } catch {
    return;
  }
  if (url.origin !== self.location.origin) return;

  if (request.mode === 'navigate') {
    event.respondWith(handleNavigation(request));
    return;
  }

  // Everything the app owns is served from the cache immediately, then
  // refreshed in the background for the next launch.
  if (SHELL_URLS.has(url.toString()) || url.pathname.endsWith('/manifest.webmanifest')) {
    event.respondWith(staleWhileRevalidate(request));
    return;
  }

  event.respondWith(staleWhileRevalidate(request));
});
