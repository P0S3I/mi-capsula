const C = 'capsula-1';
const FILES = ['./', 'app.css', 'config.js', 'core.js', 'sync.js', 'app.js', 'manifest.webmanifest', 'icons/192.png', 'icons/180.png'];
self.addEventListener('install', (e) => { self.skipWaiting(); e.waitUntil(caches.open(C).then((c) => c.addAll(FILES))); });
self.addEventListener('activate', (e) => e.waitUntil(caches.keys().then((k) => Promise.all(k.filter((x) => x !== C).map((x) => caches.delete(x)))).then(() => self.clients.claim())));
// Con internet usa siempre la versión nueva; sin internet, la guardada. Los datos de la cuenta nunca se guardan aquí.
self.addEventListener('fetch', (e) => {
  const u = new URL(e.request.url), font = /^fonts\.g(oogleapis|static)\.com$/.test(u.hostname);
  if (e.request.method !== 'GET' || (u.origin !== location.origin && !font)) return;
  const put = (r) => { if (r.ok) { const c = r.clone(); caches.open(C).then((x) => x.put(e.request, c)); } return r; };
  e.respondWith(font ? caches.match(e.request).then((m) => m || fetch(e.request).then(put)) : fetch(e.request).then(put).catch(() => caches.match(e.request).then((m) => m || caches.match('./'))));
});
self.addEventListener('push', (e) => {
  let d = {}; try { d = e.data.json(); } catch {}
  e.waitUntil(self.registration.showNotification(d.title || 'Es hora de tu cápsula', { body: d.body || 'Toca para marcarla.', icon: 'icons/192.png', tag: 'dosis' }));
});
self.addEventListener('notificationclick', (e) => {
  e.notification.close();
  e.waitUntil(self.clients.matchAll({ type: 'window' }).then((l) => (l[0] ? l[0].focus() : self.clients.openWindow('./'))));
});
