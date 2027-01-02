// =============================================================================
// sw.js — Service Worker for RC Plan Pro (PWA Offline Cache)
// =============================================================================
const CACHE_NAME = 'rc-plan-pro-v11.27.1';
const PRECACHE_ASSETS = [
  './',
  './index.html',
  './core/rc-design.js',
  './core/deepseek-ai.js',
  './core/shop-drawing.js',
  './core/column-head-plan.js',
  './core/column-detail-sheet.js',
  './core/stair-ep430.js',
  './core/stair-wsd-hca.js',
  './core/stair-design.js',
  './core/bbs-schedule-sheets.js',
  './core/roof-steel.js',
  './core/roof-steel-calc.js',
  './core/cad-ux-enhancements.js',
  './core/dxf-underlay.js',
  './core/bim-inspector.js',
  './render/svg-sheet.js',
  './render/roof-plan-2d.js',
  './render/footing-rebar.js?v=11.27.1',
  './render/rebar-3d.js?v=11.27.1',
  './manifest.json',
  './icons/icon.svg',
  './icons/icon-192.png',
  './icons/icon-512.png'
];

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(CACHE_NAME)
      .then((cache) => cache.addAll(PRECACHE_ASSETS))
      .then(() => self.skipWaiting())
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(
        keys
          .filter((key) => key !== CACHE_NAME)
          .map((key) => caches.delete(key))
      ))
      .then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', (event) => {
  const req = event.request;
  if (req.method !== 'GET') return;

  const url = new URL(req.url);
  if (url.protocol !== 'http:' && url.protocol !== 'https:') return;

  // Same-origin app assets: Network-First (no-cache HTTP revalidation) with Cache Fallback
  if (url.origin === self.location.origin) {
    event.respondWith(
      fetch(req, { cache: 'no-cache' })
        .then((networkRes) => {
          if (networkRes && networkRes.ok) {
            const copy = networkRes.clone();
            caches.open(CACHE_NAME).then((cache) => cache.put(req, copy));
          }
          return networkRes;
        })
        .catch(() => caches.match(req).then((cached) => {
          if (cached) return cached;
          if (req.mode === 'navigate') return caches.match('./index.html');
          return new Response('Offline', { status: 503, statusText: 'Offline' });
        }))
    );
    return;
  }

  // External CDN (Tailwind CDN & Three.js r128): Network-First + Cache copy for offline repeat visits
  if (url.hostname === 'cdn.tailwindcss.com' || url.hostname === 'cdn.jsdelivr.net') {
    event.respondWith(
      fetch(req)
        .then((networkRes) => {
          if (networkRes && (networkRes.ok || networkRes.type === 'opaque')) {
            const copy = networkRes.clone();
            caches.open(CACHE_NAME).then((cache) => cache.put(req, copy));
          }
          return networkRes;
        })
        .catch(() => caches.match(req))
    );
  }
});
