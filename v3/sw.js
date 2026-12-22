// Guarda la app completa en el celular para abrirla al instante y sin señal.
// Cada versión se instala entera o no se instala: se revisa la huella de cada archivo, así nunca se mezclan versiones.
// VERSION y ARCHIVOS los escribe herramientas/version.mjs; no se editan a mano.
const VERSION = '3';
const ARCHIVOS = {
  'index.html': '5234aa23c2ee8961',
  'manifest.json': 'fd2236999899f918',
  'ui/estilos.css': '0f24d4e685d64f0e',
  'core/base.js': '1f9f4dc1c9f60b72',
  'core/empresa.js': 'bc9430a4162f7535',
  'core/formato.js': '61e62a6149d8eb42',
  'core/fotos.js': '9df03981135b90cb',
  'core/parametros.js': '269c42a2f169c309',
  'main.js': '41f2ee161e50b5df',
  'modules/extras/esquema/extras.js': 'de45261368d4e2fd',
  'modules/extras/pantalla/extras.js': 'e3a15efedf48d3d8',
  'modules/gastos/esquema/gastos.js': '01ffa65bcc7022a6',
  'modules/gastos/pantalla/gastos.js': '7f2a91cd6bf529ca',
  'modules/obras/esquema/obras.js': '5a9921b9b2fa44f2',
  'modules/obras/pantalla/obras.js': '68e35be5e1dcf923',
  'modules/obras/reglas/salud.js': '2cca8703b3982c1f',
  'modules/tablero/esquema/tablero.js': '90507a3aed433a58',
  'modules/tablero/pantalla/partidas.js': '1f59a0cf67831fb4',
  'modules/tablero/pantalla/tablero.js': 'e3f0c2e5e19b16a6',
  'modules/tablero/reglas/partidas.js': '2329b9932a63a611',
  'ui/carga.js': 'e73d4b728ee06ba7',
  'ui/piezas.js': '0e1413d2a820e3ba',
};
const CACHE = 'co3-v' + VERSION, LIBS = 'co3-libs-v1';
const LIBRERIA = 'https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2.119.0/dist/umd/supabase.js'; // la misma que index.html
const ESPERA = 12000;

const huella = async (cuerpo) => [...new Uint8Array(await crypto.subtle.digest('SHA-256', cuerpo))].slice(0, 8).map((b) => b.toString(16).padStart(2, '0')).join('');
async function instalar() {
  const c = await caches.open(CACHE);
  await Promise.all(Object.entries(ARCHIVOS).map(async ([ruta, h]) => {
    const r = await fetch(new Request(ruta, { cache: 'reload' })), cuerpo = await r.arrayBuffer();
    if (!r.ok || await huella(cuerpo) !== h) throw new Error('Todavía no está completa la versión nueva: ' + ruta);
    const copia = () => new Response(cuerpo, { headers: r.headers });
    await c.put(ruta, copia()); if (ruta === 'index.html') await c.put('./', copia());
  }));
}
self.addEventListener('install', (e) => {
  e.waitUntil(instalar().then(() => self.skipWaiting()).catch(async (x) => { await caches.delete(CACHE); throw x; }));
  caches.open(LIBS).then((c) => c.match(LIBRERIA).then((g) => g || c.add(LIBRERIA))).catch(() => {}); // sin «no-cors»: esas respuestas no se dejan guardar aquí
});
// Solo borra copias viejas de esta app (el dominio se comparte con otras).
self.addEventListener('activate', (e) => { e.waitUntil(caches.keys().then((ks) => Promise.all(ks.filter((k) => k.startsWith('co3-') && k !== CACHE && k !== LIBS).map((k) => caches.delete(k)))).then(() => self.clients.claim())); });

const sinSenal = () => new Response(`<!doctype html><html lang="es"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Control de Obra</title>
<body style="margin:0;min-height:100vh;display:grid;place-content:center;gap:16px;padding:24px;text-align:center;font:17px system-ui;background:#eef2f6;color:#1d2733"><b>Sin conexión con la app</b><span>Revisa tu internet o cambia entre WiFi y datos.</span>
<button onclick="location.reload()" style="padding:15px;border:0;border-radius:12px;background:#e8891c;color:#241300;font:800 17px system-ui">Reintentar</button>
<script>addEventListener('online',()=>location.reload())</script></body></html>`, { status: 503, headers: { 'content-type': 'text/html; charset=utf-8' } });

async function responder(req) {
  const c = await caches.open(CACHE), g = await c.match(req, { ignoreSearch: true }) || (req.mode === 'navigate' ? await c.match('./') : undefined);
  if (g) return g;
  const corte = new AbortController(), t = setTimeout(() => corte.abort(), ESPERA);
  try { return await fetch(req, { signal: corte.signal }); }
  catch (e) { return req.mode === 'navigate' ? sinSenal() : Response.error(); }
  finally { clearTimeout(t); }
}
self.addEventListener('fetch', (e) => {
  const u = new URL(e.request.url);
  if (e.request.method !== 'GET') return;
  if (e.request.url === LIBRERIA) {
    e.respondWith(caches.open(LIBS).then((c) => c.match(e.request).then((g) => g || fetch(e.request).then((r) => { if (r.ok || r.type === 'opaque') c.put(e.request, r.clone()); return r; }))));
    return;
  }
  if (u.origin !== location.origin || !u.href.startsWith(self.registration.scope)) return; // los datos y las fotos siempre van a internet
  e.respondWith(responder(e.request));
});
