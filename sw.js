/* Sonoteca — service worker
   - app shell: cache-first (precache al primo install)
   - navigazione: network-first, fallback alla copia in cache (così gli aggiornamenti arrivano)
   - copertine (Spotify / Apple): stale-while-revalidate, max ~300 voci
   - anteprime audio (p.scdn.co, audio-ssl.itunes.apple.com): MAI in cache (range request)
   Tutti i path sono relativi: funziona sotto /sonoteca/ su GitHub Pages.
   Per forzare l'aggiornamento della shell: incrementare VERSION. */
const VERSION = 'v1';
const SHELL_CACHE = 'sonoteca-shell-' + VERSION;
const IMG_CACHE = 'sonoteca-img-v1';
const IMG_MAX = 300;

const SHELL = [
  './',
  './index.html',
  './manifest.webmanifest',
  './icons/icon.svg',
  './icons/icon-192.png',
  './icons/icon-512.png',
  './icons/icon-maskable-512.png',
  './icons/apple-touch-icon.png'
];

const IMG_HOST = /^(i\.scdn\.co|image-cdn-[a-z0-9-]+\.spotifycdn\.com|([a-z0-9-]+\.)*mzstatic\.com)$/i;
const AUDIO_HOST = /^(p\.scdn\.co|audio-ssl\.itunes\.apple\.com)$/i;

self.addEventListener('install', (e) => {
  e.waitUntil(
    caches.open(SHELL_CACHE)
      // cache:'reload' = bypassa la cache HTTP, prende la versione fresca
      .then((c) => c.addAll(SHELL.map((u) => new Request(u, { cache: 'reload' }))))
      .then(() => self.skipWaiting())
  );
});

self.addEventListener('activate', (e) => {
  e.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(keys
        .filter((k) => k.startsWith('sonoteca-') && k !== SHELL_CACHE && k !== IMG_CACHE)
        .map((k) => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', (e) => {
  const req = e.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);

  // audio: lascia passare alla rete, nessuna intercettazione
  if (AUDIO_HOST.test(url.hostname) || req.headers.has('range')) return;

  if (req.mode === 'navigate' && url.origin === self.location.origin) {
    e.respondWith(networkFirst(req));
    return;
  }
  if (url.origin === self.location.origin) {
    e.respondWith(cacheFirst(req));
    return;
  }
  if (IMG_HOST.test(url.hostname)) {
    e.respondWith(staleWhileRevalidate(e, req));
  }
});

async function networkFirst(req) {
  const cache = await caches.open(SHELL_CACHE);
  try {
    const res = await fetch(req);
    // aggiorna la copia della shell solo per la pagina principale (./ o ./index.html)
    const shellUrl = new URL('./', self.registration.scope).href;
    const u = req.url.split(/[?#]/)[0];
    if (res && res.ok && (u === shellUrl || u === shellUrl + 'index.html')) {
      cache.put('./index.html', res.clone());
    }
    return res;
  } catch (err) {
    return (await cache.match(req, { ignoreSearch: true }))
      || (await cache.match('./index.html'))
      || (await cache.match('./'))
      || Response.error();
  }
}

async function cacheFirst(req) {
  const cache = await caches.open(SHELL_CACHE);
  const hit = await cache.match(req, { ignoreSearch: true });
  if (hit) return hit;
  const res = await fetch(req);
  const u = req.url.split(/[?#]/)[0];
  if (res && res.ok && SHELL.some((s) => new URL(s, self.registration.scope).href === u)) {
    cache.put(req, res.clone());
  }
  return res;
}

async function staleWhileRevalidate(e, req) {
  const cache = await caches.open(IMG_CACHE);
  const hit = await cache.match(req);
  const update = fetch(req).then(async (res) => {
    // le <img> cross-origin arrivano opache (status 0): vanno bene lo stesso
    if (res && (res.ok || res.type === 'opaque')) {
      await cache.put(req, res.clone());
      await trim(cache, IMG_MAX);
    }
    return res;
  }).catch(() => null);
  if (hit) {
    e.waitUntil(update);
    return hit;
  }
  return (await update) || Response.error();
}

async function trim(cache, max) {
  const keys = await cache.keys(); // ordine di inserimento: i primi sono i più vecchi
  if (keys.length <= max) return;
  await Promise.all(keys.slice(0, keys.length - max).map((k) => cache.delete(k)));
}
