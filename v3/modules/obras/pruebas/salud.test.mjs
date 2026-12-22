// Uso: node v3/modules/obras/pruebas/salud.test.mjs
import assert from 'node:assert/strict';
import { salud, avanceFisico } from '../reglas/salud.js';
const caso = (d) => { const s = salud(d); return [s.estado, s.tono]; };
let n = 0; const ok = (a, b, m) => { assert.deepEqual(a, b, m); n++; console.log('OK ', m); };
ok(avanceFisico([{ presupuesto: 100, avance: 100 }, { presupuesto: 900, avance: 0 }]), 10, 'el avance pesa según el presupuesto (100% de lo chico = 10%)');
ok(avanceFisico([{ presupuesto: 0, avance: 40 }, { presupuesto: 0, avance: 0 }]), 40, 'sin presupuesto: promedio de lo que tiene avance');
ok(avanceFisico([]), null, 'sin conceptos no inventa avance');
ok(caso({ presupuesto: 0, gastado: 500, conceptos: [] }), ['Sin presupuesto', 'gris'], 'sin presupuesto se dice, no se marca bien ni mal');
ok(caso({ presupuesto: 1000, gastado: 0, conceptos: [{ presupuesto: 1000, avance: 0 }] }), ['Por iniciar', 'gris'], 'sin gasto ni avance: por iniciar');
ok(caso({ presupuesto: 1000, gastado: 60, conceptos: [{ presupuesto: 1000, avance: 3 }] }), ['En orden', 'verde'], 'dinero apenas arriba del avance: en orden');
ok(caso({ presupuesto: 1000, gastado: 300, conceptos: [{ presupuesto: 1000, avance: 10 }] }), ['Revisar', 'amarillo'], 'dinero 20 puntos arriba del avance: revisar');
ok(caso({ presupuesto: 1000, gastado: 900, conceptos: [{ presupuesto: 1000, avance: 95 }] }), ['Revisar', 'amarillo'], 'desde 90% gastado: revisar');
ok(caso({ presupuesto: 1000, gastado: 1000, conceptos: [{ presupuesto: 1000, avance: 100 }] }), ['Terminada', 'verde'], 'terminada sin pasarse: verde');
ok(caso({ presupuesto: 1000, gastado: 1000.01, conceptos: [{ presupuesto: 1000, avance: 100 }] }), ['Sobrecosto', 'rojo'], 'un centavo arriba: sobrecosto');
ok(salud({ presupuesto: '1000.40', gastado: '250.15', conceptos: [] }).queda.toFixed(2), '750.25', 'queda = presupuesto vigente − gastado');
console.log(n + ' pruebas de salud OK');
