// Base falsa para probar pantallas sin tocar datos reales. Los datos llegan en window.__db.
window.__llamadas = [];
window.__reglas = {}; // tabla → función que rechaza un cambio, como lo haría la base
function consulta(tabla) {
  const filtros = []; let nuevo = null, cambio = null, tramo = null, puesto = null, quitar = false;
  const filas = () => (window.__db[tabla] || []).filter((r) => filtros.every((f) => f(r)));
  const api = {
    select() { return api; }, order() { return api; }, limit() { return api; }, range(a, b) { tramo = [a, b + 1]; return api; },
    eq(c, v) { filtros.push((r) => r[c] === v); return api; }, gte(c, v) { filtros.push((r) => r[c] >= v); return api; }, lte(c, v) { filtros.push((r) => r[c] <= v); return api; },
    match(o) { for (const [k, v] of Object.entries(o)) filtros.push((r) => r[k] === v); return api; }, upsert(x, o) { puesto = [[].concat(x), (o && o.onConflict || 'id').split(',')]; return api; }, delete() { quitar = true; return api; }, neq(c, v) { filtros.push((r) => r[c] !== v); return api; }, is(c, v) { filtros.push((r) => r[c] == v); return api; }, in(c, v) { filtros.push((r) => v.includes(r[c])); return api; },
    insert(x) { nuevo = [].concat(x); return api; }, update(x) { cambio = x; return api; },
    then(ok, mal) {
      const listo = (data, error = null) => Promise.resolve({ data, error }).then(ok, mal);
      if (window.__falla && window.__falla.includes(tabla)) return listo(null, new Error('Failed to fetch'));
      if (puesto) { const t = (window.__db[tabla] ||= []); for (const f of puesto[0]) { const i = t.findIndex((r) => puesto[1].every((k) => r[k] === f[k])); if (i >= 0) Object.assign(t[i], f); else t.push({ id: 'n' + Math.random(), ...f }); } window.__llamadas.push(['upsert', tabla, puesto[0]]); return listo(puesto[0]); }
      if (quitar) { const antes = (window.__db[tabla] || []).length; window.__db[tabla] = (window.__db[tabla] || []).filter((r) => !filtros.every((f) => f(r))); window.__llamadas.push(['delete', tabla, antes - window.__db[tabla].length]); return listo(null); }
      if (nuevo) { (window.__db[tabla] ||= []).push(...nuevo); window.__llamadas.push(['insert', tabla, nuevo]); if (window.__alInsertar) window.__alInsertar(tabla, nuevo); return listo(nuevo); }
      if (cambio) {
        const rs = filas(); window.__llamadas.push(['update', tabla, cambio]);
        if (window.__sinPermiso) return listo([]);
        rs.forEach((r) => Object.assign(r, cambio)); return listo(rs.map((r) => ({ id: r.id })));
      }
      window.__lecturas = (window.__lecturas || 0) + 1;
      const d = filas(); return listo(JSON.parse(JSON.stringify(tramo ? d.slice(...tramo) : d)));
    },
    catch(f) { return api.then((x) => x, f); },
  };
  return api;
}
// La vista de avance toma el último registro, como en la base.
window.__alInsertar = (tabla, filas) => { for (const f of filas) f.creado_en ||= new Date().toISOString(); if (tabla === 'avances_obra') for (const f of filas) { const v = window.__db.v_avance_concepto.find((x) => x.concepto_id === f.concepto_id); if (v) v.avance_real = f.avance; else window.__db.v_avance_concepto.push({ proyecto_id: f.proyecto_id, concepto_id: f.concepto_id, avance_real: f.avance }); } };
window.supabase = { createClient: () => ({
  auth: { getSession: async () => ({ data: { session: window.__sesion } }), onAuthStateChange(f) { window.__sesionCambia = f; }, signInWithOtp: async (x) => { window.__llamadas.push(['correo', x.email]); return { error: null }; } },
  from: consulta,
  // Funciones de la base: se anotan; la prueba decide qué hacen con window.__rpc[nombre].
  async rpc(nombre, datos) { if (window.__falla && window.__falla.includes('rpc')) return { data: null, error: new Error('Failed to fetch') }; window.__llamadas.push(['rpc', nombre, datos]); try { const r = window.__rpc && window.__rpc[nombre] ? window.__rpc[nombre](datos) : null; return { data: r, error: null }; } catch (e) { return { data: null, error: { message: e.message, code: 'P0001' } }; } },
  storage: { from: () => ({
    createSignedUrls: async (rutas) => { window.__llamadas.push(['firmar', rutas.length]); return { data: rutas.map((r) => ({ signedUrl: '/foto/' + r })), error: null }; },
    upload: async (ruta, archivo) => { window.__llamadas.push(['upload', ruta, archivo.type]); return { data: {}, error: null }; } }) },
}) };
// Versión mínima de las funciones de la migración 028, para ver lo guardado como lo vería la base.
window.__rpc = {
  registrar_gasto({ p }) {
    const db = window.__db, ahora = new Date().toISOString();
    if (p.tipo === 'gasto') {
      (db.compras ||= []).push({ id: p.id, proyecto_id: p.proyecto_id, fecha: p.fecha, folio: p.folio, notas: p.notas, proveedor_id: null, precios_incluyen_iva: true, tasa_iva: 0.16, creado_en: ahora, estado: 'abierta' });
      (db.compra_lineas ||= []).push({ id: 'l' + p.id, compra_id: p.id, descripcion: p.concepto, cantidad: 1, unidad: null, importe: p.monto, concepto_id: p.concepto_id, partida_id: null, cancelado_en: null, creado_en: ahora });
      (db.v_compras_resumen ||= []).push({ compra_id: p.id, proyecto_id: p.proyecto_id, por_pagar: p.pagado ? 0 : p.monto });
      return p.id;
    }
    let k = (db.contratos_mano_obra ||= []).find((x) => x.proyecto_id === p.proyecto_id && x.trabajador_id === p.trabajador_id && (p.tipo === 'raya') === (x.forma_pago !== 'destajo'));
    if (!k) { k = { id: 'k' + p.id, proyecto_id: p.proyecto_id, trabajador_id: p.trabajador_id, forma_pago: p.tipo === 'raya' ? 'dia' : 'destajo' }; db.contratos_mano_obra.push(k); }
    (db.pagos_mano_obra ||= []).push({ id: p.id, contrato_id: k.id, caja_id: p.caja_id, fecha: p.fecha, tipo: p.tipo, monto: p.monto, notas: p.notas, concepto_id: p.concepto_id, creado_en: ahora, cancelado_en: null });
    return p.id;
  },
  cancelar_gasto({ p_id: id }) { const c = (window.__db.compras || []).find((x) => x.id === id); if (c) c.estado = 'cancelada'; const g = (window.__db.pagos_mano_obra || []).find((x) => x.id === id); if (g) g.cancelado_en = 'ya'; },
};
