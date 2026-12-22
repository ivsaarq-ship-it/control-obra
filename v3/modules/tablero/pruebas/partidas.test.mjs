// Uso: node v3/modules/tablero/pruebas/partidas.test.mjs
import assert from 'node:assert/strict';
import { agrupar, deLaObra, porTipo, porRevisar } from '../reglas/partidas.js';
import { centavos, sinAcentos, porciento } from '../../../core/formato.js';
let n = 0; const ok = (a, b, m) => { assert.deepEqual(a, b, m); n++; console.log('OK ', m); };
const r = (id, capitulo, conceptoId, importe, orden) => ({ id, capitulo, conceptoId, importe, orden, clave: null });
const g = (id, conceptoId, monto, clase = 'materiales', mas = {}) => ({ id, conceptoId, monto, clase, partidaId: null, debe: 0, ...mas });
const d = {
  vigente: 100500,
  partidas: [r('r1', 'Preliminares', 'c1', 6000, 0), r('r2', 'Estructura', 'c2', 20000, 1), r('r3', 'Techos', 'c2', 5000, 2), r('r4', 'Techos', 'c3', 25000, 3), r('r5', 'Acabados', 'c4', 44000, 4)],
  conceptos: [{ id: 'c1', nombre: 'Trazo', orden: 1, avance: 100 }, { id: 'c2', nombre: 'Estructura', orden: 2, avance: 0 }, { id: 'c3', nombre: 'Teja', orden: 3, avance: 50 }, { id: 'c4', nombre: 'Pintura', orden: 4, avance: 0 }, { id: 'c5', nombre: 'Indirectos', orden: 5, avance: 0 }, { id: 'c6', nombre: 'Nada', orden: 6, avance: 0 }],
  gastos: [g('1', 'c1', 6451.6, 'mano'), g('2', 'c2', 5000), g('3', 'c2', 700, 'sub', { partidaId: 'r3' }), g('4', 'c5', 900), g('5', null, 250, 'mano'), g('6', 'c4', 0.1), g('7', 'c4', 0.2, 'materiales', { debe: 0.2, compraId: 'x' })],
  extras: [{ estado: 'aprobado', monto: 500, partidaId: null }, { estado: 'pendiente', monto: 900, partidaId: 'r5' }, { estado: 'cobrado', monto: 100, partidaId: 'r5' }],
};
const G = agrupar(d), de = (x) => G.find((y) => y.nombre === x);
ok(G.map((x) => x.nombre), ['Preliminares', 'Estructura', 'Techos', 'Acabados', 'Indirectos', 'Sin partida'], 'partidas en el orden del Excel; al final lo que está fuera; sin mostrar conceptos vacíos');
ok([de('Preliminares').estado, de('Preliminares').tono, de('Preliminares').motivo], ['Sobrecosto', 'rojo', 'Se pasó $451.60.'], 'sobrecosto en rojo aunque el avance sea 100%, con cuánto se pasó');
ok([de('Estructura').estado, de('Estructura').gastado], ['Revisar', 5000], 'gasto sin renglón: va a la partida donde el concepto vale más');
ok([de('Techos').gastado, de('Techos').estado], [700, 'En proceso'], 'gasto con renglón: va a la partida de ese renglón');
ok(Math.round(de('Techos').fisico * 10) / 10, 41.7, 'avance de la partida pesado por sus conceptos');
ok([de('Acabados').presupuesto, de('Acabados').gastado], [44100, 0.3], 'extra aprobado con partida la agranda; el pendiente no; centavos exactos');
ok([de('Indirectos').estado, de('Indirectos').enPresupuesto], ['Fuera de presupuesto', false], 'concepto que no está en el Excel queda aparte');
ok([de('Sin partida').estado, de('Sin partida').gastado], ['Por acomodar', 250], 'gasto sin concepto no se pierde');
const total = G.reduce((s, x) => s + x.gastado, 0);
ok(centavos(total), centavos(d.gastos.reduce((s, x) => s + x.monto, 0)), 'la suma de partidas es igual a la suma de gastos');
ok(porTipo(G, true).map((x) => x.monto), [5000.3, 6701.6, 700, 900], 'por tipo: cada peso cuenta una vez y lo de fuera va en Extras');
ok(centavos(porTipo(G, true).reduce((s, x) => s + x.monto, 0)), centavos(total), 'por tipo suma lo mismo que el total');
ok(porTipo(G, false).map((x) => x.monto), [5900.3, 6701.6, 700, 0], 'obra sin presupuesto: nada se marca como extra');
ok(porRevisar(d, G).map((x) => x.texto), ['Preliminares', '1 extra por aprobar', 'Estructura', '1 gasto sin partida', '1 compra por pagar', '1 extra por cobrar'], 'por revisar: primero lo rojo');
ok([deLaObra(d, G).presupuesto, deLaObra(d, G).gastado, Math.round(deLaObra(d, G).fisico * 100) / 100], [100500, 13301.9, 18.5], 'total de la obra con presupuesto vigente y avance pesado');
const vacia = { vigente: 0, partidas: [], conceptos: [{ id: 'a', nombre: 'Plomería', orden: 1, avance: 30 }, { id: 'b', nombre: 'Otro', orden: 2, avance: 0 }], gastos: [g('1', 'b', 10)], extras: [] };
ok(agrupar(vacia).map((x) => [x.nombre, x.estado]), [['Plomería', 'Sin presupuesto'], ['Otro', 'Sin presupuesto']], 'obra sin presupuesto: salen los conceptos con gasto o avance');
ok([centavos(1.005), centavos(-1.005), centavos(0.1 + 0.2), centavos(2.675 * 1)], [1.01, -1.01, 0.3, 2.68], 'medios centavos se redondean como en la base');
ok([sinAcentos('Cuñado Pérez'), porciento(6.516), porciento(41.66)], ['cunado perez', '6.5%', '42%'], 'textos y porcentajes');
console.log(n + ' pruebas de partidas OK');
