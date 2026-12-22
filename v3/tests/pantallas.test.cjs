// Prueba la interfaz nueva en Chromium con una base falsa. Uso: node v3/tests/pantallas.test.cjs [obras|tablero|general|guardado]
// CAPTURAS=carpeta guarda imágenes; DATOS=archivo.json y FOTO=imagen usan otros datos solo para capturas.
const http = require('http'), fs = require('fs'), path = require('path'), crypto = require('crypto');
const { chromium } = require('playwright');
const raiz = path.join(__dirname, '..', '..'), FALSA = fs.readFileSync(path.join(__dirname, 'base-falsa.js'), 'utf8');
const TIPOS = { '.js': 'text/javascript', '.css': 'text/css', '.html': 'text/html', '.json': 'application/json', '.png': 'image/png' };
const GIF = Buffer.from('R0lGODlhAQABAIAAAP///wAAACwAAAAAAQABAAACAkQBADs=', 'base64'), LIBRERIA = /https:\/\/cdn\.jsdelivr\.net\/npm\/@supabase[^'"]+/g;
const leer = (f) => fs.readFileSync(path.join(raiz, 'v3', f)), huella = (b) => crypto.createHash('sha256').update(b).digest('hex').slice(0, 16);
let danar = null; // archivo que el servidor entrega cambiado, para probar una publicación a medias
const servidor = http.createServer((req, res) => {
  let url = decodeURIComponent(req.url.split('?')[0]);
  if (url.startsWith('/foto/')) { res.setHeader('content-type', process.env.FOTO ? 'image/jpeg' : 'image/gif'); return res.end(process.env.FOTO ? fs.readFileSync(process.env.FOTO) : GIF); }
  if (url === '/libreria.js') { res.setHeader('content-type', 'text/javascript'); return res.end(FALSA); }
  if (url.endsWith('/')) url += 'index.html';
  const a = path.join(raiz, url);
  if (!a.startsWith(raiz) || !fs.existsSync(a)) { res.statusCode = 404; return res.end(); }
  let cuerpo = fs.readFileSync(a);
  if (url === '/v3/index.html') cuerpo = Buffer.from(String(cuerpo).replace(LIBRERIA, '/libreria.js'));
  if (url === '/v3/sw.js') cuerpo = Buffer.from(String(cuerpo).replace(huella(leer('index.html')), huella(Buffer.from(String(leer('index.html')).replace(LIBRERIA, '/libreria.js')))).replace(LIBRERIA, `http://${req.headers.host}/libreria.js`));
  if (danar && url === '/v3/' + danar) cuerpo = Buffer.concat([cuerpo, Buffer.from('\n// otra versión')]);
  res.setHeader('content-type', TIPOS[path.extname(a)] || 'application/octet-stream'); res.end(cuerpo);
});
const E = 'e1', HOY = new Date().toLocaleDateString('en-CA');
const filas = (campos, ...xs) => { const c = campos.split(' '); return xs.map((x) => Object.fromEntries(c.map((k, i) => [k, x[i] === undefined ? null : x[i]]))); };
const DATOS = () => process.env.DATOS ? JSON.parse(fs.readFileSync(process.env.DATOS, 'utf8')) : ({
  empresas: [{ id: E, nombre: 'Constructora de prueba', archivado_en: null }],
  proyectos: ['Plaza Norte', 'Casa Sur', 'Bodega', 'Patio'].map((nombre, i) => ({ id: 'p' + (i + 1), empresa_id: E, nombre, ubicacion: i ? null : 'Av. Juárez 100', archivado_en: null })),
  v_proyecto_finanzas: filas('proyecto_id presupuesto_vigente', ['p1', 102000], ['p2', 50000], ['p3', 10000], ['p4', 0]),
  v_costo_concepto: filas('proyecto_id concepto_id presupuesto costo', ['p1', 'a', 10000, 10400], ['p1', 'b', 60000, 7040], ['p1', 'f', 30000, 0], ['p1', 'x', 0, 300], ['p1', null, 0, 250], ['p2', 'c', 50000, 20000], ['p3', 'd', 10000, 12500], ['p4', 'e', 0, 700]),
  v_avance_concepto: filas('proyecto_id concepto_id avance_real', ['p1', 'a', 100], ['p1', 'b', 0], ['p1', 'f', 0], ['p1', 'x', 0], ['p2', 'c', 10], ['p3', 'd', 60], ['p4', 'e', 0]),
  conceptos_obra: filas('id proyecto_id nombre orden', ['a', 'p1', 'Trazo', 1], ['b', 'p1', 'Estructura', 2], ['f', 'p1', 'Pintura', 3], ['x', 'p1', 'Indirectos', 4], ['c', 'p2', 'Muros', 1], ['d', 'p3', 'Piso', 1], ['e', 'p4', 'Jardín', 1]),
  presupuestos: filas('id proyecto_id estado', ['pr1', 'p1', 'base'], ['pr0', 'p1', 'reemplazado'], ['pr2', 'p2', 'base'], ['pr3', 'p3', 'base']),
  partidas: filas('id presupuesto_id capitulo clave descripcion unidad cantidad precio_unitario importe concepto_id orden', ['r1', 'pr1', 'Preliminares', '1.1', 'Trazo y nivelación', 'm2', 100, 100, 10000, 'a', 0], ['r2', 'pr1', 'Estructura', '2.1', 'Columna metálica', 'pza', 6, 10000, 60000, 'b', 1], ['r3', 'pr1', 'Acabados', '3.1', 'Pintura', 'm2', 300, 100, 30000, 'f', 2],
    ['r9', 'pr0', 'Viejo', '9', 'Versión vieja', 'm2', 1, 1, 999999, 'a', 0], ['r4', 'pr2', 'Muros', '1', 'Muro', 'm2', 1, 50000, 50000, 'c', 0], ['r5', 'pr3', 'Piso', '1', 'Piso', 'm2', 1, 10000, 10000, 'd', 0]),
  compras: filas('id proyecto_id fecha folio notas proveedor_id precios_incluyen_iva tasa_iva creado_en estado', ['c1', 'p1', HOY, 'F-77', null, 'v1', true, 0.16, '2', 'abierta'], ['c2', 'p1', '2026-12-01', null, null, null, false, 0.16, '1', 'abierta'], ['c3', 'p1', '2026-12-01', null, null, 'v1', true, 0.16, '1', 'cancelada'], ['c4', 'p1', '2026-12-02', null, 'Camioneta', null, true, 0.16, '1', 'abierta'],
    ['c5', 'p2', '2026-12-01', null, null, null, true, 0.16, '1', 'abierta'], ['c6', 'p3', '2026-12-01', null, null, null, true, 0.16, '1', 'abierta'], ['c7', 'p4', '2026-12-01', null, null, null, true, 0.16, '1', 'abierta']),
  compra_lineas: filas('id compra_id descripcion cantidad unidad importe concepto_id partida_id cancelado_en', ['l1', 'c1', 'Lámina teja', 10, 'pza', 4000, 'b'], ['l2', 'c1', 'Pijas', 200, 'pza', 400, 'b'], ['l3', 'c2', 'Cemento', 10, 'bulto', 2000, 'b'], ['l4', 'c3', 'Cancelada', 1, 'pza', 8888, 'b'], ['l5', 'c1', 'Quitada', 1, 'pza', 777, 'b', null, '2026-12-01'], ['l6', 'c4', 'Gasolina', 1, 'pza', 300, 'x'],
    ['l7', 'c5', 'Block', 1, 'pza', 20000, 'c'], ['l8', 'c6', 'Concreto', 1, 'pza', 12500, 'd'], ['l9', 'c7', 'Plantas', 1, 'pza', 700, 'e']),
  v_compras_resumen: filas('compra_id proyecto_id por_pagar', ['c1', 'p1', 1400], ['c2', 'p1', 0], ['c4', 'p1', 0]),
  contratos_mano_obra: filas('id proyecto_id trabajador_id forma_pago', ['k1', 'p1', 't1', 'dia'], ['k2', 'p1', 't2', 'destajo']),
  trabajadores: filas('id empresa_id nombre sueldo_diario archivado_en', ['t1', E, 'José Muñoz', 500], ['t2', E, 'Herrero Luis', null]),
  v_contratos_saldo: filas('contrato_id proyecto_id trabajador_id trabajador forma_pago monto_contratado pagado finiquitado prestado', ['k1', 'p1', 't1', 'José Muñoz', 'dia', 0, 10400, false, 0], ['k2', 'p1', 't2', 'Herrero Luis', 'destajo', 5000, 320, false, 0]),
  cajas: filas('id empresa_id nombre archivado_en creado_en', ['cj1', E, 'Caja grande', null, '1'], ['cj2', E, 'Mi bolsa', null, '2']),
  asistencias: filas('id empresa_id trabajador_id proyecto_id fecha valor extra', ['as1', E, 't1', 'p1', HOY, 1, 0]),
  pagos_mano_obra: filas('id contrato_id fecha tipo monto notas concepto_id creado_en cancelado_en', ['m1', 'k1', '2026-12-05', 'raya', 10400, null, 'a', '1'], ['m2', 'k2', '2026-12-06', 'anticipo', 320, 'Herrería', 'b', '1'], ['m3', 'k1', '2026-12-06', 'raya', 5555, null, 'a', '1', '2026-12-07'], ['m4', 'k1', '2026-12-07', 'raya', 250, null, null, '1']),
  proveedores: filas('id empresa_id nombre', ['v1', E, 'Aceros del Norte']), contratos_proveedor: filas('id proyecto_id proveedor_id', ['kp', 'p1', 'v1']),
  pagos: filas('id proyecto_id fecha monto referencia notas contrato_proveedor_id compra_id cancelado_en creado_en', ['g1', 'p1', '2026-12-03', 1000, 'anticipo', null, 'kp'], ['g2', 'p1', '2026-12-03', 9999, null, null, null, 'c1'], ['g3', 'p1', '2026-12-03', 7777, null, null, 'kp', null, '2026-12-04']),
  cambios: filas('id proyecto_id partida_id tipo descripcion importe estado cobrado_en creado_en archivado_en', ['z1', 'p1', null, 'extra', 'Barda extra', 2000, 'aprobado', null, '2026-12-03T10:00:00Z'], ['z2', 'p1', null, 'extra', 'Portón', 5000, 'pendiente', null, '2026-12-04T10:00:00Z'], ['z3', 'p2', null, 'extra', 'Domo', 300, 'rechazado', null, '2026-12-04T10:00:00Z']),
  fotos_obra: filas('id proyecto_id ruta tipo concepto_id compra_id fecha nota creado_en cancelado_en', ['f1', 'p1', 'x.jpg', 'avance', 'b', null, '2026-12-05', null, '1'], ['f2', 'p2', 't.jpg', 'ticket', null, 'c5', '2026-12-05', null, '1'], ['f3', 'p1', 'y.jpg', 'avance', null, null, '2026-12-05', null, '1'], ['f4', 'p1', 'tk.jpg', 'ticket', null, 'c2', '2026-12-05', null, '1']),
});
let total = 0; const ok = (c, m) => { if (!c) throw new Error('FALLÓ: ' + m); total++; console.log('OK ', m); };
(async () => {
  await new Promise((r) => servidor.listen(0, '127.0.0.1', r));
  const base = `http://127.0.0.1:${servidor.address().port}/v3/`, nav = await chromium.launch(), errores = global.__errores = [], solo = process.argv[2];
  const contexto = ({ ancho = 390, alto = 844, tema = 'light', escala = 1, sw = 'block' } = {}) => nav.newContext({ viewport: { width: ancho, height: alto }, colorScheme: tema, deviceScaleFactor: escala, serviceWorkers: sw });
  const abrir = async (o = {}) => {
    const c = o.ctx || await contexto(o), p = await c.newPage(); p.setDefaultTimeout(8000); p.on('pageerror', (e) => errores.push(e.message));
    await p.addInitScript(([s, d]) => { window.__sesion = s; window.__db = d; }, [o.sesion === undefined ? { user: { id: 'u1' } } : o.sesion, o.datos || DATOS()]);
    await p.goto(base); return p;
  };
  const cap = async (p, nombre, completa = true) => { if (process.env.CAPTURAS) { await p.waitForTimeout(350); await p.screenshot({ path: `${process.env.CAPTURAS}/${nombre}.png`, fullPage: completa }); } };
  const sinDesborde = (p) => p.evaluate(() => document.documentElement.scrollWidth <= innerWidth && [...document.querySelectorAll('.hoja')].every((x) => x.scrollWidth <= x.clientWidth));
  const chicos = (p) => p.evaluate(() => { const capa = [...document.querySelectorAll('.hoja')].pop() || document; return [...capa.querySelectorAll('button, label.btn, summary, input:not(.oculto), select')].filter((b) => b.offsetParent && !b.closest('.palomita') && b.getBoundingClientRect().height < 43.5).map((b) => b.className + ':' + b.textContent.slice(0, 20)); });
  const texto = async (l) => (await l.innerText()).replace(/\s+/g, ' ');
  const entrar = async (p, obra) => { await p.click(`.obra-t:has-text("${obra}")`); await p.waitForSelector('.kpis'); };
  const llamadas = (p, tipo, tabla) => p.evaluate(([a, b]) => window.__llamadas.filter((x) => x[0] === a && (!b || x[1] === b)).map((x) => x[2]), [tipo, tabla]);

  if (process.env.DATOS) { // solo capturas con otros datos
    const O = process.env.OBRA;
    await Promise.all([['cel', { escala: 2 }], ['oscuro', { escala: 2, tema: 'dark' }], ['pc', { ancho: 1366, alto: 820, escala: 2 }]].map(async ([nombre, o]) => {
      const p = await abrir(o); await p.waitForSelector('.cifra'); await cap(p, nombre + '-obras', false); await entrar(p, O); await cap(p, nombre + '-resumen'); await cap(p, nombre + '-resumen-vista', false);
      await p.click('#p-partidas'); await cap(p, nombre + '-partidas'); await p.click(`tr:has-text("${process.env.PARTIDA}") .ver`); await cap(p, nombre + '-panel', false); await p.goBack();
      await p.click('#p-gastos'); await cap(p, nombre + '-gastos', false); await p.click('#p-extras'); await cap(p, nombre + '-extras', false);
    })); await nav.close(); servidor.close(); return;
  }

  const partes = { async obras() {
    let p = await abrir({ sesion: null });
    await p.waitForSelector('text=Mandar enlace');
    ok(!(await p.isVisible('#nav')) && !(await p.isVisible('#mas')), 'sin sesión: solo la pantalla de entrar');
    await p.fill('input[type=email]', 'a@b.mx'); await p.click('text=Mandar enlace'); await p.waitForSelector('text=Revisa tu correo');
    ok(await p.evaluate(() => window.__llamadas[0].join()) === 'correo,a@b.mx', 'entrar: manda el enlace al correo'); await p.close();

    p = await abrir(); await p.waitForSelector('.cifra');
    const t = (nombre) => texto(p.locator('.obra-t', { hasText: nombre }));
    ok(await p.locator('.obra-t').count() === 4, 'una tarjeta por obra');
    ok(/En orden.*Quedan \$83,010\.00 de \$102,000\.00 .*Dinero usado 19% Avance de obra 10%/.test(await t('Plaza Norte')), 'dinero: compras + raya + pago por contrato, sin contar doble ni cancelados; avance pesado por presupuesto');
    ok(/Revisar.*El dinero va 30 puntos arriba del avance/.test(await t('Casa Sur')), 'dinero muy arriba del avance: amarillo y dice por qué');
    ok(/Sobrecosto.*Se pasó \$2,500\.00/.test(await t('Bodega')) && await p.locator('.obra-t', { hasText: 'Bodega' }).locator('.cifra.rojo').count() === 1, 'sobrecosto en rojo con cuánto se pasó');
    ok(/Sin presupuesto.*Gastado \$700\.00 Falta subir su presupuesto/.test(await t('Patio')), 'sin presupuesto: muestra lo gastado y qué falta');
    ok(await p.locator('.portada img').count() === 1, 'portada: última foto de avance; un ticket no sirve de portada');
    ok(await p.locator('#nav button').count() === 4, 'navegación: 4 secciones');
    ok(await sinDesborde(p) && !(await chicos(p)).length, 'celular: sin desplazamiento de lado y botones de al menos 44 px'); await cap(p, 'obras_celular');

    await p.click('.obra-nueva'); await p.waitForSelector('.hoja');
    await p.click('text=Crear obra'); ok(await p.isVisible('text=Escribe el nombre de la obra.'), 'nueva obra: pide el nombre');
    ok(await p.evaluate(() => document.getElementById('nav').inert && !document.querySelector('.hoja').inert), 'con una hoja abierta no se puede tocar lo de atrás');
    await p.goBack(); await p.waitForSelector('.hoja', { state: 'detached' });
    ok(await p.isVisible('.obra-t') && await p.evaluate(() => !document.getElementById('nav').inert), 'atrás cierra la hoja sin salir de Obras');
    await p.click('.obra-nueva'); await p.fill('.hoja input >> nth=0', 'Casa Juárez'); await p.fill('.hoja input >> nth=1', 'Centro'); await p.click('text=Crear obra'); await p.waitForSelector('.obra-t:has-text("Casa Juárez")');
    const nuevas = await llamadas(p, 'insert', 'proyectos'); ok(nuevas.length === 1 && nuevas[0][0].nombre === 'Casa Juárez' && nuevas[0][0].ubicacion === 'Centro' && nuevas[0][0].empresa_id === 'e1', 'nueva obra: se guarda una sola vez y aparece su tarjeta');
    await p.waitForSelector('.hoja', { state: 'detached' }); ok(true, 'nueva obra: la hoja se cierra al guardar');
    await p.addInitScript(() => { window.__falla = ['empresas']; }); await p.reload();
    await p.waitForSelector('text=Ves lo guardado'); ok(await p.locator('.obra-t').count() === 5, 'sin conexión: muestra la copia del celular y dice de cuándo es'); await p.close();
    p = await abrir(); await p.addInitScript(() => { window.__falla = ['fotos_obra']; }); await p.reload(); await p.waitForSelector('.cifra'); await p.waitForTimeout(300);
    ok(await p.locator('.obra-t').count() === 4 && !(await p.isVisible('text=Sin conexión')), 'si fallan las fotos, las obras se ven igual');
    await p.click('#mas'); await p.waitForSelector('.hoja:has-text("Registrar gasto")'); ok(await p.isVisible('#r-monto') && await p.evaluate(() => document.activeElement.id) === 'r-monto', 'Registrar gasto abre su hoja con el cursor en el monto'); await p.close();
    p = await abrir({ ancho: 1366, alto: 820 }); await p.waitForSelector('.cifra'); ok(await p.isVisible('#side') && !(await p.isVisible('#nav')) && await sinDesborde(p), 'computadora: menú a la izquierda, sin barra de abajo'); await cap(p, 'obras_computadora'); await p.close();
    p = await abrir({ ancho: 320, alto: 640 }); await p.waitForSelector('.cifra'); ok(await sinDesborde(p), 'celular chico (320 px): Obras sin desplazamiento de lado'); await p.close();
  }, async tablero() {
    let p = await abrir(); await entrar(p, 'Plaza Norte');
    ok(await p.evaluate(() => JSON.parse(localStorage.getItem('co2:proyecto'))) === 'p1' && (await p.textContent('#titulo')) === 'Plaza Norte', 'tocar una obra abre su tablero y la deja abierta también para la app actual');
    const k = await texto(p.locator('.kpis'));
    ok(/Presupuesto total \$102,000\.00 Incluye \$2,000\.00 de extras/.test(k) && /Gastado real \$18,990\.00 19% del presupuesto/.test(k) && /Te queda \$83,010\.00/.test(k), 'resumen: presupuesto con extras aprobados, gastado y lo que queda, igual que la tarjeta de la obra');
    ok(await texto(p.locator('.grafica')) === 'Materiales $6,720.00 35% Mano de obra $10,650.00 56% Subcontratos $1,320.00 7% Extras (fuera de presupuesto) $300.00 1.6%', 'gráfica: cada tipo con su monto y porcentaje');
    ok((await p.locator('.pendiente').allInnerTexts()).map((x) => x.split('\n')[0]).join('|') === 'Preliminares|1 extra por aprobar|Estructura|2 gastos sin partida|1 compra por pagar|1 extra por cobrar', 'por revisar: lo rojo primero, sin avisos de más');
    ok(await sinDesborde(p) && !(await chicos(p)).length, 'resumen en celular: sin desplazamiento de lado y botones de al menos 44 px'); await cap(p, 'resumen');
    ok(await p.evaluate(() => window.__llamadas.filter((x) => x[0] === 'firmar').length) <= 3, 'fotos: los enlaces se piden juntos');

    // Partidas y su panel
    await p.click('#p-partidas'); await p.waitForSelector('.partidas'); await cap(p, 'partidas');
    ok((await p.locator('.partidas tbody tr').allInnerTexts()).map((x) => x.split('\n')[0]).join('|') === 'Preliminares|Estructura|Acabados|Indirectos|Sin partida', 'partidas en el orden del Excel; la versión vieja del presupuesto no cuenta');
    const fila = (x) => texto(p.locator('.partidas tbody tr', { hasText: x }));
    ok(/Se pasó \$400\.00\. Sobrecosto.*\$10,000\.00 \$10,400\.00.*104% usado 100% hecho/.test(await fila('Preliminares')), 'partida pasada: rojo, cuánto se pasó, dinero y avance por separado');
    ok(/Revisar.*\$60,000\.00 \$7,040\.00.*12% usado 0% hecho/.test(await fila('Estructura')), 'compra con IVA aparte y destajo suman a su partida');
    ok(/Por iniciar/.test(await fila('Acabados')) && /Fuera de presupuesto/.test(await fila('Indirectos')) && /Por acomodar/.test(await fila('Sin partida')), 'estatus: por iniciar, fuera de presupuesto y por acomodar');
    ok(/Extras aprobados.*\$2,000\.00/.test(await texto(p.locator('.suma-extras'))), 'las partidas y los extras suman el presupuesto total');
    ok(await sinDesborde(p), 'partidas en celular: sin desplazamiento de lado');
    await p.click('tr:has-text("Estructura") .ver'); await p.waitForSelector('.hoja.lateral'); await cap(p, 'panel', false);
    ok(await p.locator('.hoja .mov').count() === 3 && await p.locator('.hoja .fotos .foto').count() === 1 && /Conceptos del presupuesto/.test(await p.innerText('.hoja')), 'panel: sus gastos, sus fotos y sus conceptos del Excel');
    ok(await sinDesborde(p) && !(await chicos(p)).length, 'panel en celular: todo cabe y se toca bien');
    ok(!(await p.isVisible('.hoja >> text=Guardar avance')), 'avance: el botón Guardar sale solo si lo mueves');
    await p.click('[aria-label="Subir 5"]'); await p.click('[aria-label="Subir 5"]'); await p.click('[aria-label="Bajar 5"]'); await p.locator('.hoja input[type=range]').press('ArrowRight'); await p.click('.hoja >> text=Guardar avance'); await p.waitForSelector('.nota-flota:has-text("Avance guardado")');
    const av = await llamadas(p, 'insert', 'avances_obra'); ok(av.length === 1 && av[0][0].avance === 10 && av[0][0].concepto_id === 'b' && av[0][0].fecha === HOY && av[0][0].proyecto_id === 'p1' && av[0][0].empresa_id === 'e1', 'avance: se guarda una vez, con fecha de hoy, en su concepto');
    await p.waitForFunction(() => document.querySelector('.hoja output').textContent === '10%' && !document.querySelector('.hoja .avance .btn:not([hidden])')); ok(await p.isVisible('.hoja.lateral') && /10% hecho/.test(await fila('Estructura')), 'avance: el panel sigue abierto y la lista de atrás se actualiza');
    await p.click('.hoja .mov:has-text("Lámina teja")'); await p.waitForFunction(() => document.querySelectorAll('.hoja').length === 2);
    const det = await texto(p.locator('.hoja').last()); ok(/\$4,400\.00.*Aceros del Norte.*Estructura.*F-77.*Falta pagar \$1,400\.00.*Lámina teja 10 pza \$4,000\.00 Pijas 200 pza \$400\.00/.test(det), 'detalle: proveedor, partida, folio, lo que falta pagar y cada renglón'); await cap(p, 'detalle', false);
    await p.locator('.hoja').last().locator('input[type=file]').setInputFiles({ name: 'ticket.png', mimeType: 'image/png', buffer: fs.readFileSync(path.join(raiz, 'iconos/icono-192.png')) }); await p.waitForSelector('.nota-flota:has-text("Comprobante guardado")');
    const tk = (await llamadas(p, 'insert', 'fotos_obra'))[0][0]; ok(tk.tipo === 'ticket' && tk.compra_id === 'c1' && tk.ruta === `e1/p1/${tk.id}.jpg` && (await p.evaluate(() => window.__llamadas.find((x) => x[0] === 'upload')))[2] === 'image/jpeg', 'comprobante: se sube achicado y queda ligado a su compra');
    await p.keyboard.press('Escape'); await p.waitForFunction(() => document.querySelectorAll('.hoja').length === 1); ok(await p.isVisible('.hoja.lateral'), 'atrás cierra solo el detalle; el panel queda abierto');
    await p.locator('.hoja label:has-text("Agregar fotos") input').setInputFiles({ name: 'a.png', mimeType: 'image/png', buffer: fs.readFileSync(path.join(raiz, 'iconos/icono-192.png')) }); await p.waitForFunction(() => document.querySelectorAll('.hoja .fotos .foto').length === 2);
    const fa = (await llamadas(p, 'insert', 'fotos_obra'))[1][0]; ok(fa.tipo === 'avance' && fa.concepto_id === 'b' && fa.compra_id === null, 'foto de avance: queda en su partida y aparece sin cerrar el panel');
    await p.goBack(); await p.waitForSelector('.hoja', { state: 'detached' }); ok((await p.textContent('#titulo')) === 'Plaza Norte' && await p.isVisible('.partidas'), 'atrás cierra el panel y se queda en Partidas');

    // Gastos
    await p.click('#p-gastos'); await p.waitForSelector('.movs'); await cap(p, 'gastos');
    ok(await texto(p.locator('.cuenta')) === '7 gastos $18,990.00' && (await p.locator('.dia').first().innerText()) === 'Hoy', 'gastos: todos juntos, por día, y suman lo mismo que el resumen');
    ok(await p.locator('.mov .foto').count() === 2 && !(await p.isVisible('text=Cancelada')) && !(await p.isVisible('text=Quitada')), 'gastos: miniatura del comprobante; lo cancelado no aparece');
    await p.fill('#buscar', 'munoz'); ok(await texto(p.locator('.cuenta')) === '2 gastos $10,650.00', 'buscar sin acentos por persona');
    await p.fill('#buscar', 'pijas'); ok(await p.locator('.mov').count() === 1, 'buscar encuentra renglones dentro de una compra');
    await p.fill('#buscar', ''); await p.click('.chip:has-text("Estructura")'); ok(await texto(p.locator('.cuenta')) === '3 gastos $7,040.00' && await p.getAttribute('.chip:has-text("Estructura")', 'aria-pressed') === 'true', 'filtro por partida');
    await p.click('.chip:has-text("Por pagar")'); ok(await p.locator('.mov').count() === 1, 'filtro de lo que falta pagar'); ok(await sinDesborde(p) && !(await chicos(p)).length, 'gastos en celular: todo cabe y se toca bien');

    // Extras
    await p.click('#p-extras'); await p.waitForSelector('.extra'); await cap(p, 'extras');
    ok(/Por aprobar \$5,000\.00 Por cobrar \$2,000\.00 Cobrado \$0\.00/.test(await texto(p.locator('.tres').first())), 'extras: por aprobar, por cobrar y cobrado');
    await p.click('.extra:has-text("Barda") >> text=Marcar cobrado'); await p.waitForSelector('.extra:has-text("Barda") .pastilla:has-text("Cobrado")'); ok((await llamadas(p, 'update', 'cambios'))[0].cobrado_en === HOY, 'cobrado: guarda la fecha de hoy');
    await p.click('.extra:has-text("Barda") >> text=Quitar cobro'); await p.waitForSelector('.extra:has-text("Barda") .pastilla:has-text("Aprobado")'); ok(true, 'cobrado: se puede deshacer');
    await p.click('.extra:has-text("Portón") >> text=Decidir'); await p.waitForSelector('.hoja'); ok(!(await llamadas(p, 'update', 'cambios')).some((x) => x.estado), 'aprobar pide confirmar'); await p.click('.hoja >> text=Aprobar'); await p.waitForSelector('.extra:has-text("Portón") .pastilla:has-text("Aprobado")'); ok(!(await p.isVisible('.hoja')), 'aprobar: cambia el estatus y cierra');
    await p.click('text=Nuevo extra'); await p.click('text=Guardar extra'); ok(await p.isVisible('text=Escribe qué se agregó.'), 'nuevo extra: pide qué es'); await p.fill('.hoja input >> nth=0', 'Domo'); await p.fill('.hoja input >> nth=1', '$1,500.50'); await p.click('text=Es un descuento'); await cap(p, 'nuevo_extra', false); await p.click('text=Guardar extra'); await p.waitForSelector('.extra:has-text("Domo")');
    const ex = (await llamadas(p, 'insert', 'cambios'))[0][0]; ok(ex.tipo === 'reduccion' && ex.importe === -1500.5 && ex.estado === 'pendiente' && ex.proyecto_id === 'p1' && ex.empresa_id === 'e1', 'nuevo extra: un descuento se guarda restando y queda pendiente');
    await p.evaluate(() => { window.__sinPermiso = true; }); await p.click('.extra:has-text("Barda") >> text=Marcar cobrado'); await p.waitForSelector('.error:has-text("No se guardó")'); ok(true, 'si la base rechaza el cambio, lo dice'); await p.evaluate(() => { window.__sinPermiso = false; });

    await p.evaluate(() => { window.__falla = ['cambios']; }); await p.click('.extra:has-text("Barda") >> text=Marcar cobrado'); await p.waitForSelector('.nota-flota:has-text("Guardado en tu celular")');
    await p.waitForSelector('.extra:has-text("Barda") .pastilla:has-text("Cobrado")'); ok(true, 'sin señal: se guarda en el celular y se ve de inmediato');
    await p.waitForSelector('#franja:has-text("1 captura por subir")'); ok(true, 'sin señal: la franja dice cuántas capturas faltan por subir');
    await p.evaluate(() => { window.__falla = null; }); await p.click('#franja'); await p.click('.hoja >> text=Intentar ahora'); await p.waitForSelector('#franja', { state: 'hidden' });
    await p.waitForSelector('.extra:has-text("Barda") .pastilla:has-text("Cobrado")'); ok((await llamadas(p, 'update', 'cambios')).filter((x) => x.cobrado_en).length === 3, 'con señal: se sube sola una sola vez y la franja desaparece'); await p.waitForSelector('.hoja', { state: 'detached' });

    // Avisos que llevan a su lugar
    await p.click('#p-resumen'); await p.click('.pendiente:has-text("Preliminares")'); await p.waitForSelector('.hoja.lateral'); ok((await p.locator('.hoja h2').innerText()) === 'Preliminares', 'tocar un aviso abre esa partida'); await p.goBack(); await p.waitForSelector('.hoja', { state: 'detached' });
    await p.click('#p-resumen'); await p.click('.pendiente:has-text("por pagar")'); await p.waitForSelector('.movs'); ok(await p.getAttribute('.chip:has-text("Por pagar")', 'aria-pressed') === 'true', 'el aviso de compras por pagar abre los gastos ya filtrados');
    await p.reload(); await p.waitForSelector('.kpis'); ok((await p.textContent('#titulo')) === 'Plaza Norte', 'al recargar se queda en la misma obra');
    await p.goBack(); await p.waitForSelector('.obra-t'); ok((await p.textContent('#titulo')) === 'Obras', 'atrás regresa a Obras');
    await entrar(p, 'Patio'); ok(/Presupuesto total — Falta subir el presupuesto/.test(await texto(p.locator('.kpis'))) && (await p.getAttribute('#p-resumen', 'aria-selected')) === 'true', 'obra sin presupuesto: lo dice y no inventa cuánto queda');
    await p.close();
  }, async general() {
    let p = await abrir(); await p.click('#nav >> text=Gastos y raya'); await p.waitForSelector('.movs');
    ok(await texto(p.locator('.cuenta')) === '10 gastos $52,190.00' && await p.locator('.chip').count() === 6, 'Gastos y raya: todas las obras juntas, con filtro por obra');
    await p.click('.chip:has-text("Casa Sur")'); ok(await p.locator('.mov').count() === 1 && /Casa Sur · Muros/.test(await p.innerText('.mov')), 'Gastos y raya: filtra por obra y dice su partida');
    await p.click('#nav >> text=Extras'); await p.waitForSelector('.extra'); ok(await p.locator('.extra').count() === 3 && /Plaza Norte/.test(await p.innerText('.extra')), 'Extras: todas las obras juntas');
    await p.evaluate(() => { window.__vistos = []; new MutationObserver(() => { const x = [...document.querySelectorAll('.extra')].find((e) => e.textContent.includes('Barda')); if (x) window.__vistos.push(x.querySelector('.pastilla').textContent); }).observe(document.getElementById('app'), { childList: true, subtree: true }); });
    await p.click('.extra:has-text("Barda") >> text=Marcar cobrado'); await p.waitForSelector('.extra:has-text("Barda") .pastilla:has-text("Cobrado")'); ok((await p.evaluate(() => window.__vistos)).every((x) => x === 'Cobrado'), 'al guardar no parpadea con el dato viejo');
    await p.click('text=Nuevo extra'); ok(await p.locator('.hoja select option').count() === 4 && await sinDesborde(p), 'Extras: al agregar se elige la obra'); await p.goBack(); await p.close();
    p = await abrir(); await p.waitForSelector('.cifra'); await p.click('#nav >> text=Gastos y raya'); await p.evaluate(() => { localStorage.clear(); }); await p.addInitScript(() => { window.__falla = ['compras']; }); await p.reload(); await p.waitForSelector('text=Reintentar'); ok(await p.isVisible('text=Sin conexión'), 'sin señal y sin copia: lo dice y deja reintentar');
    await p.evaluate(() => { window.__falla = null; }); await p.click('text=Reintentar'); await p.waitForSelector('.movs'); ok(true, 'reintentar funciona'); await p.close();
    const vacio = Object.fromEntries(Object.keys(DATOS()).map((x) => [x, []])); vacio.empresas = DATOS().empresas; p = await abrir({ datos: vacio }); await p.waitForSelector('.obra-nueva'); await p.click('#nav >> text=Tablero'); await p.waitForSelector('text=Primero crea una obra.'); await p.click('text=Ir a Obras'); await p.waitForSelector('.obra-nueva'); ok(true, 'sin obras: el tablero manda a crear la primera'); await p.close();
    const muchos = DATOS(); for (let i = 0; i < 1300; i++) { muchos.compras.push({ ...muchos.compras[3], id: 'q' + i, notas: null }); muchos.compra_lineas.push({ ...muchos.compra_lineas[5], id: 'w' + i, compra_id: 'q' + i, importe: 1 }); }
    p = await abrir({ datos: muchos }); await entrar(p, 'Plaza Norte'); ok(/Gastado real \$20,290\.00/.test(await texto(p.locator('.kpis'))), 'más de 1000 compras: no se pierde ninguna');
    await p.click('#p-gastos'); await p.waitForSelector('.movs'); ok(await p.locator('.mov').count() === 60, 'lista larga: se dibuja por partes'); await p.click('text=Ver más'); ok(await p.locator('.mov').count() === 120, 'lista larga: Ver más'); await p.close();
    p = await abrir({ ancho: 1366, alto: 820 }); await entrar(p, 'Plaza Norte'); await cap(p, 'pc_resumen'); await p.click('#p-partidas'); await p.waitForSelector('.partidas th'); ok(await p.locator('.partidas th').count() === 6 && await p.isVisible('.partidas thead') && await sinDesborde(p), 'computadora: partidas en tabla de 6 columnas'); await cap(p, 'pc_partidas');
    await p.click('.partidas tr:has-text("Estructura") td >> nth=2'); await p.waitForSelector('.hoja.lateral'); const caja = await p.locator('.hoja').boundingBox(); ok(caja.x > 700 && Math.round(caja.x + caja.width) === 1366 && caja.height === 820, 'computadora: el panel se abre a la derecha'); await cap(p, 'pc_panel', false); await p.close();
    p = await abrir({ ancho: 320, alto: 640 }); await entrar(p, 'Plaza Norte'); const angosto = [await sinDesborde(p)]; for (const x of ['partidas', 'gastos', 'extras']) { await p.click('#p-' + x); angosto.push(await sinDesborde(p)); } await cap(p, 'extras_320'); await p.click('#p-partidas'); await p.click('tr:has-text("Estructura") .ver'); await p.waitForSelector('.hoja'); angosto.push(await sinDesborde(p)); await cap(p, 'panel_320', false); ok(angosto.every(Boolean), 'celular chico (320 px): las 4 pestañas y el panel sin desplazamiento de lado'); await p.close();
    p = await abrir({ tema: 'dark' }); await entrar(p, 'Plaza Norte'); await cap(p, 'oscuro_resumen'); await p.click('#p-partidas'); await p.click('tr:has-text("Estructura") .ver'); await cap(p, 'oscuro_panel', false);
    await p.evaluate(() => window.__sesionCambia('SIGNED_OUT')); await p.waitForSelector('text=Mandar enlace'); ok(await p.evaluate(() => !Object.keys(localStorage).some((x) => x.startsWith('co3:'))), 'al salir de la sesión se borra la copia del celular'); await p.close();
  }, async captura() {
    const rpc = async (p, nombre) => (await llamadas(p, 'rpc', nombre)), ultima = async (p, nombre) => { const r = await rpc(p, nombre); return r[r.length - 1]; };
    let p = await abrir(); await p.waitForSelector('.cifra'); await entrar(p, 'Plaza Norte');
    // Registrar un gasto: 4 campos
    await p.click('#mas'); await p.waitForSelector('#r-monto'); await cap(p, 'registrar', false);
    await p.click('.hoja >> text=Guardar >> nth=0'); ok(await p.isVisible('text=Escribe el monto.'), 'registrar: pide el monto');
    await p.fill('#r-monto', '250+100'); await p.fill('#r-que', 'Cemento gris');
    ok(await p.evaluate(() => { const s = document.querySelector('.hoja .elegir select'); return s.selectedOptions[0].textContent; }) === 'Estructura', 'registrar: sugiere la partida por lo que se ha comprado antes');
    ok(await sinDesborde(p) && !(await chicos(p)).length, 'registrar en celular: todo cabe y se toca bien');
    await p.click('.hoja .botones >> text=Guardar'); await p.waitForSelector('.hoja', { state: 'detached' });
    let r = (await ultima(p, 'registrar_gasto')).p;
    ok(r.tipo === 'gasto' && r.monto === 350 && r.concepto === 'Cemento gris' && r.concepto_id === 'b' && r.proyecto_id === 'p1' && r.pagado === true && r.caja_id === 'cj2' && r.fecha === HOY, 'registrar: guarda monto sumado, concepto, partida, caja Mi bolsa y fecha de hoy');
    await p.click('#p-gastos'); await p.waitForSelector('.mov:has-text("Cemento gris")'); ok(true, 'lo registrado se ve de inmediato en la lista');
    // Raya con lo que se le debe
    await p.click('#mas'); await p.click('.hoja .chip:has-text("Raya")'); await p.selectOption('.hoja select[aria-label="Persona"]', 't1');
    ok(/Le debes \$500\.00/.test(await p.innerText('.hoja .pista')) && await p.inputValue('#r-monto') === '500', 'raya: dice cuánto se le debe esta semana y lo pone');
    await p.click('.hoja .botones >> text=Guardar y otro'); await p.waitForFunction(() => document.querySelector('#r-monto').value === '');
    r = (await ultima(p, 'registrar_gasto')).p; ok(r.tipo === 'raya' && r.trabajador_id === 't1' && r.monto === 500, 'raya: se guarda a la persona; «Guardar y otro» deja la hoja lista');
    await p.click('.hoja .chip:has-text("Anticipo")'); await p.selectOption('.hoja select[aria-label="Persona"]', 't2'); ok(/Trato de \$5,000\.00: le has dado \$320\.00, faltan \$4,680\.00/.test(await p.innerText('.hoja .pista')), 'anticipo: muestra el trato');
    await p.fill('#r-monto', '1000'); await p.click('.hoja .botones >> text=Guardar >> nth=0'); await p.waitForSelector('.hoja', { state: 'detached' });
    r = (await ultima(p, 'registrar_gasto')).p; ok(r.tipo === 'abono' && r.trabajador_id === 't2' && r.monto === 1000, 'anticipo a un trato que ya tiene pagos se guarda como abono');
    // Dictado
    await p.click('#opciones'); await p.click('.hoja >> text=Dictar varias cosas'); await p.waitForSelector('#dictado');
    await p.fill('#dictado', 'gasolina 100, medio día de José, estructura al 40%'); await p.click('.hoja >> text=Revisar'); await cap(p, 'dictado', false);
    ok((await p.locator('.item').count()) === 3 && /Guardar estas 3 · \$100\.00/.test(await p.innerText('.hoja .btn:has-text("Guardar")')), 'dictado: «Esto entendí» con cada cosa y el total');
    await p.click('.hoja .btn:has-text("Guardar estas")'); await p.waitForSelector('.hoja', { state: 'detached' });
    ok((await ultima(p, 'registrar_gasto')).p.concepto === 'Gasolina' && (await llamadas(p, 'upsert', 'asistencias')).pop()[0].valor === 0.5 && (await llamadas(p, 'insert', 'avances_obra')).pop()[0].avance === 40, 'dictado: guarda el gasto, la asistencia y el avance');
    // Raya de la semana
    await p.click('#opciones'); await p.click('.hoja >> text=Raya de la semana'); await p.waitForSelector('.raya-f'); await cap(p, 'raya', false);
    const lunes = await p.evaluate(() => { const d = new Date(); if (d.getDay() === 0) d.setDate(d.getDate() - 1); d.setDate(d.getDate() - ((d.getDay() + 6) % 7)); return d.toLocaleDateString('en-CA'); });
    const dia = p.locator('.raya-f:has-text("José") .dia-b').first(); await dia.click(); await p.waitForFunction(() => document.querySelector('.raya-f .dia-b').textContent.includes('✓'));
    ok((await llamadas(p, 'upsert', 'asistencias')).pop()[0].fecha === lunes, 'raya: tocar un día lo marca al instante');
    ok(await sinDesborde(p), 'raya en celular: todo cabe');
    await p.goBack(); await p.waitForSelector('.hoja', { state: 'detached' });
    // Corregir y cancelar
    await p.click('#p-gastos'); await p.click('.mov:has-text("Cemento") >> nth=-1'); await p.click('.hoja >> text=Corregir'); await p.waitForSelector('.hoja h2:has-text("Corregir")');
    await p.fill('.hoja label:has-text("Monto") input', '2100'); await p.click('.hoja >> text=Guardar cambios'); await p.waitForSelector('.hoja', { state: 'detached' });
    r = (await ultima(p, 'corregir_gasto')).p; ok(r.id === 'c2' && r.monto === 2100 && Object.keys(r).length === 2, 'corregir: manda solo lo que cambió');
    await p.click('.mov:has-text("Lámina")'); await p.click('.hoja >> text=Cancelar gasto'); await p.fill('.hoja input', 'Repetido'); await p.click('.hoja >> text=Sí, cancelarlo'); await p.waitForSelector('.hoja', { state: 'detached' });
    r = await ultima(p, 'cancelar_gasto'); ok(r.p_id === 'c1' && r.p_motivo === 'Repetido', 'cancelar: pide confirmar y guarda el motivo');
    // Presupuesto
    await p.click('#p-partidas'); await p.click('text=Editar presupuesto'); await p.waitForSelector('.pres-cap'); await cap(p, 'presupuesto', false);
    await p.fill('.pres-r input[aria-label="Cantidad"] >> nth=0', '200'); await p.click('.hoja >> text=Guardar presupuesto'); await p.click('.hoja >> text=Sí, guardar'); await p.waitForSelector('.hoja', { state: 'detached' });
    r = (await ultima(p, 'guardar_presupuesto')).p; ok(r.proyecto_id === 'p1' && r.capitulos[0].partidas[0].cantidad === 200 && r.capitulos[0].partidas[0].origen === 'r1', 'presupuesto: se guarda completo como versión nueva, sin perder de dónde viene cada renglón');
    // Mandar
    await p.click('#opciones'); await p.click('.hoja >> text=Mandar desglose'); await p.waitForSelector('.vista-texto');
    ok(/^\*Plaza Norte\*/.test(await p.innerText('.vista-texto')) && /Total gastado/.test(await p.innerText('.vista-texto')), 'mandar: arma el texto para WhatsApp'); await p.goBack(); await p.close();
    // Sin señal: se queda en el celular, sobrevive a cerrar la app y se sube sola
    p = await abrir({ ancho: 320 }); await p.waitForSelector('.cifra'); await entrar(p, 'Plaza Norte'); await p.evaluate(() => { window.__falla = ['rpc']; });
    await p.click('#mas'); await p.fill('#r-monto', '75'); await p.fill('#r-que', 'Clavos'); ok(await sinDesborde(p), 'registrar a 320 px: todo cabe');
    await p.click('.hoja .botones >> text=Guardar >> nth=0'); await p.waitForSelector('.nota-flota:has-text("Guardado en tu celular")'); await p.waitForSelector('#franja:has-text("1 captura por subir")');
    await p.addInitScript(() => { window.__falla = ['rpc']; }); await p.reload(); await p.waitForSelector('#franja:has-text("1 captura por subir")'); await p.click('#p-gastos'); await p.waitForSelector('.mov:has-text("Clavos") >> text=Por subir'); ok(true, 'sin señal: lo capturado sigue ahí después de cerrar la app');
    await p.evaluate(() => { window.__falla = null; }); await p.click('#franja'); await p.click('.hoja >> text=Intentar ahora'); await p.waitForSelector('#franja', { state: 'hidden' });
    ok((await rpc(p, 'registrar_gasto')).filter((x) => x.p.concepto === 'Clavos').length === 1, 'con señal: se sube una sola vez'); await p.close();
  }, async guardado() {
    const sw = String(leer('sw.js')), anotados = Object.fromEntries([...sw.matchAll(/'([^']+)': '([0-9a-f]{16})'/g)].map((x) => [x[1], x[2]]));
    const usados = [], seguir = (f) => { if (usados.includes(f)) return; usados.push(f); for (const m of String(leer(f)).matchAll(/from '(\.[^']+)'/g)) seguir(path.posix.join(path.posix.dirname(f), m[1])); }; seguir('main.js');
    ok([...usados, 'index.html', 'ui/estilos.css', 'manifest.json'].every((f) => anotados[f] === huella(leer(f))), 'para publicar: huellas al día (si falla, corre herramientas/version.mjs)');
    ok(sw.match(/VERSION = '(\d+)'/)[1] === String(leer('main.js')).match(/VERSION = '(\d+)'/)[1], 'versión igual en main.js y sw.js');
    ok(String(leer('index.html')).match(LIBRERIA)[0] === sw.match(LIBRERIA)[0], 'la librería guardada es la misma que usa la app');
    const ctx = await contexto({ sw: 'allow' }), p = await abrir({ ctx }); await p.waitForSelector('.cifra');
    await p.waitForFunction(async () => navigator.serviceWorker.controller && (await (await caches.open('co3-libs-v1')).keys()).length === 1, null, { timeout: 15000 });
    await ctx.setOffline(true); await p.reload(); await p.waitForSelector('.obra-t'); ok(await p.locator('.obra-t').count() === 4, 'sin internet: con haberla abierto una sola vez, la app abre completa desde el celular'); await ctx.setOffline(false); await ctx.close();
    danar = 'ui/piezas.js'; const c2 = await contexto({ sw: 'allow' }), p2 = await abrir({ ctx: c2 }); await p2.waitForSelector('.cifra'); await p2.waitForTimeout(1200);
    ok(await p2.evaluate(async () => !(await caches.keys()).some((x) => x.startsWith('co3-v')) && !navigator.serviceWorker.controller), 'publicación a medias: no se guarda una versión mezclada'); danar = null;
    await p2.reload(); await p2.waitForFunction(() => navigator.serviceWorker.controller, null, { timeout: 15000 }); ok(true, 'al completarse la publicación, la siguiente vez sí se instala'); await c2.close();
  } };
  for (const [nombre, parte] of Object.entries(partes)) if (!solo || solo === nombre) await parte();
  ok(errores.length === 0, 'sin errores en la página' + (errores.length ? ': ' + errores.join(' | ') : ''));
  console.log(total + ' pruebas de pantallas v3 OK'); await nav.close(); servidor.close();
})().catch((e) => { console.error(e.message, (global.__errores || []).join(' | ')); process.exit(1); });
