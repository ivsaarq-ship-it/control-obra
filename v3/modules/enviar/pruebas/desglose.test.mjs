// Uso: node v3/modules/enviar/pruebas/desglose.test.mjs
import assert from 'node:assert/strict';
import { desglose, textoWhatsApp, textoGeneral } from '../reglas/desglose.js';
let n = 0; const ok = (a, b, m) => { assert.deepEqual(a, b, m); n++; console.log('OK ', m); };
const d = { obra: { id: 'o', nombre: 'Casa Prueba' }, vigente: 10000,
  partidas: [{ id: 'r1', capitulo: 'Estructura', conceptoId: 'c1', importe: 6000, orden: 0 }, { id: 'r2', capitulo: 'Pintura', conceptoId: 'c2', importe: 4000, orden: 1 }],
  conceptos: [{ id: 'c1', nombre: 'Estructura', orden: 1, avance: 50 }, { id: 'c2', nombre: 'Pintura', orden: 2, avance: 0 }],
  gastos: [{ id: 'g1', conceptoId: 'c1', monto: 1250, clase: 'materiales', tipo: 'gasto', que: 'Cemento', quien: 'Tienda', fecha: '2026-12-20', creado: '1', debe: 0 }, { id: 'g2', conceptoId: 'c1', monto: 500, clase: 'mano', tipo: 'raya', que: 'Tomás', fecha: '2026-12-21', creado: '2', debe: 0 }],
  extras: [] };
const x = desglose(d);
ok([x.total, x.presupuesto, x.grupos.map((g) => [g.nombre, g.gastado, g.presupuesto])], [1750, 10000, [['Estructura', 1750, 6000], ['Pintura', 0, 4000]]], 'por obra: cada partida con lo gastado y su presupuesto');
ok(textoWhatsApp(x, '2026-12-22').split('\n'), ['*Casa Prueba*', 'Al 22 dic', '', '*Estructura:* $1,750.00 de $6,000.00 · 50% hecho', '*Pintura:* $0.00 de $4,000.00', '', '*Total gastado: $1,750.00*', 'Presupuesto: $10,000.00 · quedan $8,250.00'], 'texto para WhatsApp de la obra');
const p = desglose(d, 'cap:estructura');
ok(textoWhatsApp(p, '2026-12-22').split('\n').slice(3, 6), ['*Estructura:* $1,750.00 de $6,000.00 · 50% hecho', '20 dic Cemento (Tienda): $1,250.00', '21 dic Tomás: $500.00'], 'por partida: cada gasto, del más viejo al más nuevo');
ok(textoGeneral([d], '2026-12-22').split('\n')[3], '*Casa Prueba:* gastado $1,750.00 de $10,000.00 · 30% de avance', 'resumen de todas las obras');
console.log(n + ' pruebas de desglose OK');
