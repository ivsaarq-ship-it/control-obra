// Lo que se manda: por obra (resumen por partida) o por partida (cada gasto). Texto para WhatsApp y filas para el Excel.
import { agrupar, deLaObra } from '../../tablero/reglas/partidas.js';
import { recientes, TIPOS } from '../../gastos/reglas/tipos.js';
import { pesos, porciento, fecha, sumar } from '../../../core/formato.js';
const tipoDe = (g) => g.tipo === 'gasto' ? 'Compra' : TIPOS[g.tipo] || 'Pago';

// partidaId: null = toda la obra. Regresa { titulo, grupos: [{ nombre, presupuesto, gastado, avance, gastos }], total, presupuesto }
export function desglose(d, partidaId = null) {
  const grupos = agrupar(d).filter((g) => !partidaId || g.id === partidaId), s = deLaObra(d, agrupar(d));
  return { obra: d.obra.nombre, titulo: partidaId && grupos[0] ? grupos[0].nombre : null, presupuesto: partidaId ? sumar(grupos, 'presupuesto') : s.presupuesto, avance: partidaId ? (grupos[0] && grupos[0].fisico) : s.fisico,
    total: sumar(grupos, 'gastado'), grupos: grupos.filter((g) => g.gastos.length || g.enPresupuesto).map((g) => ({ nombre: g.nombre, presupuesto: g.enPresupuesto ? g.presupuesto : 0, gastado: g.gastado, avance: g.fisico,
      gastos: [...g.gastos].sort(recientes).reverse().map((x) => ({ fecha: x.fecha, que: x.que, quien: x.tipo === 'gasto' ? x.quien : null, tipo: tipoDe(x), monto: x.monto, debe: x.debe })) })) };
}
// Texto para WhatsApp (con *negritas*). Por obra: una línea por partida. Por partida: cada gasto.
export function textoWhatsApp(x, hoy) {
  const ls = [`*${x.obra}*${x.titulo ? ' · ' + x.titulo : ''}`, `Al ${fecha(hoy)}`, ''];
  for (const g of x.grupos) {
    if (!g.gastado && !g.presupuesto) continue;
    ls.push(`*${g.nombre}:* ${pesos(g.gastado)}${g.presupuesto ? ` de ${pesos(g.presupuesto)}` : ''}${g.avance != null && g.avance > 0 ? ` · ${porciento(g.avance)} hecho` : ''}`);
    if (x.titulo) for (const m of g.gastos) ls.push(`${fecha(m.fecha)} ${m.que}${m.quien ? ' (' + m.quien + ')' : ''}: ${pesos(m.monto)}`);
  }
  ls.push('', `*Total gastado: ${pesos(x.total)}*`);
  if (x.presupuesto) ls.push(`Presupuesto: ${pesos(x.presupuesto)} · ${x.total > x.presupuesto ? 'se pasó ' + pesos(x.total - x.presupuesto) : 'quedan ' + pesos(x.presupuesto - x.total)}`);
  return ls.join('\n');
}
// Todas las obras en un mensaje.
export function textoGeneral(obras, hoy) {
  const ls = ['*Resumen de obras*', `Al ${fecha(hoy)}`, ''];
  for (const d of obras) { const s = deLaObra(d, agrupar(d)); ls.push(`*${d.obra.nombre}:* gastado ${pesos(s.gastado)}${s.presupuesto ? ` de ${pesos(s.presupuesto)}` : ''}${s.fisico ? ` · ${porciento(s.fisico)} de avance` : ''}`); }
  return ls.join('\n');
}
