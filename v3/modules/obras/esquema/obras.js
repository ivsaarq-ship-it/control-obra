// Lee y crea obras. Los totales salen de las vistas de la base; aquí solo se juntan por obra.
import { sb, q, uuid, memoria } from '../../../core/base.js';
const num = (x) => Number(x || 0);
const COPIA = 'co3:obras';

export async function leerEmpresa() {
  const filas = await q(sb.from('empresas').select('id,nombre').is('archivado_en', null).order('creado_en'));
  return filas.find((e) => e.id === memoria.leer('co2:empresa')) || filas[0] || null;
}

export async function leerObras(empresaId) {
  const proyectos = await q(sb.from('proyectos').select('id,nombre,ubicacion,creado_en').eq('empresa_id', empresaId).is('archivado_en', null).order('creado_en'));
  const ids = proyectos.map((p) => p.id);
  if (!ids.length) return [];
  const [finanzas, costos, avances, aProveedor, fotos] = await Promise.all([
    q(sb.from('v_proyecto_finanzas').select('proyecto_id,presupuesto_vigente').in('proyecto_id', ids)),
    q(sb.from('v_costo_concepto').select('proyecto_id,concepto_id,presupuesto,costo').in('proyecto_id', ids)),
    q(sb.from('v_avance_concepto').select('proyecto_id,concepto_id,avance_real').in('proyecto_id', ids)),
    // Pagos a proveedor por contrato (sin compra): v_costo_concepto no los incluye.
    q(sb.from('pagos').select('proyecto_id,monto,compra_id,contrato_proveedor_id').in('proyecto_id', ids).is('compra_id', null).is('cancelado_en', null)),
    // La portada es un adorno: si falla, la obra se muestra igual.
    q(sb.from('fotos_obra').select('proyecto_id,ruta').in('proyecto_id', ids).eq('tipo', 'avance').is('cancelado_en', null).order('fecha', { ascending: false }).order('creado_en', { ascending: false }).limit(200)).catch(() => []),
  ]);
  const portada = {};
  for (const f of fotos) portada[f.proyecto_id] ||= f.ruta;
  const urls = await firmar(Object.values(portada));
  return proyectos.map((p) => {
    const suyo = (x) => x.proyecto_id === p.id, avance = Object.fromEntries(avances.filter(suyo).map((a) => [a.concepto_id, a.avance_real]));
    const c = costos.filter(suyo);
    return { id: p.id, nombre: p.nombre, ubicacion: p.ubicacion, foto: urls[portada[p.id]] || null,
      presupuesto: num((finanzas.find(suyo) || {}).presupuesto_vigente),
      gastado: c.reduce((s, x) => s + num(x.costo), 0) + aProveedor.filter(suyo).reduce((s, x) => s + num(x.monto), 0),
      conceptos: c.map((x) => ({ id: x.concepto_id, presupuesto: num(x.presupuesto), avance: num(avance[x.concepto_id]) })) };
  });
}
async function firmar(rutas) {
  if (!rutas.length) return {};
  try {
    const { data } = await sb.storage.from('fotos').createSignedUrls(rutas, 3600);
    return Object.fromEntries(rutas.map((r, i) => [r, data && data[i] && data[i].signedUrl]));
  } catch (e) { return {}; }
}

export async function crearObra(empresaId, { nombre, ubicacion }) {
  const id = uuid();
  await q(sb.from('proyectos').insert({ id, empresa_id: empresaId, nombre, ubicacion: ubicacion || null }));
  return id;
}

// Copia en el celular: la pantalla aparece al instante y sirve sin señal.
export const copia = { leer: () => memoria.leer(COPIA), guardar: (empresa, obras) => memoria.guardar(COPIA, { empresa, obras, t: Date.now() }), quitar: () => memoria.quitar(COPIA) };
