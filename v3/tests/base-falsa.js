// Base falsa para probar pantallas sin tocar datos reales. Los datos llegan en window.__db.
window.__llamadas = [];
function consulta(tabla) {
  const filtros = []; let nuevo = null;
  const filas = () => (window.__db[tabla] || []).filter((r) => filtros.every((f) => f(r)));
  const api = {
    select() { return api; }, order() { return api; }, limit() { return api; },
    eq(c, v) { filtros.push((r) => r[c] === v); return api; }, is(c, v) { filtros.push((r) => r[c] == v); return api; }, in(c, v) { filtros.push((r) => v.includes(r[c])); return api; },
    insert(x) { nuevo = [].concat(x); return api; },
    catch(f) { return api.then((x) => x, f); },
    then(ok, mal) {
      if (window.__falla && window.__falla.includes(tabla)) return Promise.resolve({ data: null, error: new Error('Failed to fetch') }).then(ok, mal);
      if (nuevo) { (window.__db[tabla] ||= []).push(...nuevo); window.__llamadas.push(['insert', tabla, nuevo]); return Promise.resolve({ data: nuevo, error: null }).then(ok, mal); }
      return Promise.resolve({ data: filas(), error: null }).then(ok, mal);
    },
  };
  return api;
}
window.supabase = { createClient: () => ({
  auth: { getSession: async () => ({ data: { session: window.__sesion } }), onAuthStateChange() {}, signInWithOtp: async (x) => { window.__llamadas.push(['correo', x.email]); return { error: null }; } },
  from: consulta,
  storage: { from: () => ({ createSignedUrls: async (rutas) => ({ data: rutas.map((r) => ({ signedUrl: '/foto/' + r })), error: null }) }) },
}) };
