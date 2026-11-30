// Permite instalar la app y abrirla aunque la señal sea mala: si internet tarda más de 4 s, abre la última versión guardada.
// La librería de Supabase (otro dominio, versión fija) también se guarda para no quedarse en la pantalla de inicio.
const CACHE = 'co2-v65', LIBS = 'co2-libs-v1', BASE = ['./', 'index.html', 'app.js', 'voz.js', 'manifest.json'];
self.addEventListener('install', (e) => { e.waitUntil(caches.open(CACHE).then((c) => c.addAll(BASE)).catch(() => {})); self.skipWaiting(); });
self.addEventListener('activate', (e) => { e.waitUntil(caches.keys().then((ks) => Promise.all(ks.filter((k) => k !== CACHE && k !== LIBS).map((k) => caches.delete(k)))).then(() => self.clients.claim())); });

function guardada(req) {
  return caches.match(req, { ignoreSearch: true }).then((g) => g || (req.mode === 'navigate' ? caches.match('index.html', { ignoreSearch: true }) : undefined));
}
function redConTiempo(req, ms) {
  return new Promise((ok, mal) => {
    let listo = false;
    const fin = (r) => { if (!listo && r) { listo = true; ok(r); } };
    const red = fetch(req, { cache: 'no-store' }).then((r) => {
      if (r.ok) { const copia = r.clone(); caches.open(CACHE).then((c) => c.put(req, copia)); }
      return r;
    });
    const t = setTimeout(() => guardada(req).then(fin), ms);       // señal lenta: abre lo guardado
    red.then((r) => { clearTimeout(t); fin(r); })
      .catch(() => guardada(req).then((g) => { if (g) fin(g); else if (!listo) { listo = true; mal(new Error('sin red')); } }));
  });
}

self.addEventListener('fetch', (e) => {
  const u = new URL(e.request.url);
  if (e.request.method !== 'GET') return;
  if (u.hostname === 'cdn.jsdelivr.net' && /@supabase\/supabase-js@/.test(u.pathname)) {
    e.respondWith(caches.open(LIBS).then((c) => c.match(e.request).then((g) => g || fetch(e.request).then((r) => { if (r.ok || r.type === 'opaque') c.put(e.request, r.clone()); return r; }))));
    return;
  }
  if (u.origin !== location.origin) return; // los datos siempre van a internet
  e.respondWith(redConTiempo(e.request, 4000));
});
