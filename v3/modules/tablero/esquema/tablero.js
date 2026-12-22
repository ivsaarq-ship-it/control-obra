// Junta lo de cada obra: presupuesto, partidas, avance, gastos, extras y fotos.
import { sb, q, uuid, todo, porPartes } from '../../../core/base.js';
import { hoy, n } from '../../../core/formato.js';
import { leerGastos } from '../../gastos/esquema/gastos.js';
import { leerExtras } from '../../extras/esquema/extras.js';

export async function leerTableros(obras) {
  if (!obras.length) return [];
  const ids = obras.map((o) => o.id);
  const [finanzas, presupuestos, conceptos, avances, fotos, gastos, extras] = await Promise.all([
    q(sb.from('v_proyecto_finanzas').select('proyecto_id,presupuesto_vigente').in('proyecto_id', ids)),
    q(sb.from('presupuestos').select('id,proyecto_id').in('proyecto_id', ids).eq('estado', 'base')),
    todo(() => sb.from('conceptos_obra').select('id,proyecto_id,nombre,orden').in('proyecto_id', ids).order('id')),
    todo(() => sb.from('v_avance_concepto').select('proyecto_id,concepto_id,avance_real').in('proyecto_id', ids).order('concepto_id')),
    todo(() => sb.from('fotos_obra').select('id,proyecto_id,concepto_id,ruta,nota,fecha,creado_en').in('proyecto_id', ids).eq('tipo', 'avance').is('cancelado_en', null).order('creado_en', { ascending: false }).order('id')).catch(() => []),
    leerGastos(obras[0].empresa_id, ids), leerExtras(ids),
  ]);
  const partidas = await porPartes(presupuestos.map((p) => p.id), (x) => sb.from('partidas').select('id,presupuesto_id,capitulo,clave,descripcion,unidad,cantidad,precio_unitario,importe,concepto_id,orden').in('presupuesto_id', x).order('id'));
  const avance = Object.fromEntries(avances.map((a) => [a.concepto_id, n(a.avance_real)]));
  return obras.map((o) => {
    const suyo = (x) => x.proyecto_id === o.id, base = new Set(presupuestos.filter(suyo).map((p) => p.id));
    return { obra: { id: o.id, nombre: o.nombre, empresaId: o.empresa_id }, vigente: n((finanzas.find(suyo) || {}).presupuesto_vigente),
      partidas: partidas.filter((r) => base.has(r.presupuesto_id)).map((r) => ({ id: r.id, capitulo: r.capitulo, clave: r.clave, texto: r.descripcion, unidad: r.unidad, cantidad: n(r.cantidad), pu: n(r.precio_unitario), importe: n(r.importe), conceptoId: r.concepto_id, orden: n(r.orden) })),
      conceptos: conceptos.filter(suyo).map((c) => ({ id: c.id, nombre: c.nombre, orden: n(c.orden), avance: avance[c.id] || 0 })),
      gastos: gastos.filter((g) => g.obraId === o.id), extras: extras.filter((x) => x.obraId === o.id),
      fotos: fotos.filter(suyo).map((f) => ({ id: f.id, ruta: f.ruta, fecha: f.fecha, nota: f.nota, conceptoId: f.concepto_id })) };
  });
}
export const guardarAvance = ({ empresaId, obraId, conceptoId, avance }) => q(sb.from('avances_obra').insert({ id: uuid(), empresa_id: empresaId, proyecto_id: obraId, concepto_id: conceptoId, fecha: hoy(), avance }));
