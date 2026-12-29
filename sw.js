/* 有網路就拿最新版，沒網路就用上次存下來的 */
const C = 'crazy-bus-v10', F = ['./', 'index.html', 'style.css', 'rules.js', 'waits.js', 'achievements.js', 'engine.js', 'levels.js', 'game.js', 'manifest.json', 'icons/icon-192.png'];
self.addEventListener('install', e => e.waitUntil(caches.open(C).then(c => c.addAll(F)).then(() => self.skipWaiting())));
self.addEventListener('activate', e => e.waitUntil(self.clients.claim()));
self.addEventListener('fetch', e => {
  if (e.request.method !== 'GET' || new URL(e.request.url).origin !== location.origin) return;
  e.respondWith(fetch(e.request).then(r => { if (r.ok) { const k = r.clone(); caches.open(C).then(c => c.put(e.request, k)); } return r; })
    .catch(() => caches.match(e.request, { ignoreSearch: true })));
});
