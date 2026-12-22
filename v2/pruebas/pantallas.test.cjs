// Prueba las pantallas v2 en Chromium con una base falsa (la lógica de dinero se prueba aparte en SQL).
// Uso: node v2/pruebas/pantallas.test.cjs
const http = require('http'), fs = require('fs'), path = require('path');
const { chromium } = require('playwright');
const raiz = path.join(__dirname, '..');

const FALSO = `
window.__llamadas = [];
window.__db = { empresas: [], proyectos: [], locales: [], cajas: [], proveedores: [], materiales: [], cambios: [], compra_lineas: [], conceptos_obra: [{ id: 'k1', proyecto_id: '*', nombre: 'Concreto', etapa: 'obra_negra', orden: 3 }], v_costo_etapa: [], v_costo_concepto: [],
  v_proyecto_finanzas: [], v_cajas_saldo: [], v_existencias: [], v_costo_local: [], v_compras_resumen: [],
  v_contratos_saldo: [], contratos_mano_obra: [], pagos_mano_obra: [], trabajadores: [], prestamos: [],
  v_avance_concepto: [], v_avance_proyecto: [], avances_obra: [], presupuestos: [], partidas: [], v_partidas_detalle: [], generadores: [], insumos_apu: [], pagos: [], v_prestamos_saldo: [], fotos_obra: [], tareas_obra: [], planos_obra: [], tramites_obra: [], asistencias: [], v_contratos_proveedor: [], contratos_proveedor: [] };
window.__sesion = window.__sesionInicial;
function consulta(tabla) {
  let filas = () => (window.__db[tabla] || []).slice(), filtros = [], unico = false, ins = null, upd = null;
  const api = {
    select() { return api; }, order() { return api; }, limit() { return api; },
    eq(c, v) { filtros.push((r) => r[c] === v || r[c] === '*'); return api; }, in(c, v) { filtros.push((r) => v.includes(r[c])); return api; }, neq(c, v) { filtros.push((r) => r[c] !== v); return api; }, is(c, v) { filtros.push((r) => r[c] == v); return api; },
    maybeSingle() { unico = true; return api; },
    insert(x) { ins = Array.isArray(x) ? x : [x]; return api; },
    update(x) { upd = x; return api; },
    delete() { upd = {}; return api; },
    upsert(x) { ins = Array.isArray(x) ? x : [x]; return api; },
    then(ok, mal) {
      if (upd) { const d = filas().filter((r) => filtros.every((f) => f(r))); d.forEach((r) => Object.assign(r, upd));
        window.__llamadas.push(['update', tabla, upd]); return Promise.resolve({ data: d, error: null }).then(ok, mal); }
      if (ins) { ins.forEach((r) => { r.id = r.id || crypto.randomUUID(); (window.__db[tabla] ||= []).push(r); });
        window.__llamadas.push(['insert', tabla, ins]); return Promise.resolve({ data: ins, error: null }).then(ok, mal); }
      let d = filas().filter((r) => filtros.every((f) => f(r)));
      const res = { data: unico ? (d[0] || null) : d, error: null };
      return (window.__tardaDatos ? new Promise((r) => setTimeout(() => r(res), 600)) : Promise.resolve(res)).then(ok, mal);
    },
  };
  return api;
}
window.supabase = { createClient: () => ({
  auth: { getSession: async () => ({ data: { session: window.__sesion } }), onAuthStateChange() {},
          signInWithOtp: async () => ({ error: null }) },
  from: consulta,
  storage: { from: () => ({
    createSignedUrl: async (ruta) => { window.__llamadas.push(['firmar', ruta]); return { data: { signedUrl: 'about:blank#' + ruta }, error: null }; },
    upload: async (ruta) => { window.__llamadas.push(['upload', ruta]); return { data: { path: ruta }, error: null }; },
    createSignedUrls: async (rutas) => ({ data: rutas.map(() => ({ signedUrl: 'data:image/gif;base64,R0lGODlhAQABAIAAAP///wAAACwAAAAAAQABAAACAkQBADs=' })), error: null }) }) },
  rpc: async (fn, args) => { window.__llamadas.push(['rpc', fn, args]); return { data: 'x', error: null }; },
}) };`;

const servidor = http.createServer((req, res) => {
  const url = req.url.split('?')[0];
  if (url.includes('supabase-js')) { res.setHeader('content-type', 'text/javascript'); return res.end(FALSO); }
  const archivo = path.join(raiz, url === '/' ? 'index.html' : url);
  if (!archivo.startsWith(raiz) || !fs.existsSync(archivo)) { res.statusCode = 404; return res.end(); }
  res.setHeader('content-type', archivo.endsWith('.js') ? 'text/javascript' : 'text/html');
  res.end(fs.readFileSync(archivo));
});

const cap = async (pg, nombre) => { if (process.env.CAPTURAS) { await pg.waitForTimeout(250); await pg.screenshot({ path: `${process.env.CAPTURAS}/${nombre}.png`, fullPage: true }); } };
let n = 0; const ok = (c, m) => { if (!c) throw new Error('FALLÓ: ' + m); n++; console.log('OK ', m); };

(async () => {
  await new Promise((r) => servidor.listen(0, r));
  const base = `http://127.0.0.1:${servidor.address().port}/`;
  const nav = await chromium.launch();
  const errores = [];
  const pagina = async (sesion, voz, ls) => {
    const p = await nav.newPage({ viewport: { width: 390, height: 844 } });
    p.on('pageerror', (e) => { errores.push(e.message); console.log('ERROR PÁGINA:', e.message); });
    await p.route('**/cdn.jsdelivr.net/**', (r) => r.fulfill({ contentType: 'text/javascript', body: FALSO }));
    await p.addInitScript(([s, v, l]) => {
      window.__sesionInicial = s;
      if (l) localStorage.setItem('co2:volverA', JSON.stringify({ ...l, t: Date.now() }));
      if (v) {
        const Falso = class { start() { setTimeout(() => { this.onresult({ results: [[{ transcript: v }]] }); this.onend(); }, 10); } };
        Object.defineProperty(window, 'SpeechRecognition', { value: Falso, configurable: true, writable: true });
      }
    }, [sesion, voz, ls]);
    await p.goto(base); return p;
  };

  // 1. Sin sesión: pide entrar.
  let p = await pagina(null);
  await p.waitForSelector('text=Mandar enlace');
  ok(await p.isVisible('text=Mandar enlace'), 'sin sesión se ve la pantalla de entrar');
  await p.close();

  // 2. Primera vez: entra directo con proyecto de prueba.
  p = await pagina({ user: { id: 'u1' } });
  await p.waitForSelector('#app >> text=Calendario de obra');
  const ins = await p.evaluate(() => window.__llamadas.filter((x) => x[0] === 'insert').map((x) => x[1] + ':' + x[2].length));
  ok(ins.join() === 'empresas:1,proyectos:1,cajas:1', 'primera vez entra directo: crea proyecto de prueba y caja');

  // 3. Inicio: negativos en rojo.
  await p.evaluate(() => {
    const e = window.__db.empresas[0], pr = window.__db.proyectos[0];
    window.__db.v_proyecto_finanzas.push({ proyecto_id: pr.id, pagado: 5400, por_pagar: -200, comprometido: 5200, recibido: 5000, presupuesto_base: 0, cambios_aprobados: 0, cambios_pendientes: 0, presupuesto_vigente: 0 });
    window.__db.v_cajas_saldo.push({ empresa_id: e.id, caja_id: window.__db.cajas[0].id, nombre: 'Caja grande', tipo: 'grande', saldo: -400 });
  });
  await p.click('nav >> text=Más').then(() => p.click('.panel-menu >> text=Corte del día')); await p.click('nav >> text=Inicio');
  await p.waitForSelector('text=Requiere tu atención');
  ok(await p.locator('.neg', { hasText: '−$200.00' }).count() === 1, 'por pagar negativo se ve en rojo (−$200.00)');
  ok(await p.locator('.neg', { hasText: '−$400.00' }).count() === 1, 'caja en negativo se ve en rojo (−$400.00)');

  await p.evaluate(() => {
    const pr = window.__db.proyectos[0]; pr.m2_construccion = 200;
    window.__db.cambios.push({ proyecto_id: pr.id, descripcion: 'Ventana extra', importe: 2000, estado: 'aprobado' }, { proyecto_id: pr.id, descripcion: 'Muro divisorio', importe: 5000, estado: 'pendiente' });
    window.__db.proveedores.push({ id: 'pv1', empresa_id: window.__db.empresas[0].id, nombre: 'Ferretería Centro' });
    window.__db.v_compras_resumen.push({ compra_id: 'c1', proyecto_id: pr.id, proveedor_id: 'pv1', fecha: '2026-11-25', comprometido: 2500, recibido: 2500, pagado: 1000, por_pagar: 1500, anticipo_sin_recibir: 0 },
      { compra_id: 'c2', proyecto_id: pr.id, proveedor_id: 'pv1', fecha: '2026-11-02', comprometido: -258.72, recibido: -258.72, pagado: -258.72, por_pagar: 0, anticipo_sin_recibir: 0 });
    window.__db.compra_lineas.push({ compra_id: 'c1', descripcion: 'Cemento gris', local_id: null }, { compra_id: 'c2', descripcion: 'Devolución kit', local_id: null });
  });
  await p.click('nav >> text=Más').then(() => p.click('.panel-menu >> text=Corte del día')); await p.click('nav >> text=Inicio');
  await p.click('nav >> text=Más').then(() => p.click('.panel-menu >> text=Corte del día')); await p.click('nav >> text=Inicio');
  await p.waitForSelector('summary:has-text("Proveedores")');
  ok((await p.textContent('.kpis')).includes('$26.00'), 'costo por m² arriba: $5,200 / 200 m² = $26.00');
  ok(await p.isVisible('text=1 cambio(s) por aprobar') && await p.isVisible('text=1 compra(s) por pagar'), 'alertas reales: cambios por aprobar y compras por pagar');
  if (process.env.CAPTURAS) {
    await p.screenshot({ path: process.env.CAPTURAS + '/v2_celular.png', fullPage: true });
    await p.setViewportSize({ width: 1366, height: 900 }); await p.waitForTimeout(200);
    await p.screenshot({ path: process.env.CAPTURAS + '/v2_computadora.png', fullPage: true });
    await p.setViewportSize({ width: 390, height: 844 });
  }

  // Barra de abajo: solo texto (Inicio, Avance, micrófono, Ticket, Corte).
  ok((await p.locator('nav#nav button').allInnerTexts()).map((t) => t.trim()).filter((x) => x && x !== '✎').join('|') === 'Inicio|Dinero|+|Obra|Más', 'barra de abajo: Inicio, Dinero, +, Obra, Más');
  await p.click('nav .mas'); await p.waitForSelector('.hoja'); await cap(p, 'hoja_mas'); await p.click('.velo', { position: { x: 10, y: 10 } });
  // Módulos: 4 rectángulos que se despliegan.
  ok(await p.locator('.mod summary').count() === 4, 'módulos: Control, Planeación, Documentación, Comunicación');
  await p.click('summary:has-text("Documentación")');
  await p.click('summary:has-text("Comunicación")'); await p.waitForTimeout(700);
  ok(await p.evaluate(() => { const r = [...document.querySelectorAll('.mod')].find((d) => d.open && d.textContent.includes('Comunicación')).getBoundingClientRect(); return r.bottom <= innerHeight - 64 + 1; }),
     'al abrir un módulo la pantalla se recorre para verlo completo');
  ok(!(await p.isVisible('text=RFIs y cambios')) && await p.isVisible('.mod button:has-text("Reporte en PDF")'), 'módulo se despliega y oculta lo pendiente (RFIs)');
  // Corte del día y botón atrás.
  await p.evaluate(() => { window.__db.v_compras_resumen.push({ compra_id: 'c3', proyecto_id: window.__db.proyectos[0].id, proveedor_id: 'pv1', fecha: new Date().toLocaleDateString('en-CA'), comprometido: 800, pagado: 500, por_pagar: 300 }); });
  await p.click('nav >> text=Más').then(() => p.click('.panel-menu >> text=Corte del día'));
  await p.waitForSelector('text=Compras de hoy');
  await cap(p, 'corte');
  ok(await p.isVisible('text=Ferretería Centro') && (await p.textContent('.kpis')).includes('$800.00'), 'corte del día: suma solo las compras de hoy ($800)');
  await p.evaluate(() => { window.__tardaDatos = true; });
  await p.goBack();
  await p.waitForTimeout(40);
  ok(await p.isVisible('text=Requiere tu atención') && !(await p.isVisible('text=Compras de hoy')), 'atrás: la pantalla anterior aparece al instante, sin brinco');
  await p.evaluate(() => { window.__tardaDatos = false; });
  await p.waitForSelector('text=Requiere tu atención');
  ok(await p.isVisible('#app >> text=Calendario de obra'), 'atrás regresa a Inicio en vez de salir de la app');

  ok(await p.locator('#titulo select').count() === 0, 'inicio: el proyecto se elige con el menú de la app, no el del teléfono');
  await p.click('.sel-proy'); await p.click('.menu-proy .nuevo');
  await p.waitForSelector('text=Guardar proyecto');
  ok(await p.evaluate(() => document.querySelector('.menu-proy button').textContent.includes('Nuevo proyecto')), 'menú de proyectos: lo primero es "Nuevo proyecto"');
  await p.fill('input[placeholder^="Ej. Casa"]', 'Casa Juárez'); await p.fill('input[placeholder^="m² de construcción"]', '120');
  await p.context().grantPermissions(['geolocation']); await p.context().setGeolocation({ latitude: 20.6597, longitude: -103.3496 });
  await p.route('**/nominatim.openstreetmap.org/**', (r) => r.fulfill({ contentType: 'application/json', body: JSON.stringify({ address: { road: 'Av. Juárez', house_number: '100', neighbourhood: 'Centro', city: 'Guadalajara', state: 'Jalisco', postcode: '44100' } }) }));
  await p.click('button:has-text("Mi ubicación actual")'); await p.waitForTimeout(800);
  ok((await p.inputValue('input[placeholder^="Calle, número"]')) === 'Av. Juárez 100, Centro, Guadalajara, Jalisco, 44100' && await p.isVisible('text=Ver en Google Maps'), 'nuevo proyecto: mi ubicación actual llena la dirección y liga a Google Maps');
  await p.click('button:has-text("Guardar proyecto")'); await p.waitForTimeout(400);
  ok(await p.evaluate(() => window.__llamadas.some((x) => x[0] === 'insert' && x[1] === 'proyectos' && x[2][0].nombre === 'Casa Juárez' && x[2][0].m2_construccion === 120 && x[2][0].tipo_obra === 'Casa habitación' && x[2][0].latitud > 20 && x[2][0].ubicacion.startsWith('Av. Juárez'))), 'nuevo proyecto: guarda nombre, dirección con ubicación, tipo de obra y m²');
  await p.waitForSelector('text=Conceptos de Casa Juárez');
  ok(await p.isVisible('text=+ Agregar concepto'), 'nuevo proyecto: al crearlo abre su edición con conceptos');
  ok(await p.locator('text=Editar nombre, m² y dirección de este proyecto').count() === 1, 'proyectos: solo se ve el proyecto abierto');
  await p.click('#titulo .sel-proy'); await p.click('.menu-proy button:has-text("Proyecto de prueba")'); await p.waitForSelector('text=Conceptos de Proyecto de prueba');
  ok(await p.isVisible('text=Guardar cambios'), 'proyectos: se ve la lista con m² editables');
  await p.click('nav >> text=Inicio');
  // 4. Compra: no guarda si falta algo; luego manda todo en un solo paso.
  await p.click('nav .mas').then(() => p.click('.hoja >> text=Compra de material'));
  await p.waitForSelector('text=Guardar compra');
  await p.click('text=Guardar compra');
  ok((await p.textContent('.error')).includes('qué compraste'), 'sin datos no guarda y dice qué falta');
  await p.fill('input[placeholder="Ej. Cemento gris"]', 'Cemento');
  await p.locator('label:has-text("Cantidad") input').fill('10');
  await p.locator('label:has-text("PU") input').fill('250');
  await p.locator('label:has-text("Proveedor") input').fill('Ferretería Centro');
  await p.locator('label:has-text("¿Ya llegó?") select').selectOption('si'); await p.locator('label:has-text("¿Lo pagaste?") select').selectOption('parte');
  await p.locator('label:has-text("¿Cuánto pagaste?") input').fill('1000');
  // Listas desplegables con sugerencias: unidad y proveedor.
  await p.locator('label:has-text("Unidad") .combo-flecha').click();
  ok(await p.isVisible('.combo-lista button:has-text("bulto")'), 'compra: Unidad es un desplegable con sugerencias');
  await p.click('.combo-lista button:has-text("bulto")');
  ok(await p.locator('label:has-text("Unidad") input').inputValue() === 'bulto', 'compra: elegir una sugerencia llena el campo');
  ok(await p.locator('label:has-text("Proveedor") .combo-flecha').count() === 1, 'compra: Proveedor también es desplegable (y deja escribir uno nuevo)');
  ok(await p.locator('label:has-text("Los precios") select option').count() === 2, 'compra: IVA es un desplegable');
  ok(await p.locator('#app .micbtn').count() === 0, 'compra: sin micrófono arriba (solo el de la barra)');
  ok(await p.isVisible('text=Tomar foto') && await p.isVisible('text=De la galería'), 'compra: foto del ticket con cámara o galería');
  await p.setInputFiles('input[data-foto=galeria]', { name: 't.png', mimeType: 'image/png', buffer: Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8DwHwAFBQIAX8jx0gAAAABJRU5ErkJggg==', 'base64') });
  ok((await p.textContent('.grande')).includes('$2,500.00'), 'total del ticket: $2,500.00');
  await p.click('text=Guardar compra');
  await p.waitForSelector('#app >> text=Calendario de obra');
  const rpc = await p.evaluate(() => window.__llamadas.find((x) => x[1] === 'registrar_compra_rapida')[2].p);
  ok(rpc.ya_llego === true && rpc.pago_monto === 1000 && rpc.caja_id && rpc.lineas[0].cantidad === 10 && rpc.lineas[0].precio_unitario === 250 && rpc.proveedor_nombre === 'Ferretería Centro',
     'manda compra con entrega, pago parcial de $1,000, caja y renglón');
  const ft = await p.evaluate(() => window.__llamadas.find((x) => x[1] === 'fotos_obra'));
  ok(ft && ft[2][0].tipo === 'ticket' && ft[2][0].compra_id === rpc.id, 'compra: la foto del ticket se sube ligada a la compra');
  ok(await p.evaluate(() => localStorage.getItem('co2:borrador_compra')) === null, 'al guardar se limpia el borrador');
  ok(await p.evaluate(() => document.documentElement.scrollWidth <= 390), 'en celular no hay desplazamiento horizontal');

  // 5. Materiales: usar en obra y pasar a otro local.
  await p.evaluate(() => {
    const e = window.__db.empresas[0], pr = window.__db.proyectos[0], l1 = { id: null };
    window.__db.materiales.push({ id: 'm1', empresa_id: e.id, nombre: 'Cemento', unidad: 'bulto' });
    window.__db.v_existencias.push({ proyecto_id: pr.id, local_id: l1.id, material_id: 'm1', comprado: 10, recibido_neto: 10, consumido: 0, merma: 0, existencia: 10 });
  });
  await p.evaluate((t) => { const d = [...document.querySelectorAll('.mod')].find((x) => x.querySelector('summary').textContent.includes(t)); if (!d.open) d.querySelector('summary').click(); }, 'Control'); await p.waitForTimeout(350); await p.click('.mod button:has-text("Materiales y compras")');
  await p.waitForSelector('td:has-text("Cemento")');
  await p.click('td:has-text("Cemento")');
  await p.fill('input[placeholder="Cantidad"]', '3');
  await p.click('text=Usar en obra');
  await p.waitForTimeout(300);
  const mov = await p.evaluate(() => window.__llamadas.find((x) => x[1] === 'movimientos_inventario'));
  ok(mov && mov[2][0].tipo === 'consumo' && mov[2][0].cantidad === 3, 'materiales: usar 3 bultos queda como consumo');
  // 6. Cajas: meter dinero.
  await p.click('nav >> text=Inicio'); await p.click('.rap:has-text("Pagos")'); await p.click('text=Ver cajas y meter dinero');
  await p.waitForSelector('text=Meter dinero (capital o préstamo)');
  await p.fill('input[placeholder="Monto"]', '50000');
  await p.click('button:has-text("Meter dinero")');
  await p.waitForTimeout(300);
  const ap = await p.evaluate(() => window.__llamadas.find((x) => x[1] === 'movimientos_caja'));
  ok(ap && ap[2][0].tipo === 'aportacion' && ap[2][0].monto === 50000, 'cajas: meter $50,000 queda como aportación (no gasto)');

  // 6b. Pagos a personas: lista compacta, comparativa, pago y alta.
  await p.evaluate(() => {
    const pr = window.__db.proyectos[0];
    window.__db.v_contratos_saldo.push({ contrato_id: 'k1', proyecto_id: pr.id, trabajador_id: 't1', trabajador: 'Juan Pérez', oficio: 'Maestro', forma_pago: 'dia',
      monto_contratado: 10000, pagado: 4000, falta: 6000, avance_pagado: 40, avance_real: 25, finiquitado: false, prestado: 1500 });
  });
  await p.click('nav >> text=Inicio');
  await p.waitForSelector('text=Requiere tu atención');
  ok((await p.textContent('.kpis')).includes('$5,800.00'), 'inicio: por pagar suma compras (−$200) + mano de obra ($6,000)');
  await p.click('.rap:has-text("Pagos")');
  await p.waitForSelector('text=Juan Pérez');
  ok(await p.isVisible('text=Maestro · Por día') && (await p.textContent('.per summary')).includes('$6,000.00'), 'pagos: renglón compacto con oficio, forma, dado y falta');
  await p.click('summary:has-text("Juan Pérez")');
    await cap(p, 'pagos');
ok(await p.isVisible('text=Le has dado más (40%) de lo que ha avanzado (25%)'), 'pagos: comparativa avance pagado vs real');
  await p.locator('.per[open] input[placeholder="Monto"]').fill('2000');
  await p.locator('.per[open] button:has-text("Registrar")').click();
  await p.waitForTimeout(300);
  const pg = await p.evaluate(() => window.__llamadas.find((x) => x[1] === 'pagos_mano_obra'));
  ok(pg && pg[2][0].contrato_id === 'k1' && pg[2][0].monto === 2000 && pg[2][0].tipo === 'abono' && pg[2][0].caja_id, 'pagos: abono de $2,000 desde caja');
  // Finiquito: pide confirmar con saldos; cancelar no registra nada ni cierra el contrato.
  await p.waitForTimeout(500);
  if (!(await p.locator('.per[open] input[placeholder="Monto"]').count())) await p.click('summary:has-text("Juan Pérez")');
  await p.locator('.per[open] select:has(option[value="finiquito"])').first().selectOption('finiquito');
  await p.locator('.per[open] input[placeholder="Monto"]').fill('1000');
  const antes = await p.evaluate(() => window.__llamadas.length);
  await p.locator('.per[open] button:has-text("Registrar")').click(); await p.waitForSelector('[role=dialog]:has-text("Confirmar finiquito")');
  ok(await p.isVisible('[role=dialog] >> text=Quedaría pendiente') && await p.isVisible('[role=dialog] >> text=Juan Pérez'), 'finiquito: muestra trabajador, proyecto y lo que quedaría pendiente');
  await p.click('[role=dialog] button:has-text("Cancelar")'); await p.waitForTimeout(300);
  ok(await p.evaluate((n0) => !window.__llamadas.slice(n0).some((x) => x[1] === 'pagos_mano_obra' || x[1] === 'contratos_mano_obra'), antes), 'finiquito: cancelar no registra pago ni cierra el contrato');
  await p.locator('.per[open] button:has-text("Registrar")').click(); await p.waitForSelector('[role=dialog]:has-text("Confirmar finiquito")');
  p.once('dialog', (d) => d.accept());
  await p.click('[role=dialog] button:has-text("Confirmar")'); await p.waitForTimeout(700);
  ok(await p.evaluate(() => window.__llamadas.some((x) => x[0] === 'rpc' && x[1] === 'registrar_finiquito' && x[2].p_contrato === 'k1' && x[2].p_monto === 1000 && x[2].p_caja && x[2].p_proyecto)), 'finiquito: pago y cierre salen en una sola operación (registrar_finiquito)');
  await p.click('summary:has-text("Agregar persona")');
  await p.fill('input[placeholder="Nombre"]', 'Pedro López');
  await p.fill('input[placeholder="Monto contratado (total)"]', '8000');
  await p.click('button:has-text("Agregar")');
  await p.waitForTimeout(300);
  const ct = await p.evaluate(() => window.__llamadas.find((x) => x[1] === 'contratos_mano_obra' && x[0] === 'insert'));
  ok(ct && ct[2][0].monto_contratado === 8000 && ct[2][0].forma_pago === 'destajo', 'pagos: agregar persona crea trabajador y contrato de $8,000');
  await p.evaluate(() => { window.__db.proveedores.push({ id: 'pvx', empresa_id: window.__db.empresas[0].id, nombre: 'Proveedor Cancelado' });
    window.__db.v_compras_resumen.push({ compra_id: 'cx', proyecto_id: window.__db.proyectos[0].id, proveedor_id: 'pvx', fecha: '2026-11-29', estado: 'cancelada', comprometido: 0, pagado: 0, por_pagar: 0 }); });
  await p.click('.pestanas >> text=Proveedores');
  await p.waitForSelector('summary:has-text("Ferretería Centro")');
  await cap(p, 'proveedores');
  ok(!(await p.textContent('#app')).includes('Proveedor Cancelado'), 'proveedores: no aparece quien solo tiene compras canceladas');
  ok((await p.textContent('summary:has-text("Ferretería Centro")')).includes('$1,800.00'), 'proveedores: Ferretería Centro debe $1,800 (1,500 + 300)');
  await p.click('summary:has-text("Ferretería Centro")');
  await p.locator('.per[open] button:has-text("Pagar")').first().click();
  await p.waitForTimeout(300);
  const pp = await p.evaluate(() => window.__llamadas.find((x) => x[1] === 'pagos' && x[0] === 'insert'));
  ok(pp && pp[2][0].compra_id && pp[2][0].monto > 0 && pp[2][0].caja_id && pp[2][0].metodo === 'efectivo', 'proveedores: pagar una compra queda ligado a la compra y a la caja');
  await p.evaluate(() => { window.__db.v_prestamos_saldo.push({ proyecto_id: window.__db.proyectos[0].id, fecha: '2026-11-20', trabajador: 'Juan Pérez', monto: 1500, tipo: 'prestamo' }); });
  await p.click('.pestanas >> text=Bitácora');
  await p.waitForSelector('text=Préstamo');
  await cap(p, 'bitacora');
  ok(await p.isVisible('.tag:has-text("Compra")') && await p.isVisible('text=Juan Pérez'), 'bitácora: junta compras, pagos y préstamos por día');

  // 6c. Avance de obra: calendario plan vs real, registro del día y % en Inicio.
  await p.evaluate(() => {
    const pr = window.__db.proyectos[0];
    window.__db.v_avance_concepto.push(
      { concepto_id: 'ac1', proyecto_id: pr.id, nombre: 'Excavación y cimentación', etapa: 'obra_negra', orden: 2, inicio_plan: '2026-11-01', fin_plan: '2026-11-10', avance_real: 100, avance_plan: 100, fin_real: '2026-11-09' },
      { concepto_id: 'ac2', proyecto_id: pr.id, nombre: 'Concreto', etapa: 'obra_negra', orden: 3, inicio_plan: '2026-11-20', fin_plan: '2026-12-05', avance_real: 20, avance_plan: 60 });
    window.__db.v_avance_proyecto.push({ proyecto_id: pr.id, avance_real: 60, avance_plan: 80, conceptos: 2 });
  });
  await p.click('nav >> text=Obra');
  await p.waitForSelector('text=Registrar avance de hoy');
  await cap(p, 'avance');
  ok(await p.isVisible('text=Terminado 09/11') && await p.isVisible('.tag.t3:has-text("Atrasado")'), 'avance: cimentación terminada y concreto atrasado (20% vs 60%)');
  ok((await p.textContent('.kpis')).includes('-20%'), 'avance: desvío del proyecto −20% (60 real vs 80 plan)');
  await p.setInputFiles('input[data-foto=camara]', { name: 'obra.png', mimeType: 'image/png', buffer: Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8DwHwAFBQIAX8jx0gAAAABJRU5ErkJggg==', 'base64') });
  await p.fill('input[placeholder="Nota de la foto (opcional)"]', 'colado de losa');
  await p.click('button:has-text("Subir foto")');
  await p.waitForTimeout(500);
  const fo = await p.evaluate(() => ({ up: window.__llamadas.findLast((x) => x[0] === 'upload'), ins: window.__llamadas.findLast((x) => x[1] === 'fotos_obra'), emp: window.__db.empresas[0].id }));
  ok(fo.up && fo.up[1].startsWith(fo.emp + '/') && fo.ins && fo.ins[2][0].tipo === 'avance' && fo.ins[2][0].nota === 'colado de losa' && fo.ins[2][0].ruta === fo.up[1],
     'avance: foto se sube a la carpeta de la empresa y queda registrada con su nota');
  await p.selectOption('.c select >> nth=1', 'ac2');
  await p.fill('input[placeholder="% acumulado (vacío = lo calcula la app)"]', '35');
  await p.fill('input[placeholder^="Qué se hizo"]', '2 m³');
  await p.click('button:has-text("Guardar avance")');
  await p.waitForTimeout(300);
  const av = await p.evaluate(() => window.__llamadas.find((x) => x[1] === 'avances_obra'));
  ok(av && av[2][0].concepto_id === 'ac2' && av[2][0].avance === 35 && av[2][0].hecho === '2 m³', 'avance: guarda 35% de Concreto con lo que se hizo');
  await p.click('nav >> text=Inicio');
  await p.waitForSelector('text=promedio por concepto');
  await p.waitForTimeout(1200);
  ok((await p.textContent('.kpis')).includes('60%') && await p.evaluate(() => document.querySelector('.barra i.llenar').style.width === '60%'), 'inicio: avance de obra 60% sale del calendario y la barra se llena');
  await p.click('.kpi:has-text("Avance de obra")'); await p.waitForTimeout(300);
  ok(await p.isVisible('text=Requiere tu atención'), 'inicio: el recuadro de avance solo marca, no abre otra pantalla');

  // 6d. Generadores y precio unitario sobre el presupuesto en borrador.
  await p.evaluate(() => {
    const pr = window.__db.proyectos[0];
    window.__db.presupuestos.push({ id: 'pr1', proyecto_id: pr.id, version: 1, nombre: 'Presupuesto', estado: 'borrador', archivado_en: null });
    window.__db.v_partidas_detalle.push({ partida_id: 'pa1', presupuesto_id: 'pr1', descripcion: 'Muro de block 15 cm', unidad: 'm²', concepto: 'Muros', etapa: 'obra_negra',
      cantidad: 0, precio_unitario: 0, importe: 0, cantidad_generada: 32.5, pu_apu: 321, materiales: 231, mano_obra: 90, orden: 0 });
    window.__db.generadores.push({ id: 'g1', partida_id: 'pa1', descripcion: 'Eje A y B', piezas: 2, largo: 5, ancho: null, alto: 2.5, cantidad: 25, orden: 0 });
    window.__db.insumos_apu.push({ id: 'i1', partida_id: 'pa1', tipo: 'material', descripcion: 'Block 15 cm', unidad: 'pza', cantidad: 13, precio: 12, importe: 156, orden: 0 });
  });
  await p.click('.rap:has-text("Generadores")');
  await p.waitForSelector('text=Muro de block 15 cm');
  await p.click('summary:has-text("Muro de block 15 cm")');
  await cap(p, 'generadores');
  ok(await p.isVisible('td:has-text("Eje A y B")') && await p.isVisible('text=material $231.00 · mano de obra $90.00'), 'generadores: se ven medidas y desglose del precio unitario');
  await p.fill('input[placeholder^="Eje o tramo"]', 'Eje 1');
  await p.fill('.medidas input[placeholder="Largo"]', '0'); await p.fill('.medidas input[placeholder="Alto"]', '2.5');
  await p.click('button:has-text("+ Agregar medida")'); await p.waitForSelector('text=Una medida en 0 deja la cantidad en 0');
  ok(true, 'generadores: una medida en 0 se rechaza con aviso');
  await p.fill('.medidas input[placeholder="Largo"]', '3'); await p.fill('.medidas input[placeholder="Alto"]', '2.5');
  await p.click('button:has-text("+ Agregar medida")');
  await p.waitForTimeout(300);
  const gm = await p.evaluate(() => window.__llamadas.find((x) => x[1] === 'generadores' && x[0] === 'insert'));
  ok(gm && gm[2][0].largo === 3 && gm[2][0].alto === 2.5 && gm[2][0].ancho === null && gm[2][0].piezas === 1, 'generadores: agrega medida 1 × 3 × 2.5 (sin ancho)');
  ok(await p.evaluate(() => [...document.querySelectorAll('details.per')].some((d) => d.open && d.textContent.includes('Generador (medidas)'))), 'generadores: tras agregar, el concepto sigue abierto');
  await p.waitForTimeout(300);
  await p.evaluate(() => { window.__llamadas.length = 0; });
  await p.fill('input[placeholder="Cantidad"]', '1'); await p.fill('input[placeholder="Precio unitario"]', '400');
  await p.click('button:has-text("Guardar a mano")'); await p.waitForTimeout(400);
  ok(await p.evaluate(() => window.__llamadas.some((x) => x[0] === 'update' && x[1] === 'partidas' && x[2].cantidad === 1 && x[2].precio_unitario === 400)), 'generadores: "Guardar a mano" guarda lo que escribes (1 × 400)');
  const ups = await p.evaluate(() => window.__llamadas.filter((x) => x[0] === 'update' && x[1] === 'partidas').map((x) => x[2]));
  ok(ups.some((u) => u.cantidad === 32.5) && ups.some((u) => u.precio_unitario === 321), 'generadores: cantidad (32.5 m²) y precio ($321) se aplican solos');
  // 6e. Tareas e incidencias.
  await p.evaluate(() => { window.__db.tareas_obra.push({ id: 't1', proyecto_id: window.__db.proyectos[0].id, tipo: 'incidencia', titulo: 'Fuga en baño', responsable: 'Plomero',
    prioridad: 'alta', estado: 'pendiente', fecha_limite: '2020-01-01', archivado_en: null }); });
  await p.click('nav >> text=Inicio'); await p.evaluate((t) => { const d = [...document.querySelectorAll('.mod')].find((x) => x.querySelector('summary').textContent.includes(t)); if (!d.open) d.querySelector('summary').click(); }, 'Planeación'); await p.waitForTimeout(350); await p.click('.mod button:has-text("Asignación de tareas")');
  await p.waitForSelector('text=Fuga en baño');
  await cap(p, 'tareas');
  ok(await p.isVisible('text=VENCIDA') && (await p.textContent('.kpis')).includes('1'), 'tareas: incidencia vencida y de alta prioridad se marca');
  await p.click('summary:has-text("Fuga en baño")'); await p.click('.per[open] .opciones button:has-text("Hecha")');
  await p.waitForTimeout(300);
  ok(await p.evaluate(() => window.__llamadas.some((x) => x[0] === 'update' && x[1] === 'tareas_obra' && x[2].estado === 'hecha')), 'tareas: se marca como hecha');
  await p.click('summary:has-text("Nueva tarea")'); await p.fill('input[placeholder="Qué hay que hacer o qué pasó"]', 'Comprar tinaco');
  await p.click('.per[open] button:has-text("Guardar")'); await p.waitForTimeout(300);
  ok(await p.evaluate(() => window.__llamadas.some((x) => x[0] === 'insert' && x[1] === 'tareas_obra' && x[2][0].titulo === 'Comprar tinaco' && x[2][0].prioridad === 'media')), 'tareas: nueva tarea con prioridad media por defecto');
  // 6f. Planos con versiones.
  await p.evaluate(() => { const pr = window.__db.proyectos[0];
    window.__db.planos_obra.push({ id: 'pl2', proyecto_id: pr.id, nombre: 'Planta arquitectónica', disciplina: 'arquitectonico', version: 2, ruta: 'e/p/2.pdf', notas: 'se movió el baño', fecha: '2026-11-20' },
      { id: 'pl1', proyecto_id: pr.id, nombre: 'Planta arquitectónica', disciplina: 'arquitectonico', version: 1, ruta: 'e/p/1.pdf', fecha: '2026-11-01' }); });
  await p.evaluate(() => { window.open = (u) => { window.__abierto = u; }; });
  await p.click('nav >> text=Inicio'); await p.evaluate((t) => { const d = [...document.querySelectorAll('.mod')].find((x) => x.querySelector('summary').textContent.includes(t)); if (!d.open) d.querySelector('summary').click(); }, 'Documentación'); await p.waitForTimeout(350); await p.click('.mod button:has-text("Control de versiones")');
  await p.waitForSelector('text=Planta arquitectónica');
  await cap(p, 'planos');
  ok(await p.locator('summary:has-text("Planta arquitectónica")').count() === 1 && await p.isVisible('text=v2 · 20/11 · se movió el baño'), 'planos: solo se ve la versión vigente (v2) con qué cambió');
  await p.click('summary:has-text("Planta arquitectónica") button:has-text("Ver")'); await p.waitForTimeout(200);
  ok((await p.evaluate(() => window.__abierto)).includes('e/p/2.pdf'), 'planos: Ver abre la versión vigente con enlace privado');
  await p.setInputFiles('input[data-archivo]', { name: 'Planta arquitectónica.pdf', mimeType: 'application/pdf', buffer: Buffer.from('%PDF-1.4') });
  ok(await p.inputValue('input[placeholder^="Nombre (ej."]') === 'Planta arquitectónica', 'planos: el nombre se llena con el del archivo');
  await p.click('button:has-text("Subir")'); await p.waitForTimeout(300);
  const pl = await p.evaluate(() => ({ up: window.__llamadas.findLast((x) => x[0] === 'upload'), ins: window.__llamadas.find((x) => x[1] === 'planos_obra'), emp: window.__db.empresas[0].id }));
  ok(pl.ins && pl.ins[2][0].nombre === 'Planta arquitectónica' && pl.ins[2][0].ruta === pl.up[1] && pl.up[1].startsWith(pl.emp + '/'), 'planos: sube el archivo a la carpeta de la empresa y registra la versión');
  // 6f2. Calendario de obra: mes con puntos por día y detalle del día.
  await p.evaluate(() => { const pr = window.__db.proyectos[0], f = new Date().toLocaleDateString('en-CA');
    window.__db.avances_obra.push({ proyecto_id: pr.id, fecha: f, concepto_id: 'k1', avance: 45, hecho: 'colado' });
    window.__db.fotos_obra.push({ id: 'fx', proyecto_id: pr.id, ruta: 'e/p/fx.jpg', nota: 'losa', fecha: f, tipo: 'avance' }); });
  await p.click('nav >> text=Inicio'); await p.click('#app button:has-text("Calendario de obra")');
  await p.waitForSelector('.cal-mes');
  await cap(p, 'calendario');
  ok(await p.locator('.dia.hoy .p-avance').count() === 1 && await p.locator('.dia.hoy .p-foto').count() === 1, 'calendario: el día de hoy marca avance y foto');
  ok(await p.isVisible('text=Concreto: 45% · colado') && await p.isVisible('figcaption:has-text("losa")'), 'calendario: el detalle del día muestra avances y fotos');
  await p.click('.pestanas >> text=Año');
  ok(await p.locator('.mesbtn.con').count() >= 1, 'calendario: vista de año marca los meses con registros');
  await p.click('.pestanas >> text=Semana');
  ok(await p.locator('.semdia').count() === 7, 'calendario: vista de semana con 7 días');
  await p.click('.pestanas >> text=Programa');
  await p.waitForSelector('.gantt-tabla');
  await cap(p, 'programa');
  ok(await p.locator('.gantt-barra').count() === 2 && await p.locator('.gantt-barra.atrasada').count() === 1, 'calendario: programa tipo Gantt con barras por concepto y atrasado en rojo');
  await p.click('button:has-text("Vista dinámica")'); await p.waitForSelector('.din');
  ok(await p.locator('.din-barra').count() === 2 && await p.isVisible('.din-etapa:has-text("Obra negra")') && await p.isVisible('text=Semana 1'), 'calendario: vista dinámica por etapas y semanas con barras de color');
  await p.click('.pestanas button:has-text("Meses")');
  ok(await p.isVisible('.din-cols >> text=nov'), 'calendario: vista dinámica por meses');
  await cap(p, 'dinamico');
  await p.click('button:has-text("← Calendario")'); await p.waitForSelector('.cal-mes');

  // 6f3. Proveedores por oficio en Inicio y permisos en Documentación.
  await p.click('nav >> text=Inicio'); await p.waitForSelector('#app >> text=Calendario de obra');
  await p.click('.proveedores > summary');
  ok(await p.isVisible('summary:has-text("Herrería")') && !(await p.isVisible('text=Costo por m² de construcción')), 'inicio: proveedores por oficio en lugar del costo por m²');
  await p.click('.giros summary:has-text("Herrería")'); await p.fill('.giros .per[open] input[placeholder="Nombre del proveedor"]', 'Herrería López');
  await p.fill('.giros .per[open] input[placeholder^="Presupuesto $"]', '20000'); await p.fill('.giros .per[open] input[placeholder^="Clave en Generadores"]', '001');
  await p.click('.giros .per[open] button:has-text("Agregar en Herrería")');
  await p.waitForTimeout(300);
  ok(await p.evaluate(() => window.__llamadas.some((x) => x[0] === 'insert' && x[1] === 'proveedores' && x[2][0].giro === 'herreria' && x[2][0].nombre === 'Herrería López')), 'inicio: agregar proveedor queda en su oficio');
  ok(await p.evaluate(() => window.__llamadas.some((x) => x[0] === 'insert' && x[1] === 'contratos_proveedor' && x[2][0].presupuesto === 20000 && x[2][0].clave === '001')), 'proveedor: presupuesto $20,000 ligado a la clave 001 de Generadores');
  await p.evaluate(() => { const pr = window.__db.proyectos[0]; window.__db.proveedores.push({ id: 'pvh', empresa_id: window.__db.empresas[0].id, nombre: 'Herrería Ruiz', giro: 'herreria', telefono: '3311' });
    window.__db.v_contratos_proveedor.push({ contrato_id: 'kh', proyecto_id: pr.id, proveedor_id: 'pvh', presupuesto: 20000, anticipo: 8000, pagado: 10000, saldo: 10000, clave: '001', extras: [{ campo: 'Plazo', valor: '3 semanas' }] }); });
  await p.click('nav >> text=Más').then(() => p.click('.panel-menu >> text=Corte del día')); await p.click('nav >> text=Inicio'); await p.waitForSelector('.proveedores');
  if (!(await p.evaluate(() => document.querySelector('.proveedores').open))) await p.click('.proveedores > summary');
  await p.click('.giros summary:has-text("Herrería")'); await p.click('summary:has-text("Herrería Ruiz")');
  ok(await p.locator('.saldo-caja b.rojo:has-text("$10,000.00")').first().isVisible() && await p.locator('text=3 semanas').count() === 1, 'proveedor: presupuesto, anticipo, saldo y campos extra');
  await cap(p, 'proveedores');
  const fichaR = p.locator('details[open]:has(> summary:has-text("Herrería Ruiz"))');
  await fichaR.locator('.tres input').nth(1).fill('12000'); await p.waitForTimeout(100);
  ok(await fichaR.locator('.saldo-caja b.rojo:has-text("$6,000.00")').isVisible(), 'proveedor: saldo automático al escribir el anticipo (20,000 − 12,000 − 2,000)');
  await fichaR.locator('button:has-text("Guardar")').first().click(); await p.waitForSelector('[role=dialog]:has-text("Confirmar anticipo")');
  ok(await p.isVisible('[role=dialog] >> text=Importe') && await p.isVisible('[role=dialog] >> text=Herrería Ruiz'), 'anticipo: pide confirmar con proyecto, proveedor e importe');
  { const sel = p.locator('[role=dialog] select'), no = await sel.locator('option').count(); await sel.selectOption({ index: no > 1 ? 1 : 0 }); }
  await p.click('[role=dialog] button:has-text("Confirmar")'); await p.waitForTimeout(400);
  ok(await p.evaluate(() => window.__llamadas.some((x) => x[0] === 'insert' && x[1] === 'pagos' && x[2][0].referencia === 'anticipo' && x[2][0].monto === 4000 && x[2][0].contrato_proveedor_id === 'kh')), 'proveedor: subir el anticipo de 8,000 a 12,000 registra 4,000 más');
  if (!(await p.evaluate(() => document.querySelector('.proveedores').open))) await p.click('.proveedores > summary');
  if (!(await p.evaluate(() => [...document.querySelectorAll('.giros > .per')].some((d) => d.open && d.textContent.includes('Herrería Ruiz'))))) await p.click('.giros summary:has-text("Herrería")');
  if (!(await p.isVisible('button:has-text("Ver partidas 001")'))) await p.click('summary:has-text("Herrería Ruiz")');
  await p.click('button:has-text("Ver partidas 001")'); await p.waitForSelector('text=Solo partidas del presupuesto 001');
  ok(await p.isVisible('button:has-text("Ver archivo del presupuesto de Herrería Ruiz")'), 'proveedor: el desglose en Generadores tiene su archivo');
  ok(true, 'proveedor: abre Generadores filtrado por su clave');
  await p.click('button:has-text("Ver todas")'); await p.click('nav >> text=Inicio'); await p.waitForSelector('.proveedores');
  await p.evaluate(() => { window.__db.tramites_obra.push({ id: 'tr1', proyecto_id: window.__db.proyectos[0].id, tipo: 'licencia', estado: 'aprobado', folio: 'LC-123',
    fecha_vencimiento: new Date(Date.now() + 10 * 864e5).toLocaleDateString('en-CA'), archivado_en: null }); });
  await p.click('nav >> text=Más').then(() => p.click('.panel-menu >> text=Corte del día')); await p.click('nav >> text=Inicio'); await p.waitForSelector('#app >> text=Calendario de obra');
  ok(await p.isVisible('text=Licencia de construcción por vencer'), 'inicio: avisa licencia por vencer');
  await p.evaluate((t) => { const d = [...document.querySelectorAll('.mod')].find((x) => x.querySelector('summary').textContent.includes(t)); if (!d.open) d.querySelector('summary').click(); }, 'Documentación'); await p.waitForTimeout(350); await p.click('.mod button:has-text("Permisos y licencias")');
  await p.waitForSelector('summary:has-text("CFE provisional de obra")');
  await cap(p, 'permisos');
  ok(await p.isVisible('summary:has-text("Sindicato")') && await p.isVisible('summary:has-text("IMSS")') && await p.isVisible('text=Folio LC-123 · vence en 10 día(s)'), 'permisos: lista de trámites (CFE, agua, sindicato, IMSS...) con folio y vencimiento');
  await p.click('summary:has-text("CFE provisional de obra")'); await p.locator('.per[open] input[placeholder="Folio o número"]').fill('CFE-77');
  await p.locator('.per[open] button:has-text("Guardar datos")').click(); await p.waitForTimeout(300);
  ok(await p.evaluate(() => window.__llamadas.some((x) => x[0] === 'insert' && x[1] === 'tramites_obra' && x[2][0].tipo === 'cfe' && x[2][0].folio === 'CFE-77' && x[2][0].dependencia === 'CFE')), 'permisos: guardar CFE con folio y dependencia');
  await p.click('summary:has-text("Licencia de construcción")');
  await p.setInputFiles('.per[open] input[data-foto=camara]', { name: 'lic.png', mimeType: 'image/png', buffer: Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8DwHwAFBQIAX8jx0gAAAABJRU5ErkJggg==', 'base64') });
  await p.locator('.per[open] button:has-text("Subir documento")').click(); await p.waitForTimeout(500);
  ok(await p.evaluate(() => window.__llamadas.some((x) => x[0] === 'insert' && x[1] === 'planos_obra' && x[2][0].tramite_id === 'tr1' && x[2][0].disciplina === 'permiso')), 'permisos: foto del permiso ligada al trámite');

  // 6h. Personal: asistencia de la semana y raya.
  await p.evaluate(() => { const e = window.__db.empresas[0].id; window.__db.trabajadores.push({ id: 'w1', empresa_id: e, nombre: 'Chuy', oficio: 'Peón', sueldo_diario: 450, archivado_en: null }); });
  await p.click('nav >> text=Más').then(() => p.click('.panel-menu >> text=Corte del día')); await p.click('nav >> text=Inicio'); await p.waitForSelector('summary:has-text("Personal")');
  await p.click('summary:has-text("Personal")');
  await cap(p, 'personal');
  ok(await p.locator('table.raya thead th.c').count() === 6, 'personal: tabla de lunes a sábado');
  await p.click('button[aria-label^="Chuy"] >> nth=0'); await p.click('.hoja >> text=Día completo'); await p.waitForTimeout(300);
  ok(await p.evaluate(() => window.__llamadas.some((x) => x[0] === 'insert' && x[1] === 'asistencias' && x[2][0].valor === 1 && x[2][0].trabajador_id === 'w1')), 'personal: tocar el día y elegir "Día completo"');
  await p.evaluate(() => { window.__llamadas.length = 0; });
  await p.click('button[aria-label^="Chuy"] >> nth=1'); await p.click('.hoja >> text=Medio día'); await p.waitForTimeout(300);
  ok(await p.evaluate(() => window.__llamadas.some((x) => x[1] === 'asistencias' && JSON.stringify(x[2]).includes('"valor":0.5'))), 'personal: opción "Medio día" guarda 0.5');
  await p.evaluate(() => { const pr = window.__db.proyectos[0].id; const d = [...document.querySelectorAll('table.raya thead th.c')].length;
    window.__db.asistencias.length = 0;
    const lunes = (() => { const x = new Date(); if (x.getDay() === 0) x.setDate(x.getDate() - 1); x.setDate(x.getDate() - ((x.getDay() + 6) % 7)); return x; })();
    [1, 1, 0.5].forEach((v, i) => { const f = new Date(lunes); f.setDate(lunes.getDate() + i); window.__db.asistencias.push({ proyecto_id: pr, trabajador_id: 'w1', fecha: f.toLocaleDateString('en-CA'), valor: v }); }); });
  await p.click('nav >> text=Más').then(() => p.click('.panel-menu >> text=Corte del día')); await p.click('nav >> text=Inicio'); await p.waitForSelector('summary:has-text("Personal")');
  ok((await p.textContent('.personal summary')).includes('$1,125.00'), 'personal: 2.5 días × $450 = $1,125 por pagar');
  const dia = new Date().getDay();
  if ([4, 5, 6].includes(dia)) ok(await p.isVisible('text=Para el sábado necesitas $1,125.00 para las rayas'), 'personal: jueves a sábado avisa cuánto sacar para rayas');

  // 6i. Nombre de la empresa editable en Inicio.
  await p.click('nav >> text=Inicio'); await p.waitForSelector('#app >> text=Calendario de obra');
  await p.click('#menu-gral'); await p.waitForSelector('.panel-menu');
  await p.click('.panel-menu summary:has-text("Editar nombres")');
  await p.fill('.panel-menu input[aria-label="Nombre de la empresa"]', 'Constructora Pérez');
  await p.fill('.panel-menu input[aria-label="Nombre para Pagos"]', 'Rayas y pagos');
  await p.click('.panel-menu button:has-text("Guardar nombres")'); await p.waitForTimeout(400);
  ok(await p.evaluate(() => window.__llamadas.some((x) => x[0] === 'update' && x[1] === 'empresas' && x[2].nombre === 'Constructora Pérez' && x[2].etiquetas.Pagos === 'Rayas y pagos')), 'menú ☰: cambia nombre de empresa y de secciones');
  ok((await p.textContent('#sub')).includes('Constructora Pérez') && await p.isVisible('.rap:has-text("Rayas y pagos")'), 'inicio: muestra los nombres nuevos');
  await p.click('#menu-gral'); await p.click('.panel-menu summary:has-text("Editar nombres")'); await p.waitForTimeout(200);
  ok(await p.evaluate(() => { const m = document.querySelector('.panel-menu'); return m.scrollHeight > m.clientHeight && getComputedStyle(document.body).overflow === 'hidden'; }), 'menú ☰: el panel se recorre y el fondo no se mueve');
  await p.click('.panel-menu button:has-text("Proyectos")'); await p.waitForSelector('text=+ Nuevo proyecto');
  ok(true, 'menú ☰: lleva a otras secciones');

  // 6j. Utilidad: tira en Inicio con ojito y sección en Control.
  await p.evaluate(() => { const pr = window.__db.proyectos[0]; pr.precio_venta = 30000; });
  await p.click('nav >> text=Más').then(() => p.click('.panel-menu >> text=Corte del día')); await p.click('nav >> text=Inicio'); await p.waitForSelector('#utilidad-tira'); await p.waitForTimeout(1100);
  const tu = await p.textContent('#utilidad-tira');
  ok(tu.includes('General36%$10,800'), 'utilidad: $30,000 venta − $19,200 gastado (compras + mano de obra + proveedor) = 36% y $10,800');
  await cap(p, 'utilidad_tira');
  await p.click('.ojo-ut'); await p.waitForTimeout(100);
  ok(await p.isVisible('#utilidad-tira') && (await p.textContent('#utilidad-tira')).trim() === '›' && await p.locator('.ut-mini .ut-bar i').count() === 2, 'utilidad: ojo cerrado deja solo las barras, sin letras ni cifras');
  await p.click('nav >> text=Más').then(() => p.click('.panel-menu >> text=Corte del día')); await p.click('nav >> text=Inicio'); await p.waitForSelector('#utilidad-tira'); await p.waitForTimeout(500);
  ok(!(await p.textContent('#utilidad-tira')).includes('%'), 'utilidad: oculta sigue oculta al volver a Inicio');
  await cap(p, 'utilidad_oculta');
  await p.evaluate((t) => { const d = [...document.querySelectorAll('.mod')].find((x) => x.querySelector('summary').textContent.includes(t)); if (!d.open) d.querySelector('summary').click(); }, 'Control'); await p.waitForTimeout(350); await p.click('.mod button:has-text("Utilidad")');
  await p.waitForSelector('text=Cifras de utilidad en Inicio');
  await p.click('.c.row button:has-text("Activar")'); await p.waitForSelector('.c.row button:has-text("Desactivar")');
  ok(true, 'utilidad: se vuelve a prender desde Control → Utilidad');
  ok(await p.isVisible('.ut-obra .verde:has-text("$10,800.00 (36%)")') && !(await p.isVisible('#utilidad-tira')), 'utilidad: sección en Control por obra (y la tira solo en Inicio)');
  await p.click('button:has-text("Solo porcentaje")');
  await p.click('nav >> text=Inicio'); await p.waitForSelector('#utilidad-tira'); await p.waitForTimeout(1100);
  ok(!(await p.textContent('#utilidad-tira')).includes('$'), 'utilidad: "Solo porcentaje" quita el monto de las tarjetas');
  await p.click('.flecha-ut'); await p.waitForSelector('text=Qué se ve en las tarjetas de Inicio');
  await p.click('button:has-text("gasto total")');
  await p.click('nav >> text=Inicio'); await p.waitForSelector('#utilidad-tira'); await p.waitForTimeout(1100);
  ok((await p.textContent('#utilidad-tira')).includes('General36%$19,200'), 'utilidad: la flecha lleva al panel y "gasto total" muestra lo gastado');
  await p.click('.flecha-ut'); await p.waitForSelector('text=Qué se ve en las tarjetas de Inicio'); await p.click('button:has-text("+ utilidad $")');
  const uo = p.locator('.ut-obra').first();
  await uo.locator('.tres input').nth(2).fill('20'); await p.waitForTimeout(100);
  ok(await uo.locator('.tres input').nth(1).inputValue() === '6000' && await p.isVisible('text=Para lograrlo puedes gastar hasta $24,000.00'), 'utilidad: 20% de $30,000 = $6,000 planeados; gasto máximo $24,000');
  await uo.locator('button:has-text("Guardar")').click(); await p.waitForTimeout(400);
  ok(await p.evaluate(() => window.__llamadas.some((x) => x[0] === 'update' && x[1] === 'proyectos' && x[2].utilidad_meta === 6000 && x[2].precio_venta === 30000)), 'utilidad: guarda venta y utilidad planeada');

  // 6g. Reporte en PDF.
  await p.evaluate(() => { window.print = () => { window.__impreso = true; }; });
  await p.click('nav >> text=Inicio'); await p.evaluate((t) => { const d = [...document.querySelectorAll('.mod')].find((x) => x.querySelector('summary').textContent.includes(t)); if (!d.open) d.querySelector('summary').click(); }, 'Comunicación'); await p.waitForTimeout(350); await p.click('.mod button:has-text("Reporte en PDF")');
  await p.waitForSelector('text=Avance por concepto');
  await cap(p, 'reporte');
  ok(await p.isVisible('text=Avance real') && await p.isVisible('text=Pendientes abiertos') && await p.isVisible('text=Concreto'), 'reporte: resumen, avance por concepto y pendientes');
  await p.click('button:has-text("Guardar PDF")');
  ok(await p.evaluate(() => window.__impreso === true), 'reporte: botón abre guardar como PDF');
  await p.close();

  // 7. Voz: llena el borrador y NO guarda.
  p = await pagina({ user: { id: 'u1' } }, '3 cubetas de pintura por 2700 en Comex, lo debo, ya llegó');
  await p.evaluate(() => { /* la base falsa se reinicia por página */ });
  await p.waitForSelector('#app >> text=Calendario de obra'); await p.click('nav .mas').then(() => p.click('.hoja >> text=Compra de material'));
  await p.click('.mic-flota');
  await p.waitForSelector('text=Borrador de voz');
  const v = await p.evaluate(() => JSON.parse(localStorage.getItem('co2:borrador_compra')));
  ok(v.lineas[0].descripcion === 'pintura' && v.lineas[0].precio_unitario === 900 && v.pago === 'no' && v.ya_llego === true && v.proveedor_nombre === 'Comex',
     'dictado llena el borrador: 3 cubetas a $900, no pagado, ya llegó, Comex');
  ok(await p.evaluate(() => !window.__llamadas.some((x) => x[0] === 'rpc')), 'el dictado no guarda nada solo');
  await p.close();

  p = await pagina({ user: { id: 'u1' } }, 'qué onda cómo estás');
  await p.waitForSelector('#app >> text=Calendario de obra'); await p.click('.mic-flota'); await p.waitForTimeout(400);
  ok(await p.isVisible('#app >> text=Calendario de obra') && !(await p.isVisible('text=Compra / ticket')), 'voz: si no entiende, se queda donde estás (no abre compras)');
  await p.close();
  // 9. Lectura de presupuesto (Excel → partidas, total, anticipo) y PDF (totales).
  p = await pagina({ user: { id: 'u1' } });
  await p.waitForSelector('#app >> text=Calendario de obra');
  const lec = await p.evaluate(() => window.__pruebas.analizarFilas([
    ['CONCRETOS RUVALCABA', null, null, null, null], ['Clave', 'Descripción', 'Unidad', 'Cantidad', 'P.U.', 'Importe'],
    ['1', 'Concreto f\'c 250 premezclado', 'm3', 20, 2500, 50000], ['2', 'Bombeo', 'servicio', 2, 25000, 50000],
    [null, 'Subtotal', null, null, null, 100000], [null, 'Total', null, null, null, '$100,000.00'], [null, 'Anticipo 30%', null, null, null, 30000]]));
  ok(lec.partidas.length === 2 && lec.total === 100000 && lec.anticipo === 30000 && lec.partidas[0].precio_unitario === 2500, 'leer Excel: 2 partidas, total $100,000 y anticipo $30,000');
  const lpdf = await p.evaluate(() => window.__pruebas.analizarTexto('Presupuesto\nConcreto 20 m3 ... 50,000.00\nTOTAL $100,000.00\nAnticipo $30,000.00'));
  ok(lpdf.total === 100000 && lpdf.anticipo === 30000, 'leer PDF: total y anticipo');
  ok(await p.evaluate(() => { const v = window.__pruebas.interpretarVoz('cámbiate a prueba'); return v.esOrden; }), 'voz: entiende "cámbiate a…" como orden');
  await p.close();

  // 8. Asistente de voz: órdenes, no solo compras.
  p = await pagina({ user: { id: 'u1' } }, 'enséñame las fotos de prueba del día 28');
  await p.waitForSelector('#app >> text=Calendario de obra'); await p.click('.mic-flota');
  await p.waitForSelector('.pestanas button.on:has-text("Día")');
  ok(await p.evaluate(() => /-28$/.test(document.querySelector('#titulo').textContent) || document.querySelector('#app').textContent.includes('28')), 'voz: "enséñame las fotos del día 28" abre el calendario en ese día');
  await p.close();
  p = await pagina({ user: { id: 'u1' } }, 'llévame a pagos');
  await p.waitForSelector('#app >> text=Calendario de obra'); await p.click('.mic-flota');
  await p.waitForSelector('.pestanas >> text=Proveedores');
  ok(true, 'voz: "llévame a pagos" abre Pagos');
  await p.close();
  const mic = async (pg) => { await pg.waitForSelector('#app >> text=Calendario de obra'); await pg.click('.mic-flota'); };
  p = await pagina({ user: { id: 'u1' } }, 'gasto de jal de tierra negra 150');
  await mic(p); await p.waitForSelector('#titulo:has-text("ompra")', { timeout: 8000 }).catch(() => {}); await p.waitForTimeout(900);
  ok(await p.evaluate(() => [...document.querySelectorAll('input')].some((i) => /jal de tierra negra/.test(i.value)) && [...document.querySelectorAll('input')].some((i) => i.value === '150')), 'voz: "gasto de jal de tierra negra 150" llena la compra (sin guardar)');
  await p.close();
  p = await pagina({ user: { id: 'u1' } }, 'avance de concreto 20 por ciento');
  await mic(p); await p.waitForSelector('[role=dialog]:has-text("Confirmar avance por voz")'); await p.click('[role=dialog] button:has-text("Confirmar")'); await p.waitForTimeout(500);
  ok(await p.evaluate(() => window.__llamadas.some((x) => x[0] === 'insert' && x[1] === 'avances_obra' && x[2][0].avance === 20)), 'voz: "avance de concreto 20 por ciento" registra 20 % con confirmación');
  await p.close();
  p = await pagina({ user: { id: 'u1' } }, 'pagale 150 a isaac');
  await p.evaluate(() => window.__db.trabajadores.push({ id: 't2', empresa_id: '*', nombre: 'Isaac Velasco', sueldo_diario: 400, archivado_en: null }));
  await mic(p); await p.waitForSelector('[role=dialog]:has-text("Confirmar abono por voz")'); await p.click('[role=dialog] button:has-text("Confirmar")'); await p.waitForTimeout(600);
  ok(await p.evaluate(() => window.__llamadas.some((x) => x[0] === 'insert' && x[1] === 'pagos_mano_obra' && x[2][0].monto === 150 && x[2][0].tipo === 'abono')), 'voz: "págale 150 a Isaac" registra el abono con confirmación');
  await p.close();
  p = await pagina({ user: { id: 'u1' } }, 'anota un gasto de jal de tierra negra ciento cincuenta pesos');
  await mic(p); await p.waitForSelector('#titulo:has-text("ompra")', { timeout: 8000 }).catch(() => {}); await p.waitForTimeout(900);
  ok(await p.evaluate(() => [...document.querySelectorAll('input')].some((i) => /jal de tierra negra/.test(i.value)) && [...document.querySelectorAll('input')].some((i) => i.value === '150')), 'voz: números en palabras ("ciento cincuenta") y "anota un gasto de…"');
  await p.close();
  p = await pagina({ user: { id: 'u1' } }, 'cuanto llevo gastado');
  await mic(p); await p.waitForSelector('text=Llevas gastado', { timeout: 8000 }).catch(() => {});
  ok(await p.isVisible('text=Llevas gastado'), 'voz: "cuánto llevo gastado" responde la cifra');
  await p.close();
  p = await pagina({ user: { id: 'u1' } });
  await p.waitForSelector('#app >> text=Calendario de obra'); await p.click('.escribir-flota'); await p.fill('.hoja input', 'cuanto llevo gastado'); await p.keyboard.press('Enter');
  await p.waitForSelector('text=Llevas gastado', { timeout: 8000 }).catch(() => {});
  ok(await p.isVisible('text=Llevas gastado'), 'escribir: la misma orden se puede escribir en vez de dictar');
  await p.close();
  p = await pagina({ user: { id: 'u1' } }, 'agrega a Puppy 250 por día');
  await mic(p); await p.waitForSelector('[role=dialog]:has-text("Confirmar alta por voz")'); await p.click('[role=dialog] button:has-text("Confirmar")'); await p.waitForTimeout(500);
  ok(await p.evaluate(() => window.__llamadas.some((x) => x[0] === 'insert' && x[1] === 'trabajadores' && x[2][0].nombre === 'Puppy' && x[2][0].sueldo_diario === 250)), 'voz/texto: "agrega a Puppy 250 por día" da de alta a la persona');
  await p.close();
  p = await pagina({ user: { id: 'u1' } }, 'págale 250 a puppy el sábado');
  await p.evaluate(() => window.__db.trabajadores.push({ id: 't3', empresa_id: '*', nombre: 'Puppy', sueldo_diario: 250, archivado_en: null }));
  await mic(p); await p.waitForSelector('[role=dialog]:has-text("Confirmar abono por voz")'); await p.click('[role=dialog] button:has-text("Confirmar")'); await p.waitForTimeout(600);
  ok(await p.evaluate(() => { const x = window.__llamadas.find((y) => y[0] === 'insert' && y[1] === 'pagos_mano_obra'); return x && x[2][0].monto === 250 && new Date(x[2][0].fecha + 'T12:00:00').getDay() === 6; }), 'voz/texto: "págale 250 a Puppy el sábado" guarda la fecha del sábado');
  await p.close();
  p = await pagina({ user: { id: 'u1' } }, 'isaac trabajo hoy');
  await p.evaluate(() => window.__db.trabajadores.push({ id: 't1', empresa_id: '*', nombre: 'Isaac Velasco', sueldo_diario: 400, archivado_en: null }));
  await mic(p); await p.waitForSelector('[role=dialog]:has-text("Confirmar asistencia por voz")'); await p.click('[role=dialog] button:has-text("Confirmar")'); await p.waitForTimeout(500);
  ok(await p.evaluate(() => window.__llamadas.some((x) => x[1] === 'asistencias' && (x[0] === 'upsert' || x[0] === 'insert'))), 'voz: "Isaac trabajó hoy" registra su día con confirmación');
  await p.close();
  p = await pagina({ user: { id: 'u1' } }, 'extra de 150 a isaac y 100 a puppy hoy');
  await p.evaluate(() => window.__db.trabajadores.push({ id: 't1', empresa_id: '*', nombre: 'Isaac Velasco', sueldo_diario: 500, archivado_en: null }, { id: 't3', empresa_id: '*', nombre: 'Puppy', sueldo_diario: 250, archivado_en: null }));
  await mic(p); await p.waitForSelector('[role=dialog]:has-text("Confirmar horas extra")'); await p.click('[role=dialog] button:has-text("Confirmar")'); await p.waitForTimeout(500);
  ok(await p.evaluate(() => window.__llamadas.some((x) => x[1] === 'asistencias' && [].concat(x[2])[0].extra === 150)), 'voz/texto: "extra de 150 a Isaac" guarda las horas extra del día');
  ok(await p.evaluate(() => window.__llamadas.some((x) => x[1] === 'asistencias' && [].concat(x[2])[0].extra === 100)), 'voz/texto: cada persona recibe su propio monto extra (Puppy 100)');
  await p.close();
  p = await pagina({ user: { id: 'u1' } }, null, { vista: 'cajas', tab: null });
  await p.waitForSelector('text=Meter dinero', { timeout: 8000 }).catch(() => {});
  ok(await p.isVisible('text=Meter dinero'), 'al actualizar, vuelve a la misma pantalla (no a Inicio)');
  // Costo por concepto: cada concepto se despliega con sus compras y pagos (sin cancelados).
  await p.close();
  p = await pagina({ user: { id: 'u1' } });
  await p.waitForSelector('nav >> text=Inicio');
  await p.evaluate(() => {
    const db = window.__db, pr = db.proyectos[0].id, em = db.empresas[0].id;
    db.v_costo_concepto = [{ proyecto_id: pr, concepto_id: 'k1', concepto: 'Concreto', etapa: 'obra_negra', orden: 3, costo: 1660, presupuesto: 5000 }, { proyecto_id: pr, concepto_id: null, concepto: 'Sin concepto', etapa: 'sin_concepto', orden: 99, costo: 250, presupuesto: 0 }];
    db.proveedores.push({ id: 'pd', empresa_id: em, nombre: 'Ferrosa' });
    db.compras = [{ id: 'd1', proyecto_id: pr, proveedor_id: 'pd', fecha: '2026-12-03', folio: '77', notas: 'Para el firme', precios_incluyen_iva: false, tasa_iva: 0.16, estado: 'abierta' }, { id: 'd2', proyecto_id: pr, fecha: '2026-12-04', precios_incluyen_iva: true, estado: 'cancelada' }, { id: 'd3', proyecto_id: pr, fecha: '2026-12-05', precios_incluyen_iva: true, estado: 'abierta' }];
    db.compra_lineas = [{ compra_id: 'd1', concepto_id: 'k1', descripcion: 'Grava', cantidad: 2, unidad: 'm3', importe: 1000 }, { compra_id: 'd2', concepto_id: 'k1', descripcion: 'Cancelada', cantidad: 1, importe: 9 }, { compra_id: 'd1', concepto_id: 'k1', descripcion: 'Renglón anulado', cantidad: 1, importe: 9, cancelado_en: '2026-12-04' }, { compra_id: 'd3', concepto_id: null, descripcion: 'Agua', cantidad: 1, importe: 250 }];
    db.trabajadores.push({ id: 'td', empresa_id: em, nombre: 'Isaac Prueba' }); db.contratos_mano_obra.push({ id: 'cd', proyecto_id: pr, trabajador_id: 'td' });
    db.pagos_mano_obra = [{ contrato_id: 'cd', concepto_id: 'k1', fecha: '2026-12-11', tipo: 'raya', monto: 500 }, { contrato_id: 'cd', concepto_id: 'k1', fecha: '2026-12-11', tipo: 'raya', monto: 9, cancelado_en: '2026-12-12' }];
  });
  await p.click('nav >> text=Más').then(() => p.click('.panel-menu >> text=Corte del día')); await p.click('nav >> text=Inicio');
  const cc = p.locator('details.per', { has: p.locator('summary:has-text("Obra negra")') }).filter({ hasText: 'Concreto' }).first();
  await cc.locator('summary').click(); await cc.locator('text=Total · 2 gasto(s)').waitFor({ timeout: 5000 });
  const tx = await cc.innerText();
  ok(['Grava', '$1,160.00', '03/12 · Compra', 'Ferrosa · 2 m3 · Folio 77 · Para el firme', 'Isaac Prueba', '11/12 · Mano de obra', '$500.00', 'de $5,000.00'].every((t) => tx.includes(t)) && (tx.match(/\$1,660\.00/g) || []).length === 2 && !/Cancelada|anulado/.test(tx), 'costo por concepto: se despliega con cada gasto y el total cuadra');
  await cap(p, 'concepto_desplegado');
  const sc = p.locator('details.per:has(summary:has-text("Sin concepto"))').first(); await sc.locator('summary').click(); await sc.locator('text=Agua').waitFor({ timeout: 5000 });
  ok((await sc.innerText()).includes('Total · 1 gasto(s)'), 'costo por concepto: también lista lo que no tiene concepto');
  ok(errores.length === 0, 'sin errores en la página' + (errores.length ? ': ' + errores.join(' | ') : ''));
  await nav.close(); servidor.close();
  console.log(n + ' pruebas de pantallas OK');
})().catch((e) => { console.error(e.message); process.exit(1); });
