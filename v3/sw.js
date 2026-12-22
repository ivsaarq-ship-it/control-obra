// Abre la app al instante con la copia guardada en el celular y la renueva por detrás; nunca se queda en la portada.
// La librería de Supabase (otro dominio, versión fija) también se guarda.
// Al publicar cambios: subir CACHE aquí y VERSION en main.js. Todo archivo nuevo va en BASE.
const CACHE = 'co3-v1', LIBS = 'co3-libs-v1', BASE = ['./', 'index.html', 'main.js', 'manifest.json', 'ui/estilos.css', 'ui/piezas.js', 'core/base.js', 'core/formato.js', 'core/parametros.js',
  'modules/obras/reglas/salud.js', 'modules/obras/esquema/obras.js', 'modules/obras/pantalla/obras.js'];
const LIBRERIA = 'https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2.119.0/dist/umd/supabase.js'; // la misma que index.html
const ESPERA = 12000; // sin copia guardada: máximo de espera antes de mostrar "Reintentar"

// Si la descarga falla, no se instala: se queda trabajando la versión anterior con su copia completa.
self.addEventListener('install', (e) => {
  e.waitUntil(caches.open(CACHE).then((c) => c.addAll(BASE.map((u) => new Request(u, { cache: 'reload' })))).then(() => self.skipWaiting()));
  caches.open(LIBS).then((c) => c.match(LIBRERIA).then((g) => g || c.add(new Request(LIBRERIA, { mode: 'no-cors' })))).catch(() => {});
});
// Solo borra copias viejas de esta app (el dominio se comparte con otras).
self.addEventListener('activate', (e) => { e.waitUntil(caches.keys().then((ks) => Promise.all(ks.filter((k) => k.startsWith('co3-') && k !== CACHE && k !== LIBS).map((k) => caches.delete(k)))).then(() => self.clients.claim())); });

// Descarga completa (no solo el inicio) con límite de tiempo.
async function bajar(req) {
  const corte = new AbortController(), t = setTimeout(() => corte.abort(), ESPERA);
  try {
    const r = await fetch(req, { cache: 'no-store', signal: corte.signal });
    const cuerpo = await r.arrayBuffer();
    const copia = () => new Response([204, 304].includes(r.status) ? null : cuerpo, { status: r.status, statusText: r.statusText, headers: r.headers });
    if (r.ok) await caches.open(CACHE).then((c) => c.put(req.url.split('?')[0], copia())).catch(() => {});
    return copia();
  } finally { clearTimeout(t); }
}
const sinSenal = () => new Response(`<!doctype html><html lang="es"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Control de Obra</title>
<body style="margin:0;min-height:100vh;display:grid;place-content:center;gap:16px;padding:24px;text-align:center;font:17px system-ui;background:#eef2f6;color:#1d2733"><b>Sin conexión con la app</b><span>Revisa tu internet o cambia entre WiFi y datos.</span>
<button onclick="location.reload()" style="padding:15px;border:0;border-radius:12px;background:#e8891c;color:#fff;font:800 17px system-ui">Reintentar</button>
<script>addEventListener('online',()=>location.reload())</script></body></html>`, { status: 503, headers: { 'content-type': 'text/html; charset=utf-8' } });

async function responder(e, req) {
  const c = await caches.open(CACHE);
  const g = await c.match(req, { ignoreSearch: true }) || (req.mode === 'navigate' ? await c.match('index.html') : undefined);
  const red = bajar(req);
  if (g) { e.waitUntil(red.catch(() => {})); return g; }
  return red.catch(() => (req.mode === 'navigate' ? sinSenal() : Response.error()));
}

self.addEventListener('fetch', (e) => {
  const u = new URL(e.request.url);
  if (e.request.method !== 'GET') return;
  if (u.hostname === 'cdn.jsdelivr.net' && /@supabase\/supabase-js@/.test(u.pathname)) {
    e.respondWith(caches.open(LIBS).then((c) => c.match(e.request).then((g) => g || fetch(e.request).then((r) => { if (r.ok || r.type === 'opaque') c.put(e.request, r.clone()); return r; }))));
    return;
  }
  if (u.origin !== location.origin) return; // los datos siempre van a internet
  e.respondWith(responder(e, e.request));
});
