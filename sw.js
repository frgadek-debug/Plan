// Service worker aplikacji Plan: cache offline. Wersję i listę plików uzupełnia
// `node tools/bump-version.mjs` – uruchom go po każdej zmianie plików aplikacji.
/* BEGIN GENERATED */
const VERSION = 'plan2-f2da2445';
const PRECACHE = [
  './',
  'css/app.css',
  'data/python-path.js',
  'icons/apple-touch-icon.png',
  'icons/favicon-32.png',
  'icons/icon-192.png',
  'icons/icon-512.png',
  'icons/icon-maskable-512.png',
  'index.html',
  'js/app.js',
  'js/blocks.js',
  'js/dates.js',
  'js/dom.js',
  'js/goalform.js',
  'js/lessons.js',
  'js/model.js',
  'js/scheduler.js',
  'js/screens/banner.js',
  'js/screens/day.js',
  'js/screens/goals.js',
  'js/screens/paths.js',
  'js/screens/settings.js',
  'js/screens/week.js',
  'js/store.js',
  'js/ui.js',
  'js/version.js',
  'js/widgets.js',
  'manifest.webmanifest',
];
/* END GENERATED */

const PREFIX = 'plan2-';
const LEGACY_CACHES = ['plan-v7']; // cache starej aplikacji „Plan obowiązków”

self.addEventListener('install', (event) => {
  event.waitUntil((async () => {
    const cache = await caches.open(VERSION);
    // cache: 'reload' – omijamy cache HTTP GitHub Pages, żeby nowa wersja była naprawdę nowa
    await Promise.all(PRECACHE.map((url) => cache.add(new Request(url, { cache: 'reload' }))));
    await self.skipWaiting();
  })());
});

self.addEventListener('activate', (event) => {
  event.waitUntil((async () => {
    const keys = await caches.keys();
    await Promise.all(keys
      .filter((k) => (k.startsWith(PREFIX) && k !== VERSION) || LEGACY_CACHES.includes(k))
      .map((k) => caches.delete(k)));
    await self.clients.claim();
  })());
});

self.addEventListener('fetch', (event) => {
  const req = event.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  if (url.origin !== self.location.origin) return;
  event.respondWith((async () => {
    const cache = await caches.open(VERSION);
    const nav = req.mode === 'navigate';
    const hit = await cache.match(req, { ignoreSearch: nav });
    if (hit) return hit;
    try {
      const res = await fetch(req);
      if (res && res.ok && res.type === 'basic') cache.put(req, res.clone());
      return res;
    } catch (err) {
      if (nav) {
        const shell = await cache.match('./index.html');
        if (shell) return shell;
      }
      throw err;
    }
  })());
});
