'use strict';
// PWA simples: guarda só a casca das páginas. API nunca é guardada em cache.
const CACHE = 'bbs-invest-v2';
const SHELL = ['/', '/index.html', '/admin.html', '/style.css', '/app.js', '/admin.js', '/senha.js', '/manifest.webmanifest', '/icon.svg'];
self.addEventListener('install', (e) => e.waitUntil(caches.open(CACHE).then((c) => c.addAll(SHELL))));
self.addEventListener('fetch', (e) => {
  if (new URL(e.request.url).pathname.startsWith('/api/')) return;
  e.respondWith(fetch(e.request).catch(() => caches.match(e.request)));
});
