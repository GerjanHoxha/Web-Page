// Kingdom 500 app service worker.
// Keeps the site's own files on the phone so the app opens fast and still shows the last
// version when offline. It never touches live data: Firebase (login, database), Discord
// news (/api/*), Google fonts and every other site go straight to the network as usual.
const VERSION = 'k500-v1';
const SHELL = ['/', '/index.html', '/manifest.webmanifest', '/icons/icon-192.png', '/icons/icon-512.png'];

self.addEventListener('install', event => {
  event.waitUntil(caches.open(VERSION).then(c => c.addAll(SHELL)).then(() => self.skipWaiting()));
});

self.addEventListener('activate', event => {
  event.waitUntil(
    caches.keys()
      .then(keys => Promise.all(keys.filter(k => k !== VERSION).map(k => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', event => {
  const req = event.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  if (url.origin !== self.location.origin) return;        // Firebase, gstatic, fonts, Discord images
  if (url.pathname === '/chat' || url.pathname.startsWith('/chat/')) return; // the chat app has its own service worker
  if (url.pathname.startsWith('/api/')) return;            // live news
  if (req.headers.has('range') || /\.(mpeg|mp3|mp4|webm)$/i.test(url.pathname)) return; // audio/video streams

  // Pages: always try the network first so a new version shows at once; offline, use the saved copy.
  if (req.mode === 'navigate') {
    event.respondWith(
      fetch(req).then(res => {
        if (res.ok) { const copy = res.clone(); caches.open(VERSION).then(c => c.put('/index.html', copy)); }
        return res;
      }).catch(() => caches.match('/index.html').then(r => r || caches.match('/')))
    );
    return;
  }

  // Built files in /assets/ have a hash in their name and never change: keep them.
  if (url.pathname.startsWith('/assets/')) {
    event.respondWith(caches.match(req).then(hit => hit || fetch(req).then(res => {
      if (res.ok) { const copy = res.clone(); caches.open(VERSION).then(c => c.put(req, copy)); }
      return res;
    })));
    return;
  }

  // Anything else of ours (icons, guide pages, manifest): use the saved copy, refresh it in the background.
  event.respondWith(caches.open(VERSION).then(async cache => {
    const hit = await cache.match(req);
    const net = fetch(req).then(res => { if (res.ok) cache.put(req, res.clone()); return res; }).catch(() => hit);
    return hit || net;
  }));
});
