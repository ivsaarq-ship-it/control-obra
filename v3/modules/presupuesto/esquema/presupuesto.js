// Guardar el presupuesto completo como versión nueva (la anterior queda en el historial). Migración 028: guardar_presupuesto.
import { uuid } from '../../../core/base.js';
import { guardar } from '../../../core/cola.js';
// capitulos: [{ nombre, conceptoId, partidas: [{ clave, texto, unidad, cantidad, pu, origen }] }]
export function guardarPresupuesto(d, capitulos, nombre) {
  const id = uuid(), total = capitulos.reduce((s, c) => s + c.partidas.reduce((a, p) => a + p.cantidad * p.pu, 0), 0);
  return guardar({ id, obraId: d.obra.id, titulo: 'Presupuesto de ' + d.obra.nombre, monto: Math.round(total * 100) / 100, hacer: { tipo: 'funcion', nombre: 'guardar_presupuesto', datos: { p: {
    id, proyecto_id: d.obra.id, nombre: nombre || null,
    capitulos: capitulos.map((c) => ({ nombre: c.nombre.trim(), concepto_id: c.conceptoId || null, partidas: c.partidas.map((p) => ({ clave: p.clave || null, texto: p.texto.trim(), unidad: p.unidad || null, cantidad: p.cantidad, pu: p.pu, origen: p.origen || null })) })),
  } } } });
}
// El presupuesto vigente de la obra, agrupado por capítulo como se edita.
export function capitulosDe(d) {
  const nombre = Object.fromEntries(d.conceptos.map((c) => [c.id, c.nombre])), caps = [];
  for (const r of [...d.partidas].sort((a, b) => a.orden - b.orden)) {
    const n = (r.capitulo || nombre[r.conceptoId] || 'Otros').trim(); let c = caps.find((x) => x.nombre.toLowerCase() === n.toLowerCase());
    if (!c) { c = { nombre: n, conceptoId: r.capitulo ? null : r.conceptoId, partidas: [] }; caps.push(c); }
    c.partidas.push({ clave: r.clave, texto: r.texto, unidad: r.unidad, cantidad: r.cantidad, pu: r.pu, origen: String(r.id).includes(':') ? null : r.id });
  }
  return caps;
}
