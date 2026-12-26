/* Keeps the game on the phone so it opens instantly and without a connection. Filled in by vite.config.ts on every build. */
const CACHE = 'game-__VERSION__', FILES = __FILES__;
self.addEventListener('install', (e) => e.waitUntil(caches.open(CACHE).then((c) => c.addAll(FILES))));
// The new version takes over once every window of the old one is closed, so a running battle never loses its files.
self.addEventListener('activate', (e) => e.waitUntil(caches.keys().then((ks) => Promise.all(ks.filter((k) => k.startsWith('game-') && k !== CACHE).map((k) => caches.delete(k)))).then(() => self.clients.claim())));
const late = (ms) => new Promise((_, no) => setTimeout(no, ms));
self.addEventListener('fetch', (e) => {
  const url = new URL(e.request.url); if (e.request.method !== 'GET' || url.origin !== location.origin || url.pathname.endsWith('/healthz')) return;
  // Opening the game: the newest page when there is a connection, the saved one otherwise.
  if (e.request.mode === 'navigate') { e.respondWith(Promise.race([fetch(e.request), late(3500)]).then((r) => { if (!r.ok) throw r; return r; }).catch(async () => (await caches.match('./', { cacheName: CACHE })) || fetch(e.request))); return; }
  e.respondWith(caches.match(e.request, { ignoreSearch: true }).then((r) => r || fetch(e.request)));
});
