const CACHE_NAME = 'bonte-delivery-v13';
const ASSETS = [
  './',
  './index.html',
  './manifest.json',
  'https://fonts.googleapis.com/css2?family=DM+Sans:wght@400;500;600;700&family=DM+Serif+Display&display=swap',
  'https://cdnjs.cloudflare.com/ajax/libs/react/18.2.0/umd/react.production.min.js',
  'https://cdnjs.cloudflare.com/ajax/libs/react-dom/18.2.0/umd/react-dom.production.min.js',
  'https://cdnjs.cloudflare.com/ajax/libs/babel-standalone/7.23.9/babel.min.js',
  'https://cdnjs.cloudflare.com/ajax/libs/exceljs/4.4.0/exceljs.min.js',
];

// Skip the browser's own short-term cache, so an update never installs an old page.
const fresh = url => url.startsWith('http') ? url : new Request(url, { cache: 'reload' });

self.addEventListener('install', event => {
  event.waitUntil(
    caches.open(CACHE_NAME).then(cache => cache.addAll(ASSETS.map(fresh)))
  );
  self.skipWaiting();
});

self.addEventListener('activate', event => {
  event.waitUntil((async () => {
    const keys = await caches.keys();
    // Versions 1-12 could stay stuck on an old page, so reload those once.
    const wasStuck = keys.some(k => /^bonte-delivery-v([1-9]|1[0-2])$/.test(k));
    await Promise.all(keys.filter(k => k.startsWith('bonte-delivery-') && k !== CACHE_NAME).map(k => caches.delete(k)));
    await self.clients.claim();
    if (wasStuck) {
      const windows = await self.clients.matchAll({ type: 'window' });
      windows.forEach(w => { if (w.navigate) w.navigate(w.url).catch(() => {}); });
    }
  })());
});

// The app page: newest version when there's signal, saved copy when there isn't
// (or when the signal is too weak to answer within 3 seconds).
async function openPage(event) {
  const cache = await caches.open(CACHE_NAME);
  const saved = await cache.match('./index.html');
  const network = fetch(event.request.url, { cache: 'no-store' }).then(async response => {
    if (response.ok) await cache.put('./index.html', response.clone());
    return response;
  });
  event.waitUntil(network.catch(() => {}));
  if (!saved) return network;
  const timeout = new Promise(resolve => setTimeout(() => resolve(saved), 3000));
  return Promise.race([network.then(r => r.ok ? r : saved).catch(() => saved), timeout]);
}

self.addEventListener('fetch', event => {
  if (event.request.method !== 'GET') return;
  if (event.request.mode === 'navigate') { event.respondWith(openPage(event)); return; }
  event.respondWith(
    caches.match(event.request).then(cached => {
      return cached || fetch(event.request).then(response => {
        if (response.ok) {
          const clone = response.clone();
          caches.open(CACHE_NAME).then(cache => cache.put(event.request, clone));
        }
        return response;
      });
    })
  );
});
