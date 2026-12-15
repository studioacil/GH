/* GH — service worker : cache « app shell » en cache-first pour fonctionner hors-ligne.
   Incrémenter CACHE à chaque déploiement (les anciens caches sont purgés au activate). */
const CACHE = 'gh-shell-v8'; // v8 : sons réparés, reprise du chrono, sauvegarde/restauration
const SHELL = [
  './',
  './index.html',
  './style.css',
  './app.js',
  './manifest.webmanifest',
  './icons/favicon.svg',
  './icons/icon-192.png',
  './icons/icon-512.png',
  './icons/icon-512-maskable.png',
  './icons/apple-touch-icon.png',
  './sons/son-start.mp3',
  './sons/son-phase.m4a',
  './sons/son-double.mp3',
  './sons/son-etoile.mp3',
  './sons/son-verte.mp3',
  './sons/son-rouge.mp3',
  './sons/son-noire.mp3',
  './sons/son-stop.mp3',
];

self.addEventListener('install', (e) => {
  e.waitUntil(
    caches.open(CACHE)
      // fichier par fichier : un gros fichier qui échoue ne doit pas faire échouer TOUT l'install
      .then((c) => Promise.allSettled(SHELL.map((u) => c.add(u))))
      .then(() => self.skipWaiting())
  );
});

self.addEventListener('activate', (e) => {
  e.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(keys.filter((k) => k !== CACHE).map((k) => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', (e) => {
  const url = new URL(e.request.url);
  if (e.request.method !== 'GET') return;
  if (url.origin !== location.origin) return; // jamais de cache cross-origin
  // Network-first pour le code (html/js/css) : la PWA se met à jour toute seule
  // dès le déploiement (Pages), le cache ne sert que hors-ligne.
  const isCode = e.request.mode === 'navigate' || e.request.destination === 'document' ||
    e.request.destination === 'script' || e.request.destination === 'style';
  if (isCode) {
    e.respondWith(
      fetch(e.request).then((res) => {
        if (res && res.ok) { const copy = res.clone(); caches.open(CACHE).then((c) => c.put(e.request, copy)); }
        return res;
      }).catch(() => caches.match(e.request).then((hit) => hit || caches.match('./index.html')))
    );
    return;
  }
  // Cache-first pour le lourd et statique (sons, icons, images)
  e.respondWith(
    caches.match(e.request, { ignoreSearch: true }).then((hit) => {
      if (hit) return hit;
      return fetch(e.request).then((res) => {
        if (res && res.ok) {
          const copy = res.clone();
          caches.open(CACHE).then((c) => c.put(e.request, copy));
        }
        return res;
      }).catch(() => Response.error());
    })
  );
});
