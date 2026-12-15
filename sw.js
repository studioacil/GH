/* GH — service worker : cache « app shell » en cache-first pour fonctionner hors-ligne.
   Incrémenter CACHE à chaque déploiement (les anciens caches sont purgés au activate). */
const CACHE = 'gh-shell-v9'; // v9 : analyse d'offre Uber (OCR + partage Android)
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
      .then((keys) => Promise.all(keys.filter((k) => k !== CACHE && k !== SHARE_CACHE).map((k) => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

// Android : capture d'écran de l'offre Uber → Partager → GH (share_target du manifest).
// On range l'image dans un cache dédié puis on ouvre l'appli sur ./?offre=1, qui l'analyse.
const SHARE_CACHE = 'gh-share';
self.addEventListener('fetch', (e) => {
  const url = new URL(e.request.url);
  if (e.request.method !== 'POST' || !url.pathname.endsWith('/share-target')) return;
  e.respondWith((async () => {
    try {
      const form = await e.request.formData();
      const f = form.get('image');
      if (f && typeof f !== 'string') {
        const c = await caches.open(SHARE_CACHE);
        await c.put(new URL('shared-offer', self.registration.scope).href,
          new Response(f, { headers: { 'Content-Type': f.type || 'image/png' } }));
      }
    } catch (err) { /* l'appli s'ouvrira quand même et dira qu'il n'y a pas d'image */ }
    return Response.redirect(new URL('./?offre=1', self.registration.scope).href, 303);
  })());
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
