// Keeps the site working offline once it has been opened.
// When you change any file, raise the version number so visitors get the new copy.
const VERSION = 'lf-v8';
const FILES = ['./', 'index.html', 'generator.html', 'indicators.html', 'privacy.html', 'how-to-write-a-logframe.html', 'theory-of-change.html',
  'assets/site.css', 'assets/common.js', 'assets/generator.js', 'assets/project.js', 'assets/store.js', 'assets/toc.js', 'assets/vendor/xlsx.full.min.js', 'data/indicators.json',
  'assets/icon-192.png', 'assets/icon-512.png', 'manifest.webmanifest'];

self.addEventListener('install', e => {
  e.waitUntil(caches.open(VERSION).then(c => c.addAll(FILES)).then(() => self.skipWaiting()));
});
self.addEventListener('activate', e => {
  e.waitUntil(caches.keys().then(keys => Promise.all(keys.filter(k => k !== VERSION).map(k => caches.delete(k)))).then(() => self.clients.claim()));
});
// Network first, so visitors always get the latest version when online; cache when offline.
self.addEventListener('fetch', e => {
  if (e.request.method !== 'GET' || new URL(e.request.url).origin !== location.origin) return;
  e.respondWith(fetch(e.request).then(r => {
    const copy = r.clone(); caches.open(VERSION).then(c => c.put(e.request, copy)); return r;
  }).catch(() => caches.match(e.request)));
});
