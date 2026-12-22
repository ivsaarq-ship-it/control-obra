// Prueba la interfaz nueva en Chromium con una base falsa. Uso: node v3/tests/pantallas.test.cjs
// CAPTURAS=carpeta guarda imágenes; DATOS=archivo.json y FOTO=imagen usan otros datos solo para capturas.
const http = require('http'), fs = require('fs'), path = require('path');
const { chromium } = require('playwright');
const raiz = path.join(__dirname, '..', '..'), FALSA = fs.readFileSync(path.join(__dirname, 'base-falsa.js'), 'utf8');
const TIPOS = { '.js': 'text/javascript', '.css': 'text/css', '.html': 'text/html', '.json': 'application/json', '.png': 'image/png' };
const GIF = Buffer.from('R0lGODlhAQABAIAAAP///wAAACwAAAAAAQABAAACAkQBADs=', 'base64');
const servidor = http.createServer((req, res) => {
  const url = decodeURIComponent(req.url.split('?')[0]);
  if (url.startsWith('/foto/')) { res.setHeader('content-type', process.env.FOTO ? 'image/jpeg' : 'image/gif'); return res.end(process.env.FOTO ? fs.readFileSync(process.env.FOTO) : GIF); }
  const a = path.join(raiz, url.endsWith('/') ? url + 'index.html' : url);
  if (!a.startsWith(raiz) || !fs.existsSync(a)) { res.statusCode = 404; return res.end(); }
  res.setHeader('content-type', TIPOS[path.extname(a)] || 'application/octet-stream'); res.end(fs.readFileSync(a));
});
const E = 'e1';
const DATOS = () => process.env.DATOS ? JSON.parse(fs.readFileSync(process.env.DATOS, 'utf8')) : ({
  empresas: [{ id: E, nombre: 'Constructora de prueba' }],
  proyectos: ['Plaza Norte', 'Casa Sur', 'Bodega', 'Patio'].map((nombre, i) => ({ id: 'p' + (i + 1), empresa_id: E, nombre, ubicacion: i ? null : 'Av. Juárez 100' })),
  v_proyecto_finanzas: [['p1', 100000], ['p2', 50000], ['p3', 10000], ['p4', 0]].map(([proyecto_id, presupuesto_vigente]) => ({ proyecto_id, presupuesto_vigente })),
  v_costo_concepto: [['p1', 'a', 10000, 8000], ['p1', 'b', 90000, 0], ['p2', 'c', 50000, 20000], ['p3', 'd', 10000, 12500], ['p4', null, 0, 700]].map(([proyecto_id, concepto_id, presupuesto, costo]) => ({ proyecto_id, concepto_id, presupuesto, costo })),
  v_avance_concepto: [['p1', 'a', 100], ['p1', 'b', 0], ['p2', 'c', 10], ['p3', 'd', 60]].map(([proyecto_id, concepto_id, avance_real]) => ({ proyecto_id, concepto_id, avance_real })),
  pagos: [{ proyecto_id: 'p1', monto: 1000, compra_id: null, contrato_proveedor_id: 'k', cancelado_en: null }, { proyecto_id: 'p1', monto: 9999, compra_id: 'c1', cancelado_en: null }, { proyecto_id: 'p1', monto: 7777, compra_id: null, cancelado_en: '2026-12-01' }],
  fotos_obra: [{ proyecto_id: 'p1', ruta: 'x.jpg', tipo: 'avance', cancelado_en: null }, { proyecto_id: 'p2', ruta: 't.jpg', tipo: 'ticket', cancelado_en: null }],
});
let n = 0; const ok = (c, m) => { if (!c) throw new Error('FALLÓ: ' + m); n++; console.log('OK ', m); };
(async () => {
  await new Promise((r) => servidor.listen(0, r));
  const base = `http://127.0.0.1:${servidor.address().port}/v3/`, nav = await chromium.launch(), errores = [];
  const abrir = async ({ sesion = { user: { id: 'u1' } }, ancho = 390, alto = 844, tema = 'light', escala = 1, ctx } = {}) => {
    const c = ctx || await nav.newContext({ viewport: { width: ancho, height: alto }, colorScheme: tema, deviceScaleFactor: escala, serviceWorkers: 'block' });
    const p = await c.newPage(); p.on('pageerror', (e) => errores.push(e.message));
    await p.route('**/cdn.jsdelivr.net/**', (r) => r.fulfill({ contentType: 'text/javascript', body: FALSA }));
    await p.addInitScript(([s, d]) => { window.__sesion = s; window.__db = d; }, [sesion, DATOS()]);
    await p.goto(base); return p;
  };
  const cap = async (p, nombre, completa = true) => { if (process.env.CAPTURAS) { await p.waitForTimeout(400); await p.screenshot({ path: `${process.env.CAPTURAS}/${nombre}.png`, fullPage: completa }); } };
  const sinDesborde = (p) => p.evaluate(() => document.documentElement.scrollWidth <= innerWidth);

  if (process.env.DATOS) { // solo capturas con otros datos
    for (const [nombre, o] of [['celular', { escala: 2 }], ['celular_oscuro', { escala: 2, tema: 'dark' }], ['computadora', { ancho: 1366, alto: 820, escala: 2 }]]) { const p = await abrir(o); await p.waitForSelector('.cifra'); await cap(p, nombre, nombre !== 'computadora'); }
    await nav.close(); servidor.close(); return;
  }

  let p = await abrir({ sesion: null });
  await p.waitForSelector('text=Mandar enlace');
  ok(!(await p.isVisible('#nav')) && !(await p.isVisible('#mas')), 'sin sesión: solo la pantalla de entrar');
  await p.fill('input[type=email]', 'a@b.mx'); await p.click('text=Mandar enlace'); await p.waitForSelector('text=Revisa tu correo');
  ok(await p.evaluate(() => window.__llamadas[0].join()) === 'correo,a@b.mx', 'entrar: manda el enlace al correo');
  await p.close();

  p = await abrir(); await p.waitForSelector('.cifra');
  const t = async (nombre) => (await p.locator('.obra-t', { hasText: nombre }).innerText()).replace(/\s+/g, ' ');
  ok(await p.locator('.obra-t').count() === 4, 'una tarjeta por obra');
  ok(/En orden.*Quedan \$91,000\.00 de \$100,000\.00 .*Dinero usado 9% Avance de obra 10%/.test(await t('Plaza Norte')), 'dinero: compras + raya + pago por contrato, sin contar doble ni cancelados; avance pesado por presupuesto');
  ok(/Revisar.*El dinero va 30 puntos arriba del avance/.test(await t('Casa Sur')), 'dinero muy arriba del avance: amarillo y dice por qué');
  ok(/Sobrecosto.*Se pasó \$2,500\.00/.test(await t('Bodega')) && await p.locator('.obra-t', { hasText: 'Bodega' }).locator('.cifra.rojo').count() === 1, 'sobrecosto en rojo con cuánto se pasó');
  ok(/Sin presupuesto.*Gastado \$700\.00 Falta subir su presupuesto/.test(await t('Patio')), 'sin presupuesto: muestra lo gastado y qué falta');
  ok(await p.locator('.portada img').count() === 1, 'portada: última foto de avance; un ticket no sirve de portada');
  ok(await p.locator('#nav button').count() === 4, 'navegación: 4 secciones');
  ok(await sinDesborde(p), 'celular: sin desplazamiento de lado');
  ok(await p.evaluate(() => [...document.querySelectorAll('button')].filter((b) => b.offsetParent).every((b) => b.getBoundingClientRect().height >= 44)), 'todos los botones miden al menos 44 px');
  await cap(p, 'obras_celular');

  await p.click('.obra-nueva'); await p.waitForSelector('.hoja');
  await p.click('text=Crear obra'); ok(await p.isVisible('text=Escribe el nombre de la obra.'), 'nueva obra: pide el nombre');
  await p.goBack(); await p.waitForTimeout(100);
  ok(!(await p.isVisible('.hoja')) && await p.isVisible('.obra-t'), 'atrás cierra la hoja sin salir de Obras');
  await p.click('.obra-nueva'); await p.fill('.hoja input >> nth=0', 'Casa Juárez'); await p.fill('.hoja input >> nth=1', 'Centro'); await cap(p, 'nueva_obra', false); await p.click('text=Crear obra');
  await p.waitForSelector('.obra-t:has-text("Casa Juárez")');
  ok(await p.evaluate(() => { const x = window.__llamadas.filter((c) => c[0] === 'insert'); return x.length === 1 && x[0][1] === 'proyectos' && x[0][2][0].nombre === 'Casa Juárez' && x[0][2][0].ubicacion === 'Centro' && x[0][2][0].empresa_id === 'e1'; }), 'nueva obra: se guarda una sola vez y aparece su tarjeta');
  ok(!(await p.isVisible('.hoja')), 'nueva obra: la hoja se cierra al guardar');

  await p.click('.obra-t:has-text("Casa Sur")'); await p.waitForSelector('text=todavía no se construye');
  ok(await p.evaluate(() => JSON.parse(localStorage.getItem('co2:proyecto'))) === 'p2' && (await p.textContent('#sub')) === 'Casa Sur', 'tocar una obra la deja abierta, también para la app actual');
  await p.goBack(); await p.waitForSelector('.obra-t'); ok((await p.textContent('#titulo')) === 'Obras', 'atrás regresa a Obras');

  // Sin señal: se ve lo guardado y se avisa.
  const p2 = await abrir({ ctx: p.context() }); await p2.waitForSelector('.cifra');
  await p2.evaluate(() => { window.__falla = ['empresas']; }); await p2.click('#nav >> text=Extras'); await p2.click('#nav >> text=Obras');
  await p2.waitForSelector('text=Ves lo guardado'); ok(await p2.locator('.obra-t').count() >= 4, 'sin conexión: muestra la copia del celular y dice de cuándo es');
  await p2.close();
  const p3 = await abrir(); await p3.evaluate(() => { window.__falla = ['fotos_obra']; }); await p3.click('#nav >> text=Extras'); await p3.click('#nav >> text=Obras'); await p3.waitForSelector('.cifra'); await p3.waitForTimeout(100);
  ok(await p3.locator('.obra-t').count() === 4 && !(await p3.isVisible('text=Sin conexión')), 'si fallan las fotos, las obras se ven igual');
  await p3.route('**/v2/', (r) => r.fulfill({ contentType: 'text/html', body: 'app actual' })); await p3.click('#mas'); await p3.waitForURL('**/v2/');
  ok(await p3.evaluate(() => JSON.parse(localStorage.getItem('co2:volverA')).vista) === 'compra', 'Registrar gasto abre la captura de la app actual'); await p3.close(); await p.close();

  p = await abrir({ ancho: 1366, alto: 820 }); await p.waitForSelector('.cifra');
  ok(await p.isVisible('#side') && !(await p.isVisible('#nav')) && await sinDesborde(p), 'computadora: menú a la izquierda, sin barra de abajo');
  await cap(p, 'obras_computadora'); await p.close();
  p = await abrir({ tema: 'dark' }); await p.waitForSelector('.cifra'); await cap(p, 'obras_oscuro'); await p.close();
  p = await abrir({ ancho: 320, alto: 640 }); await p.waitForSelector('.cifra'); ok(await sinDesborde(p), 'celular chico (320 px): sin desplazamiento de lado'); await cap(p, 'obras_320'); await p.close();

  // El guardado para abrir sin señal debe incluir todos los archivos que usa la app.
  const sw = fs.readFileSync(path.join(raiz, 'v3/sw.js'), 'utf8'), lista = [...sw.match(/BASE = \[([\s\S]*?)\]/)[1].matchAll(/'([^']+)'/g)].map((x) => x[1]).filter((x) => x !== './');
  const usados = []; const seguir = (f) => { if (usados.includes(f)) return; usados.push(f); for (const m of fs.readFileSync(path.join(raiz, 'v3', f), 'utf8').matchAll(/from '(\.[^']+)'/g)) seguir(path.posix.join(path.posix.dirname(f), m[1])); };
  seguir('main.js'); ok(usados.every((f) => lista.includes(f)) && lista.every((f) => fs.existsSync(path.join(raiz, 'v3', f))), 'sin señal: están guardados todos los archivos');
  ok(sw.includes(`co3-v${fs.readFileSync(path.join(raiz, 'v3/main.js'), 'utf8').match(/VERSION = '(\d+)'/)[1]}'`), 'versión igual en main.js y sw.js');
  ok(errores.length === 0, 'sin errores en la página' + (errores.length ? ': ' + errores.join(' | ') : ''));
  console.log(n + ' pruebas de pantallas v3 OK'); await nav.close(); servidor.close();
})().catch((e) => { console.error(e.message); process.exit(1); });
