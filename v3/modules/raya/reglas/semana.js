// Raya de la semana: se trabaja de lunes a sábado y lo pagado de lunes a domingo cuenta para esa semana.
import { masDias, centavos, sumar } from '../../../core/formato.js';
const dia = (f) => new Date(f + 'T12:00:00').getDay();
export const lunesDe = (f) => masDias(f, -((dia(f) + 6) % 7));
export const semanaDe = (f) => lunesDe(dia(f) === 0 ? masDias(f, -1) : f); // el domingo todavía se ve la semana que acaba de terminar
export const diasDe = (lunes) => Array.from({ length: 6 }, (_, i) => masDias(lunes, i));

// Una fila por persona: qué días vino a esta obra, cuáles estuvo en otra, cuánto ganó, cuánto se le dio y cuánto se le debe.
export function raya({ personas, asistencias, gastos, obraId, lunes }) {
  const dias = diasDe(lunes), domingo = masDias(lunes, 6);
  const pagos = gastos.filter((g) => g.tipo === 'raya' && g.fecha >= lunes && g.fecha <= domingo);
  const filas = personas.map((p) => {
    const mias = asistencias.filter((a) => a.personaId === p.id && dias.includes(a.fecha)), aqui = mias.filter((a) => a.obraId === obraId);
    const jornadas = aqui.reduce((s, a) => s + a.valor, 0), extra = sumar(aqui, 'extra'), suyos = pagos.filter((g) => g.personaId === p.id);
    const ganado = centavos(jornadas * (p.sueldo || 0) + extra), pagado = sumar(suyos, 'monto');
    return { persona: p, dia: Object.fromEntries(aqui.map((a) => [a.fecha, a])), otra: Object.fromEntries(mias.filter((a) => a.obraId !== obraId).map((a) => [a.fecha, a.obraId])),
      jornadas, extra, ganado, pagado, debe: centavos(ganado - pagado), pagos: suyos };
  }).filter((f) => !f.persona.archivada && f.persona.sueldo != null || f.jornadas || f.pagado);
  const activo = (f) => f.jornadas || f.pagado ? 0 : 1;
  return filas.sort((a, b) => activo(a) - activo(b) || a.persona.nombre.localeCompare(b.persona.nombre, 'es'));
}
// Lo que falta de pagar de un trato a destajo (puede ser negativo si se le dio de más).
export const faltaTrato = (t) => centavos(t.monto - t.pagado);
