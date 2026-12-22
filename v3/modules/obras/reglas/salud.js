// Salud de una obra. El presupuesto es el del Excel más los extras aprobados; no hace falta precio de venta.
import { PARAMETROS } from '../../../core/parametros.js';
const num = (x) => Number(x || 0);

// Avance físico: cada concepto pesa lo que vale en el presupuesto. Sin presupuesto, promedio de lo registrado.
export function avanceFisico(conceptos) {
  const total = conceptos.reduce((s, c) => s + num(c.presupuesto), 0);
  if (total > 0) return conceptos.reduce((s, c) => s + num(c.presupuesto) * num(c.avance), 0) / total;
  const con = conceptos.filter((c) => num(c.avance) > 0);
  return con.length ? con.reduce((s, c) => s + num(c.avance), 0) / con.length : null;
}

export function salud({ presupuesto, gastado, conceptos }, p = PARAMETROS) {
  presupuesto = num(presupuesto); gastado = num(gastado);
  const fisico = avanceFisico(conceptos || []);
  const r = { presupuesto, gastado, fisico, queda: presupuesto - gastado, dinero: presupuesto > 0 ? gastado / presupuesto * 100 : null };
  if (presupuesto <= 0) return { ...r, estado: 'Sin presupuesto', tono: 'gris', motivo: null };
  if (gastado > presupuesto) return { ...r, estado: 'Sobrecosto', tono: 'rojo', motivo: 'Se gastó más de lo presupuestado.' };
  if (fisico >= p.avanceTerminada) return { ...r, estado: 'Terminada', tono: 'verde', motivo: null };
  if (r.dinero >= p.alertaPresupuesto) return { ...r, estado: 'Revisar', tono: 'amarillo', motivo: 'Queda poco presupuesto.' };
  const adelanto = r.dinero - num(fisico);
  if (adelanto > p.adelantoDinero) return { ...r, estado: 'Revisar', tono: 'amarillo', motivo: `El dinero va ${Math.round(adelanto)} puntos arriba del avance.` };
  if (!gastado && !num(fisico)) return { ...r, estado: 'Por iniciar', tono: 'gris', motivo: null };
  return { ...r, estado: 'En orden', tono: 'verde', motivo: null };
}
