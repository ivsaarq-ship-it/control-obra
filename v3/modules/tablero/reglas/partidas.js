// Partida = capítulo del Excel. Cada gasto cae en su partida; lo que no está en el Excel queda aparte, sin perderse.
import { salud } from '../../obras/reglas/salud.js';
import { centavos, pesos, sumar, varios } from '../../../core/formato.js';
const SIN = 'sin';

function estadoDe(g, hayPresupuesto) {
  const s = salud(g);
  if (g.id === SIN) return { ...s, estado: 'Por acomodar', tono: 'amarillo', color: 'gris', motivo: 'Estos gastos no dicen a qué partida van.' };
  if (s.dinero == null) return s.fisico >= 100 ? { ...s, estado: 'Terminada', tono: 'verde', color: 'verde', motivo: null }
    : { ...s, estado: hayPresupuesto ? 'Fuera de presupuesto' : 'Sin presupuesto', tono: 'gris', color: 'gris', motivo: null };
  if (s.estado === 'Sobrecosto') return { ...s, color: 'rojo', motivo: `Se pasó ${pesos(-s.queda)}.` };
  if (s.estado === 'En orden') return { ...s, estado: 'En proceso', tono: 'amarillo', color: 'verde' };
  return { ...s, color: s.tono };
}

export function agrupar({ vigente, partidas, conceptos, gastos, extras }) {
  const concepto = Object.fromEntries(conceptos.map((c) => [c.id, c])), grupos = new Map(), partidaEn = {}, peso = {};
  const grupo = (id, nombre, orden, enPresupuesto) => { if (!grupos.has(id)) grupos.set(id, { id, nombre, orden, enPresupuesto, presupuesto: 0, extras: 0, conceptos: [], renglones: [], gastos: [] }); return grupos.get(id); };
  [...partidas].sort((a, b) => a.orden - b.orden || String(a.clave || '').localeCompare(String(b.clave || ''), 'es', { numeric: true })).forEach((r, i) => {
    const c = concepto[r.conceptoId], cap = (r.capitulo || '').trim();
    const g = cap ? grupo('cap:' + cap.toLowerCase(), cap, i, true) : c ? grupo('con:' + c.id, c.nombre, i, true) : grupo('cap:', 'Otros', i, true);
    g.presupuesto += r.importe; g.renglones.push(r); partidaEn[r.id] = g;
    if (c) { peso[c.id] ||= new Map(); peso[c.id].set(g, (peso[c.id].get(g) || 0) + r.importe); }
  });
  for (const [id, m] of Object.entries(peso)) for (const [g, valor] of m) g.conceptos.push({ id, nombre: concepto[id].nombre, avance: concepto[id].avance, presupuesto: valor });
  // Un extra aprobado con partida la agranda; sin partida solo agranda el total de la obra.
  for (const x of extras) if (x.partidaId && partidaEn[x.partidaId] && ['aprobado', 'cobrado'].includes(x.estado)) { const g = partidaEn[x.partidaId]; g.presupuesto += x.monto; g.extras += x.monto; }
  // Si un concepto está en dos partidas, el gasto sin renglón va a la que más vale.
  const casa = (id) => peso[id] && [...peso[id]].sort((a, b) => b[1] - a[1])[0][0];
  const suelto = (id) => { const c = concepto[id], g = grupo('con:' + id, c ? c.nombre : 'Concepto archivado', 1e6 + (c ? c.orden : 999), false); if (c && !g.conceptos.length) g.conceptos.push({ id, nombre: c.nombre, avance: c.avance, presupuesto: 0 }); return g; };
  for (const x of gastos) (partidaEn[x.partidaId] || casa(x.conceptoId) || (x.conceptoId ? suelto(x.conceptoId) : grupo(SIN, 'Sin partida', 1e9, false))).gastos.push(x);
  for (const c of conceptos) if (c.avance > 0 && !peso[c.id]) suelto(c.id);
  return [...grupos.values()].sort((a, b) => a.orden - b.orden).map((g) => {
    const lleno = { ...g, presupuesto: centavos(g.presupuesto), gastado: sumar(g.gastos, 'monto') };
    return { ...lleno, ...estadoDe(lleno, vigente > 0) };
  });
}

// La obra completa, con las mismas reglas de la tarjeta de Obras.
export function deLaObra(d, grupos) {
  return salud({ presupuesto: d.vigente, gastado: sumar(d.gastos, 'monto'), conceptos: grupos.flatMap((g) => g.conceptos) });
}

// En qué se ha ido el dinero. «Extras» = gastos en conceptos que no están en el presupuesto; cada peso cuenta una sola vez.
export function porTipo(grupos, hayPresupuesto) {
  const t = { materiales: 0, mano: 0, sub: 0, extras: 0 };
  for (const g of grupos) for (const x of g.gastos) t[hayPresupuesto && !g.enPresupuesto && g.id !== SIN ? 'extras' : x.clase] += x.monto;
  return [['materiales', 'Materiales'], ['mano', 'Mano de obra'], ['sub', 'Subcontratos'], ['extras', 'Extras (fuera de presupuesto)']].map(([id, nombre]) => ({ id, nombre, monto: centavos(t[id]) }));
}

export function porRevisar(d, grupos) {
  const r = [], pend = d.extras.filter((x) => x.estado === 'pendiente'), cobrar = d.extras.filter((x) => x.estado === 'aprobado');
  for (const g of grupos) if (g.tono === 'rojo') r.push({ tono: 'rojo', texto: g.nombre, detalle: g.motivo, va: { grupo: g.id } });
  for (const g of grupos) if (g.estado === 'Revisar') r.push({ tono: 'amarillo', texto: g.nombre, detalle: g.motivo, va: { grupo: g.id } });
  for (const g of grupos) if (g.id === SIN) r.push({ tono: 'amarillo', texto: varios(g.gastos.length, 'gasto sin partida', 'gastos sin partida'), detalle: pesos(g.gastado), va: { grupo: g.id } });
  const compras = new Map(d.gastos.filter((x) => x.debe > 0).map((x) => [x.compraId, x.debe]));
  if (compras.size) r.push({ tono: 'amarillo', texto: varios(compras.size, 'compra por pagar', 'compras por pagar'), detalle: pesos([...compras.values()].reduce((a, b) => a + b, 0)), va: { pestana: 'gastos', filtro: 'debe' } });
  if (pend.length) r.push({ tono: 'rojo', texto: varios(pend.length, 'extra por aprobar', 'extras por aprobar'), detalle: pesos(sumar(pend, 'monto')), va: { pestana: 'extras' } });
  if (cobrar.length) r.push({ tono: 'amarillo', texto: varios(cobrar.length, 'extra por cobrar', 'extras por cobrar'), detalle: pesos(sumar(cobrar, 'monto')), va: { pestana: 'extras' } });
  return [...r.filter((x) => x.tono === 'rojo'), ...r.filter((x) => x.tono !== 'rojo')];
}
