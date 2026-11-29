// Prueba las pantallas v2 en Chromium con una base falsa (la lógica de dinero se prueba aparte en SQL).
// Uso: node v2/pruebas/pantallas.test.cjs
const http = require('http'), fs = require('fs'), path = require('path');
const { chromium } = require('playwright');
const raiz = path.join(__dirname, '..');

const FALSO = `
window.__llamadas = [];
window.__db = { empresas: [], proyectos: [], locales: [], cajas: [], proveedores: [], materiales: [], cambios: [], compra_lineas: [],
  v_proyecto_finanzas: [], v_cajas_saldo: [], v_existencias: [], v_costo_local: [], v_compras_resumen: [] };
window.__sesion = window.__sesionInicial;
function consulta(tabla) {
  let filas = () => (window.__db[tabla] || []).slice(), filtros = [], unico = false, ins = null;
  const api = {
    select() { return api; }, order() { return api; }, limit() { return api; },
    eq(c, v) { filtros.push((r) => r[c] === v); return api; }, in(c, v) { filtros.push((r) => v.includes(r[c])); return api; }, is(c, v) { filtros.push((r) => r[c] == v); return api; },
    maybeSingle() { unico = true; return api; },
    insert(x) { ins = Array.isArray(x) ? x : [x]; return api; },
    then(ok, mal) {
      if (ins) { ins.forEach((r) => { r.id = r.id || crypto.randomUUID(); (window.__db[tabla] ||= []).push(r); });
        window.__llamadas.push(['insert', tabla, ins]); return Promise.resolve({ data: ins, error: null }).then(ok, mal); }
      let d = filas().filter((r) => filtros.every((f) => f(r)));
      return Promise.resolve({ data: unico ? (d[0] || null) : d, error: null }).then(ok, mal);
    },
  };
  return api;
}
window.supabase = { createClient: () => ({
  auth: { getSession: async () => ({ data: { session: window.__sesion } }), onAuthStateChange() {},
          signInWithOtp: async () => ({ error: null }) },
  from: consulta,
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

let n = 0; const ok = (c, m) => { if (!c) throw new Error('FALLÓ: ' + m); n++; console.log('OK ', m); };

(async () => {
  await new Promise((r) => servidor.listen(0, r));
  const base = `http://127.0.0.1:${servidor.address().port}/`;
  const nav = await chromium.launch();
  const errores = [];
  const pagina = async (sesion, voz) => {
    const p = await nav.newPage({ viewport: { width: 390, height: 844 } });
    p.on('pageerror', (e) => { errores.push(e.message); console.log('ERROR PÁGINA:', e.message); });
    await p.route('**/cdn.jsdelivr.net/**', (r) => r.fulfill({ contentType: 'text/javascript', body: FALSO }));
    await p.addInitScript(([s, v]) => {
      window.__sesionInicial = s;
      if (v) {
        const Falso = class { start() { setTimeout(() => { this.onresult({ results: [[{ transcript: v }]] }); this.onend(); }, 10); } };
        Object.defineProperty(window, 'SpeechRecognition', { value: Falso, configurable: true, writable: true });
      }
    }, [sesion, voz]);
    await p.goto(base); return p;
  };

  // 1. Sin sesión: pide entrar.
  let p = await pagina(null);
  await p.waitForSelector('text=Mandar enlace');
  ok(await p.isVisible('text=Mandar enlace'), 'sin sesión se ve la pantalla de entrar');
  await p.close();

  // 2. Primera vez: crea empresa, proyecto, locales y caja grande.
  p = await pagina({ user: { id: 'u1' } });
  await p.waitForSelector('text=Crear');
  await p.fill('input[placeholder^="Ej. IVSa"]', 'Mi empresa');
  await p.fill('input[placeholder^="Ej. Plaza"]', 'Plaza prueba');
  await p.fill('input[placeholder^="Ej. Local 1"]', 'Local 1, Local 2');
  await p.click('text=Crear');
  await p.waitForSelector('text=Registrar compra / ticket');
  const ins = await p.evaluate(() => window.__llamadas.filter((x) => x[0] === 'insert').map((x) => x[1] + ':' + x[2].length));
  ok(ins.join() === 'empresas:1,proyectos:1,locales:2,cajas:1', 'primera vez crea empresa, proyecto, 2 locales y caja grande');

  // 3. Inicio: negativos en rojo.
  await p.evaluate(() => {
    const e = window.__db.empresas[0], pr = window.__db.proyectos[0];
    window.__db.v_proyecto_finanzas.push({ proyecto_id: pr.id, pagado: 5400, por_pagar: -200, comprometido: 5200, recibido: 5000, presupuesto_base: 0, cambios_aprobados: 0, cambios_pendientes: 0, presupuesto_vigente: 0 });
    window.__db.v_cajas_saldo.push({ empresa_id: e.id, caja_id: window.__db.cajas[0].id, nombre: 'Caja grande', tipo: 'grande', saldo: -400 });
  });
  await p.click('nav >> text=Cajas'); await p.click('nav >> text=Inicio');
  await p.waitForSelector('text=Requiere tu atención');
  ok(await p.locator('.neg', { hasText: '−$200.00' }).count() === 1, 'por pagar negativo se ve en rojo (−$200.00)');
  ok(await p.locator('.neg', { hasText: '−$400.00' }).count() === 1, 'caja en negativo se ve en rojo (−$400.00)');

  await p.evaluate(() => {
    const pr = window.__db.proyectos[0], [l1, l2] = window.__db.locales;
    window.__db.v_costo_local.push({ proyecto_id: pr.id, local_id: l1.id, presupuesto: 30000, comprometido: 22000 }, { proyecto_id: pr.id, local_id: l2.id, presupuesto: 15000, comprometido: 17000 });
    window.__db.cambios.push({ proyecto_id: pr.id, descripcion: 'Ventana extra', importe: 2000, estado: 'aprobado' }, { proyecto_id: pr.id, descripcion: 'Muro divisorio', importe: 5000, estado: 'pendiente' });
    window.__db.proveedores.push({ id: 'pv1', empresa_id: window.__db.empresas[0].id, nombre: 'Ferretería Centro' });
    window.__db.v_compras_resumen.push({ compra_id: 'c1', proyecto_id: pr.id, proveedor_id: 'pv1', fecha: '2026-11-25', comprometido: 2500, recibido: 2500, pagado: 1000, por_pagar: 1500, anticipo_sin_recibir: 0 },
      { compra_id: 'c2', proyecto_id: pr.id, proveedor_id: 'pv1', fecha: '2026-11-02', comprometido: -258.72, recibido: -258.72, pagado: -258.72, por_pagar: 0, anticipo_sin_recibir: 0 });
    window.__db.compra_lineas.push({ compra_id: 'c1', descripcion: 'Cemento gris', local_id: l1.id }, { compra_id: 'c2', descripcion: 'Devolución kit', local_id: null });
  });
  await p.click('nav >> text=Cajas'); await p.click('nav >> text=Inicio');
  await p.waitForSelector('text=Costo por local');
  ok(await p.isVisible('text=1 cambio(s) por aprobar') && await p.isVisible('text=1 compra(s) por pagar'), 'alertas reales: cambios por aprobar y compras por pagar');
  if (process.env.CAPTURAS) {
    await p.screenshot({ path: process.env.CAPTURAS + '/v2_celular.png', fullPage: true });
    await p.setViewportSize({ width: 1366, height: 900 }); await p.waitForTimeout(200);
    await p.screenshot({ path: process.env.CAPTURAS + '/v2_computadora.png', fullPage: true });
    await p.setViewportSize({ width: 390, height: 844 });
  }

  await p.click('text=Proyectos y locales');
  await p.waitForSelector('text=Nuevo proyecto u obra');
  await p.fill('input[placeholder="Nuevo local o zona común"]', 'Local 3');
  await p.click('text=+ Agregar local');
  await p.waitForSelector('text=Local 1 · Local 2 · Local 3');
  ok(true, 'proyectos: se ve la lista y se agrega un local');
  await p.click('nav >> text=Inicio');
  // 4. Compra: no guarda si falta algo; luego manda todo en un solo paso.
  await p.click('text=Registrar compra / ticket');
  await p.waitForSelector('text=Guardar compra');
  await p.click('text=Guardar compra');
  ok((await p.textContent('.error')).includes('¿Ya llegó?'), 'sin datos no guarda y dice qué falta');
  await p.fill('input[placeholder="Ej. Cemento gris"]', 'Cemento');
  await p.locator('label:has-text("Cantidad") input').fill('10');
  await p.locator('label:has-text("Precio unitario") input').fill('250');
  await p.locator('label:has-text("Proveedor") input').fill('Ferretería Centro');
  await p.click('text=Sí, completo'); await p.click('text=Una parte');
  await p.locator('label:has-text("¿Cuánto pagaste?") input').fill('1000');
  ok((await p.textContent('.grande')).includes('$2,500.00'), 'total del ticket: $2,500.00');
  await p.click('text=Guardar compra');
  await p.waitForSelector('text=Registrar compra / ticket');
  const rpc = await p.evaluate(() => window.__llamadas.find((x) => x[1] === 'registrar_compra_rapida')[2].p);
  ok(rpc.ya_llego === true && rpc.pago_monto === 1000 && rpc.caja_id && rpc.lineas[0].cantidad === 10 && rpc.lineas[0].precio_unitario === 250 && rpc.proveedor_nombre === 'Ferretería Centro',
     'manda compra con entrega, pago parcial de $1,000, caja y renglón');
  ok(await p.evaluate(() => localStorage.getItem('co2:borrador_compra')) === null, 'al guardar se limpia el borrador');
  ok(await p.evaluate(() => document.documentElement.scrollWidth <= 390), 'en celular no hay desplazamiento horizontal');

  // 5. Materiales: usar en obra y pasar a otro local.
  await p.evaluate(() => {
    const e = window.__db.empresas[0], pr = window.__db.proyectos[0], l1 = window.__db.locales[0];
    window.__db.materiales.push({ id: 'm1', empresa_id: e.id, nombre: 'Cemento', unidad: 'bulto' });
    window.__db.v_existencias.push({ proyecto_id: pr.id, local_id: l1.id, material_id: 'm1', comprado: 10, recibido_neto: 10, consumido: 0, merma: 0, existencia: 10 });
  });
  await p.click('nav >> text=Materiales');
  await p.waitForSelector('td:has-text("Cemento")');
  await p.click('td:has-text("Cemento")');
  await p.fill('input[placeholder="Cantidad"]', '3');
  await p.click('text=Usar en obra');
  await p.waitForTimeout(300);
  const mov = await p.evaluate(() => window.__llamadas.find((x) => x[1] === 'movimientos_inventario'));
  ok(mov && mov[2][0].tipo === 'consumo' && mov[2][0].cantidad === 3 && mov[2][0].local_id, 'materiales: usar 3 bultos queda como consumo del local');
  await p.click('td:has-text("Cemento")');
  await p.fill('input[placeholder="Cantidad"]', '2');
  await p.locator('label:has-text("Pasar a") select').selectOption({ label: 'Local 2' });
  await p.click('text=Pasar a otro local');
  await p.waitForTimeout(300);
  const tr = await p.evaluate(() => window.__llamadas.find((x) => x[1] === 'registrar_traspaso'));
  ok(tr && tr[2].p_cantidad === 2 && tr[2].p_a && tr[2].p_de !== tr[2].p_a, 'materiales: pasar 2 bultos a otro local usa traspaso');

  // 6. Cajas: meter dinero.
  await p.click('nav >> text=Cajas');
  await p.waitForSelector('text=Meter dinero (capital o préstamo)');
  await p.fill('input[placeholder="Monto"]', '50000');
  await p.click('button:has-text("Meter dinero")');
  await p.waitForTimeout(300);
  const ap = await p.evaluate(() => window.__llamadas.find((x) => x[1] === 'movimientos_caja'));
  ok(ap && ap[2][0].tipo === 'aportacion' && ap[2][0].monto === 50000, 'cajas: meter $50,000 queda como aportación (no gasto)');
  await p.close();

  // 7. Voz: llena el borrador y NO guarda.
  p = await pagina({ user: { id: 'u1' } }, '3 cubetas de pintura por 2700 en Comex, lo debo, ya llegó');
  await p.evaluate(() => { /* la base falsa se reinicia por página */ });
  await p.waitForSelector('text=Crear');
  await p.fill('input[placeholder^="Ej. IVSa"]', 'E'); await p.fill('input[placeholder^="Ej. Plaza"]', 'P'); await p.click('text=Crear');
  await p.waitForSelector('text=Registrar compra / ticket'); await p.click('text=Registrar compra / ticket');
  await p.click('nav .mic');
  await p.waitForSelector('text=Borrador de voz');
  const v = await p.evaluate(() => JSON.parse(localStorage.getItem('co2:borrador_compra')));
  ok(v.lineas[0].descripcion === 'pintura' && v.lineas[0].precio_unitario === 900 && v.pago === 'no' && v.ya_llego === true && v.proveedor_nombre === 'Comex',
     'dictado llena el borrador: 3 cubetas a $900, no pagado, ya llegó, Comex');
  ok(await p.evaluate(() => !window.__llamadas.some((x) => x[0] === 'rpc')), 'el dictado no guarda nada solo');
  await p.close();

  ok(errores.length === 0, 'sin errores en la página' + (errores.length ? ': ' + errores.join(' | ') : ''));
  await nav.close(); servidor.close();
  console.log(n + ' pruebas de pantallas OK');
})().catch((e) => { console.error(e.message); process.exit(1); });
