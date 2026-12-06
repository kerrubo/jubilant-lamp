// Keeps the site working offline once it has been opened.
// When you change any file, raise the version number so visitors get the new copy.
const VERSION = 'lf-v20';
const FILES = ['./', 'index.html', 'generator.html', 'indicators.html', 'privacy.html', 'how-to-write-a-logframe.html', 'theory-of-change.html',
  'assets/site.css', 'assets/common.js', 'assets/generator.js', 'assets/project.js', 'assets/store.js', 'assets/toc.js', 'assets/export.js', 'assets/license.js', 'assets/pro.js', 'assets/pricing.js', 'assets/importer.js', 'assets/import-ui.js', 'assets/workplan.js', 'assets/export-kit.js', 'assets/export-workplan.js', 'assets/pirs.js', 'assets/export-pirs.js', 'assets/risks.js', 'assets/export-risks.js', 'assets/ai-extract.js', 'assets/ai-ui.js', 'data/indicators.json',
  'terms.html', 'refund-policy.html', 'assets/fonts/inter-latin-400-normal.woff2', 'assets/fonts/inter-latin-600-normal.woff2',
  'assets/icon-192.png', 'assets/icon-512.png', 'manifest.webmanifest'];

self.addEventListener('install', e => {
  e.waitUntil(caches.open(VERSION).then(c => c.addAll(FILES)).then(() => self.skipWaiting()));
});
self.addEventListener('activate', e => {
  e.waitUntil(caches.keys().then(keys => Promise.all(keys.filter(k => k !== VERSION).map(k => caches.delete(k)))).then(() => self.clients.claim()));
});
// Network first, so visitors always get the latest version when online; cache when offline.
self.addEventListener('fetch', e => {
  const u = new URL(e.request.url);
  // Payment and licence calls must always reach the server, never a saved copy.
  if (e.request.method !== 'GET' || u.origin !== location.origin || u.pathname.startsWith('/api/') || u.pathname === '/pass-success.html') return;
  e.respondWith(fetch(e.request).then(r => {
    if (r.ok) { const copy = r.clone(); caches.open(VERSION).then(c => c.put(e.request, copy)); }
    return r;
  }).catch(() => caches.match(e.request)));
});
