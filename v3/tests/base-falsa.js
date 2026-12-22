// Base falsa para probar pantallas sin tocar datos reales. Los datos llegan en window.__db.
window.__llamadas = [];
window.__reglas = {}; // tabla → función que rechaza un cambio, como lo haría la base
function consulta(tabla) {
  const filtros = []; let nuevo = null, cambio = null, tramo = null;
  const filas = () => (window.__db[tabla] || []).filter((r) => filtros.every((f) => f(r)));
  const api = {
    select() { return api; }, order() { return api; }, limit() { return api; }, range(a, b) { tramo = [a, b + 1]; return api; },
    eq(c, v) { filtros.push((r) => r[c] === v); return api; }, neq(c, v) { filtros.push((r) => r[c] !== v); return api; }, is(c, v) { filtros.push((r) => r[c] == v); return api; }, in(c, v) { filtros.push((r) => v.includes(r[c])); return api; },
    insert(x) { nuevo = [].concat(x); return api; }, update(x) { cambio = x; return api; },
    then(ok, mal) {
      const listo = (data, error = null) => Promise.resolve({ data, error }).then(ok, mal);
      if (window.__falla && window.__falla.includes(tabla)) return listo(null, new Error('Failed to fetch'));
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
  storage: { from: () => ({
    createSignedUrls: async (rutas) => { window.__llamadas.push(['firmar', rutas.length]); return { data: rutas.map((r) => ({ signedUrl: '/foto/' + r })), error: null }; },
    upload: async (ruta, archivo) => { window.__llamadas.push(['upload', ruta, archivo.type]); return { data: {}, error: null }; } }) },
}) };
