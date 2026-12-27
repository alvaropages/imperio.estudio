const CACHE_NAME = 'imperio-barber-v1';
const PRECACHE_URLS = [
  '/admin',
  '/admin/index.html',
  '/admin/estilo.css',
  '/admin/datos/datos.js',
  '/admin/app.js',
  '/admin/imagenes/logo.png',
  '/admin/manifest.json'
];

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(CACHE_NAME)
      .then((cache) => cache.addAll(PRECACHE_URLS))
  );
});

self.addEventListener('activate', (event) => {
  const currentCachename = CACHE_NAME;
  event.waitUntil(
    caches.keys().then((cacheNames) => {
      return cacheNames.map((name) => {
        if (name !== currentCachename) {
          return caches.delete(name);
        }
      });
    })
  );
});

self.addEventListener('fetch', (event) => {
  if (event.request.method !== 'GET') return;
  
  event.respondWith(
    caches.match(event.request).then((cachedResponse) => {
      if (cachedResponse) {
        return cachedResponse;
      }
      return fetch(event.request).then((networkResponse) => {
        // Don't cache non-GET requests or non-200 responses
        if (!networkResponse || networkResponse.status !== 200 || networkResponse.type !== 'basic') {
          return networkResponse;
        }
        // Clone the response
        const responseToCache = networkResponse.clone();
        caches.open(CACHE_NAME).then((cache) => {
          cache.put(event.request, responseToCache);
        });
        return networkResponse;
      });
    })
  );
});