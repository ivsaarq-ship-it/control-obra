// Guarda la app completa en el celular para abrirla al instante y sin señal.
// Cada versión se instala entera o no se instala: se revisa la huella de cada archivo, así nunca se mezclan versiones.
// VERSION y ARCHIVOS los escribe herramientas/version.mjs; no se editan a mano.
const VERSION = '4';
const ARCHIVOS = {
  'index.html': '3c42daa19e5f8b72',
  'manifest.json': 'fd2236999899f918',
  'ui/estilos.css': '390e79d8e15da5ef',
  'core/almacen.js': 'a53916f2c868eb3b',
  'core/base.js': 'c14e9db3ec394f61',
  'core/cola.js': '29408adba690ecdb',
  'core/empresa.js': 'b47c62d725664921',
  'core/excel.js': '7e066c29f99c8cb5',
  'core/formato.js': 'd2334eac0b0a5a60',
  'core/fotos.js': 'c90696acfd0e826c',
  'core/lector.js': 'cfed9c10c0ba7cdc',
  'core/parametros.js': '269c42a2f169c309',
  'main.js': 'b4a9e26ab1c2e47e',
  'modules/enviar/pantalla/enviar.js': '0c6b0bdc23e1e633',
  'modules/enviar/reglas/desglose.js': '73ac2f6c7c4fd45f',
  'modules/extras/esquema/extras.js': '14238bb65b0db634',
  'modules/extras/pantalla/extras.js': 'ab6d24019b065305',
  'modules/gastos/esquema/captura.js': 'a2e6fa55305455ca',
  'modules/gastos/esquema/gastos.js': 'f0e3d237ef49ce78',
  'modules/gastos/pantalla/corregir.js': '812e33be7fd0dceb',
  'modules/gastos/pantalla/dictar.js': '9a1cca455a23fe68',
  'modules/gastos/pantalla/elegirPartida.js': 'ca7544fe159c5e4c',
  'modules/gastos/pantalla/gastos.js': 'eab4985ce3f4f5ad',
  'modules/gastos/pantalla/registrar.js': 'cbdf76ac281b0f15',
  'modules/gastos/reglas/dictado.js': '9d83de6431dd71c0',
  'modules/gastos/reglas/numeros.js': '0a995a9f574227be',
  'modules/gastos/reglas/sugerencias.js': '7be2c012368f98c9',
  'modules/gastos/reglas/ticket.js': '707aed080799ec49',
  'modules/gastos/reglas/tipos.js': 'f6da94adb7e62ecb',
  'modules/mas/pantalla/mas.js': 'b1e78130ee3cd04c',
  'modules/obras/esquema/obras.js': 'bd12d7f2946f2273',
  'modules/obras/pantalla/obras.js': 'de31ea97f55c7327',
  'modules/obras/reglas/salud.js': '2cca8703b3982c1f',
  'modules/presupuesto/esquema/presupuesto.js': 'b3c3062d32666943',
  'modules/presupuesto/pantalla/presupuesto.js': '14facdd4baf07a5e',
  'modules/presupuesto/reglas/leerExcel.js': 'c18046c9b8c1c047',
  'modules/raya/esquema/raya.js': 'f1e8af1f7be6cbcf',
  'modules/raya/pantalla/raya.js': 'b5c5c381b9551433',
  'modules/raya/reglas/semana.js': '13286d220e749c00',
  'modules/tablero/esquema/tablero.js': 'b3e2494d496fecab',
  'modules/tablero/pantalla/partidas.js': '7abfb89fc39e9275',
  'modules/tablero/pantalla/tablero.js': '7056a664d6543a86',
  'modules/tablero/reglas/partidas.js': '2329b9932a63a611',
  'modules/tablero/reglas/pendientes.js': '46cbd36b4675fcec',
  'ui/carga.js': '294d408054f785d3',
  'ui/franja.js': '70fda5bbe8ad1771',
  'ui/piezas.js': 'e5019499adb78b70',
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
