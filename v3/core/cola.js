// Todo lo que se captura se escribe primero en el celular y luego se manda a la base.
// Sin señal se queda guardado y se sube solo. Cada registro lleva su clave: reintentar no duplica.
import { sb, mensaje } from './base.js';
const ESPERA_ENVIO = 15000, ESPERA_PANTALLA = 4000, REINTENTO = 20000;

// ── Almacén del celular (IndexedDB: aguanta fotos y no se borra al cerrar) ──
let bd = null;
const abrir = () => (bd ||= new Promise((ok, mal) => {
  const r = indexedDB.open('co3-cola', 1);
  r.onupgradeneeded = () => r.result.createObjectStore('ops', { keyPath: 'n', autoIncrement: true });
  r.onsuccess = () => ok(r.result); r.onerror = () => mal(r.error); r.onblocked = () => mal(new Error('bloqueado'));
}).catch((e) => { bd = null; throw e; }));
async function tienda(modo, fn) {
  const d = await abrir();
  return new Promise((ok, mal) => { const t = d.transaction('ops', modo), r = fn(t.objectStore('ops')); t.oncomplete = () => ok(r && r.result); t.onerror = t.onabort = () => mal(t.error || new Error('No se pudo guardar en el celular.')); });
}

let lista = [], corriendo = null, usuario = null; // lista: copia en memoria de lo que falta por subir
const oyentes = new Set(), esperas = new Map();
const avisar = (que) => oyentes.forEach((f) => f(que));
export const alCambiarCola = (f) => { oyentes.add(f); return () => oyentes.delete(f); };
export const pendientes = () => lista.filter((x) => x.usuario === usuario);
// Lo recién subido se sigue mostrando hasta que se vuelve a leer la base: así nada desaparece ni parpadea.
let subidas = [], ultima = 0;
const subida = (op) => { ultima = Date.now(); subidas.push({ ...op, subida: ultima }); };
export const ultimaSubida = () => ultima;
export const porMezclar = () => [...subidas.filter((x) => x.usuario === usuario), ...pendientes()];
export const yaSeLeyo = (inicio) => { subidas = subidas.filter((x) => x.subida > inicio); };

// Sin señal, tiempo agotado, base dormida o sesión por renovar: se reintenta. Lo demás es un rechazo y se muestra.
export function esPasajero(e) {
  if (navigator.onLine === false || !e) return true;
  const estado = Number(e.status || e.statusCode || 0), m = String(e.message || e);
  return !!e.pasajero || /failed to fetch|networkerror|load failed|network request|fetch failed|timeout|jwt expired|abort/i.test(m) || estado >= 500 || [401, 408, 429].includes(estado);
}
// Repetir un envío que sí había llegado choca con su propia clave: cuenta como guardado.
const yaEstaba = (e) => e && (e.code === '23505' && /\(id\)=/.test(e.details || e.message || '') || /already exists|duplicate/i.test(e.message || '') && !e.code);

async function mandar(op) {
  const h = op.hacer; let r;
  if (h.tipo === 'funcion') r = await sb.rpc(h.nombre, h.datos);
  else if (h.tipo === 'crear') r = await sb.from(h.tabla).insert(h.fila);
  else if (h.tipo === 'poner') r = await sb.from(h.tabla).upsert(h.fila, { onConflict: h.conflicto });
  else if (h.tipo === 'quitar') r = await sb.from(h.tabla).delete().match(h.donde);
  else if (h.tipo === 'cambiar') { r = await sb.from(h.tabla).update(h.fila).eq('id', h.clave).select('id'); if (!r.error && !(r.data || []).length) throw new Error('No se guardó: la base no dejó hacer el cambio.'); }
  else if (h.tipo === 'foto') {
    const s = await sb.storage.from('fotos').upload(h.fila.ruta, op.archivo, { contentType: 'image/jpeg', upsert: false });
    if (s.error && !yaEstaba(s.error)) throw s.error;
    r = await sb.from('fotos_obra').insert(h.fila);
  } else throw new Error('No sé guardar ' + h.tipo);
  if (r.error && !yaEstaba(r.error)) throw Object.assign(r.error, { status: r.error.status || r.status });
}
const conLimite = (p, ms) => Promise.race([p, new Promise((_, mal) => setTimeout(() => mal({ pasajero: true, message: 'timeout' }), ms))]);

async function quitar(op) { await tienda('readwrite', (s) => s.delete(op.n)); lista = lista.filter((x) => x.n !== op.n); }
const resolver = (n, valor) => { const f = esperas.get(n); if (f) { esperas.delete(n); f(valor); } };

// Manda en orden. Se detiene si no hay señal; lo rechazado se marca y no detiene a lo demás.
let otraVez = false;
async function pasada() {
  let subio = 0;
  for (;;) {
    const op = pendientes().find((x) => !x.error && !(x.despuesDe && lista.some((y) => y.id === x.despuesDe)));
    if (!op) return subio;
    try { await conLimite(mandar(op), ESPERA_ENVIO); subida(op); await quitar(op); subio++; resolver(op.n, { listo: true }); avisar('cola'); }
    catch (e) {
      if (esPasajero(e)) return subio;
      op.error = mensaje(e); await tienda('readwrite', (s) => s.put(op)).catch(() => {}); resolver(op.n, { error: op }); avisar('cola');
    }
  }
}
export function vaciar() {
  if (corriendo) { otraVez = true; return corriendo; }
  corriendo = (async () => { let subio = 0; do { otraVez = false; subio += await pasada(); } while (otraVez); return subio; })()
    .finally(() => { corriendo = null; if (otraVez) { otraVez = false; vaciar(); } });
  corriendo.then((n) => { if (n) avisar('subio'); });
  return corriendo;
}

// Guarda una captura. op: { id, obraId, titulo, monto, hacer, archivo, despuesDe }
// Regresa true si ya está en la base, false si quedó en el celular esperando señal. Si la base la rechaza, avisa con error y no la deja en la cola.
export async function guardar(op, { segundoPlano = false } = {}) {
  const fila = { ...op, usuario, creado: Date.now(), error: null };
  try { fila.n = await tienda('readwrite', (s) => s.add(fila)); }
  catch (e) { await conLimite(mandar(fila), ESPERA_ENVIO); subida(fila); avisar('subio'); return true; } // sin almacén: se manda directo y, si falla, la pantalla conserva lo escrito
  lista.push(fila); avisar('cola');
  const fin = new Promise((ok) => esperas.set(fila.n, ok));
  const envio = vaciar();
  if (segundoPlano) return false;
  const r = await Promise.race([fin, new Promise((ok) => setTimeout(() => ok({ espera: true }), navigator.onLine === false ? 0 : ESPERA_PANTALLA)), envio.then(() => new Promise((ok) => setTimeout(() => ok({ espera: true }), 50)))]);
  if (r.error) { await quitar(r.error); avisar('cola'); throw new Error(r.error.error); }
  return !!r.listo;
}
export async function reintentar(n) { const op = lista.find((x) => x.n === n); if (op) { op.error = null; await tienda('readwrite', (s) => s.put(op)); avisar('cola'); } return vaciar(); }
// Descartar una captura rechazada quita también lo que dependía de ella (su foto).
export async function descartar(n) { const op = lista.find((x) => x.n === n); if (!op) return; for (const x of lista.filter((y) => y.despuesDe === op.id)) await quitar(x); await quitar(op); avisar('cola'); }

let iniciada = false;
export async function iniciarCola(uid) {
  usuario = uid;
  if (!iniciada) {
    iniciada = true;
    const intentar = () => { if (pendientes().some((x) => !x.error)) vaciar(); };
    addEventListener('online', intentar); document.addEventListener('visibilitychange', () => { if (!document.hidden) intentar(); }); setInterval(intentar, REINTENTO);
  }
  try { const g = await tienda('readonly', (s) => s.getAll()) || []; lista = [...g, ...lista.filter((x) => !g.some((y) => y.n === x.n))]; } catch (e) { /* sin almacén: se manda directo */ }
  avisar('cola'); if (pendientes().some((x) => !x.error)) vaciar();
}
