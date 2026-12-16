// Funzionamento offline: l'app (non i dati) resta disponibile anche senza rete.
const CACHE = 'ta-1.7.0'; // per aggiornare, cambia anche VERSION in js/app.js
const FILES = ['./', 'index.html', 'style.css', 'manifest.webmanifest', 'js/app.js', 'js/store.js', 'js/sync.js', 'js/schema.js', 'js/calc.js', 'js/paste.js', 'js/sec.js', 'js/market.js', 'js/ai.js', 'js/charts.js', 'js/report.js', 'js/export.js', 'js/lock.js', 'js/groups.js', 'js/arfill.js', 'icons/icon.svg'];
self.addEventListener('install', (e) => e.waitUntil(caches.open(CACHE).then((c) => c.addAll(FILES)).then(() => self.skipWaiting())));
self.addEventListener('activate', (e) => e.waitUntil(caches.keys().then((ks) => Promise.all(ks.filter((k) => k !== CACHE).map((k) => caches.delete(k)))).then(() => self.clients.claim())));
self.addEventListener('fetch', (e) => {
  const u = new URL(e.request.url);
  if (e.request.method !== 'GET' || u.origin !== location.origin) return;
  e.respondWith(fetch(e.request.url, { cache: 'no-cache', credentials: 'same-origin' }).then((r) => { if (!r.ok) return r; const c = r.clone(); caches.open(CACHE).then((x) => x.put(e.request, c)); return r; }).catch(() => caches.match(e.request)));
});
