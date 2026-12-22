// Aprende de lo ya capturado: a qué partida va cada cosa y qué se repite.
import { sinAcentos } from '../../../core/formato.js';
import { agrupar } from '../../tablero/reglas/partidas.js';
const limpio = (t) => sinAcentos(t).replace(/[^a-z\s]/g, ' ').replace(/\s+/g, ' ').trim();
const palabras = (t) => limpio(t).split(' ').filter((x) => x.length > 3);

// Partidas para el menú: las del presupuesto, las que ya tienen gastos y, al final, los demás conceptos de la obra.
export function opcionesPartida(d) {
  const grupos = agrupar(d).filter((g) => g.id !== 'sin'), usados = new Set(grupos.flatMap((g) => g.conceptos.map((c) => c.id)));
  const opcion = (g) => ({ id: g.conceptos.length ? [...g.conceptos].sort((a, b) => b.presupuesto - a.presupuesto)[0].id : null, nombre: g.nombre, clase: g.enPresupuesto ? 'presupuesto' : 'fuera' });
  return [...grupos.map(opcion), ...d.conceptos.filter((c) => !usados.has(c.id)).sort((a, b) => a.orden - b.orden).map((c) => ({ id: c.id, nombre: c.nombre, clase: 'otros' }))];
}
// La partida del menú a la que pertenece un concepto (un capítulo puede juntar varios).
export function partidaDe(d, conceptoId) {
  if (!conceptoId) return null;
  const g = agrupar(d).find((x) => x.conceptos.some((c) => c.id === conceptoId));
  return g ? [...g.conceptos].sort((a, b) => b.presupuesto - a.presupuesto)[0].id : conceptoId;
}

// gastos: del más reciente al más viejo.
export function sugerirPartida(gastos, texto) {
  const t = limpio(texto); if (t.length < 3) return null;
  const compras = gastos.filter((g) => g.compraId && g.conceptoId);
  const igual = compras.find((g) => g.renglones.some((r) => limpio(r.texto) === t));
  if (igual) return igual.conceptoId;
  const votos = new Map();
  for (const p of new Set(palabras(texto))) for (const g of compras) if (g.renglones.some((r) => palabras(r.texto).includes(p))) votos.set(g.conceptoId, (votos.get(g.conceptoId) || 0) + 1);
  const orden = [...votos].sort((a, b) => b[1] - a[1]);
  return orden.length && (orden.length === 1 || orden[0][1] > orden[1][1]) ? orden[0][0] : null;
}
// Lo último que se capturó dice en qué partida se está trabajando.
const ultimo = (lista) => [...lista].sort((a, b) => String(b.creado).localeCompare(String(a.creado)))[0];
export const ultimaPartida = (gastos, persona) => { const g = ultimo(gastos.filter((x) => x.conceptoId && (!persona || x.personaId === persona))); return g ? g.conceptoId : null; };

// Compras que se repiten, con su último precio: se registran con un toque.
export function frecuentes(gastos, cuantas = 4) {
  const m = new Map();
  for (const g of gastos) if (g.compraId && g.renglones.length === 1 && g.monto > 0) { const k = limpio(g.que); if (!k) continue; const x = m.get(k) || { veces: 0, que: g.que, monto: g.monto, conceptoId: g.conceptoId }; x.veces++; m.set(k, x); }
  return [...m.values()].filter((x) => x.veces > 1).sort((a, b) => b.veces - a.veces).slice(0, cuantas);
}
