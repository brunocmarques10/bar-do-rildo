// Service worker mínimo: deixa o site instalável e abre mesmo com internet fraca.
// Sempre tenta a rede primeiro (para você ver as mudanças na hora); o guardado só entra se a rede falhar.
const CACHE = "bdr-v1";
self.addEventListener("install", e => { self.skipWaiting(); });
self.addEventListener("activate", e => { e.waitUntil(self.clients.claim()); });
self.addEventListener("fetch", e => {
  const req = e.request;
  if (req.method !== "GET" || new URL(req.url).origin !== location.origin) return;   // nunca mexe no Google
  e.respondWith(
    fetch(req).then(r => {
      if (r.ok) { const copia = r.clone(); caches.open(CACHE).then(c => c.put(req, copia)); }
      return r;
    }).catch(() => caches.match(req))
  );
});
