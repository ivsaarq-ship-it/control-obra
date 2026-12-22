// Fotos: enlaces temporales para verlas y subida desde el celular (se achican antes de mandar).
import { sb, uuid } from './base.js';
import { guardar } from './cola.js';
import { hoy } from './formato.js';
const DURA = 3600, listas = new Map();
let lote = null; // las fotos que se piden al mismo tiempo van en una sola consulta
async function pedir(rutas) {
  try {
    const { data } = await sb.storage.from('fotos').createSignedUrls(rutas, DURA);
    rutas.forEach((r, i) => { const url = data && data[i] && data[i].signedUrl; if (url) listas.set(r, { url, hasta: Date.now() + (DURA - 300) * 1000 }); });
  } catch (e) { /* sin señal: se queda el dibujo */ }
}
export async function firmar(rutas) {
  const faltan = rutas.filter((r) => r && !(listas.has(r) && listas.get(r).hasta > Date.now()));
  if (faltan.length) {
    if (!lote) { const mio = lote = { rutas: new Set() }; mio.listo = new Promise((ok) => setTimeout(ok)).then(() => { lote = null; return pedir([...mio.rutas]); }); }
    faltan.forEach((r) => lote.rutas.add(r)); await lote.listo;
  }
  return Object.fromEntries(rutas.filter((r) => listas.has(r)).map((r) => [r, listas.get(r).url]));
}
async function achicar(archivo, max = 1600) {
  const img = await createImageBitmap(archivo).catch(() => null);
  if (!img) return archivo;
  const k = Math.min(1, max / Math.max(img.width, img.height)), c = document.createElement('canvas');
  c.width = Math.round(img.width * k); c.height = Math.round(img.height * k);
  c.getContext('2d').drawImage(img, 0, 0, c.width, c.height);
  return new Promise((ok) => c.toBlob((b) => ok(b || archivo), 'image/jpeg', 0.8));
}
// Una foto recién tomada se ve de inmediato, aunque todavía no se suba.
export const mostrarLocal = (ruta, archivo) => listas.set(ruta, { url: URL.createObjectURL(archivo), hasta: Infinity });
// tipo: avance (con concepto) o ticket (con compra o pago). despuesDe: el registro que tiene que subir antes que su foto.
export async function guardarFoto({ empresaId, obraId, archivo, tipo, conceptoId, compraId, pagoId, despuesDe, titulo }) {
  const id = uuid(), ruta = `${empresaId}/${obraId}/${id}.jpg`, chica = await achicar(archivo);
  mostrarLocal(ruta, chica);
  await guardar({ id, obraId, titulo: titulo || 'Foto', archivo: chica, despuesDe: despuesDe || null, hacer: { tipo: 'foto',
    fila: { id, empresa_id: empresaId, proyecto_id: obraId, tipo, concepto_id: conceptoId || null, compra_id: compraId || null, pago_id: pagoId || null, ruta, fecha: hoy() } } }, { segundoPlano: true });
  return ruta;
}
