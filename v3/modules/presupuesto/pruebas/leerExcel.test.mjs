// Uso: node v3/modules/presupuesto/pruebas/leerExcel.test.mjs   ·   filas como las entrega core/excel.js (celdas combinadas una sola vez)
import assert from 'node:assert/strict';
import { leerPresupuesto } from '../reglas/leerExcel.js';
let n = 0; const ok = (a, b, m) => { assert.deepEqual(a, b, m); n++; console.log('OK ', m); };
const ivsa = [['Logo'], [], [null, null, 'tel.'], [], [], [], [], [], [null, 'OBRA'], [], [], [], [null, 'DESCRIPCION.', 'U', 'VOLUMEN', 'P. U.', 'TOTAL'], [1, 'PRELIMINARES', null, null, null, null],
  ['1.1', 'TRAZO Y NIVELACIÓN', 'M2', 120, 15.5, 1860], ['1.2', 'LIMPIEZA', 'LOTE', 1, 2500, 2500], [null, null, null, 'PRELIMINARES', null, 4360], [],
  [null, 'DESCRIPCION.', 'U', 'VOLUMEN', 'P. U.', 'TOTAL'], [2, 'ESTRUCTURA METÁLICA'], ['2.1', 'COLUMNA PTR 4X4', 'PZA', 8, 3250.75, 26006], [null, null, null, 'ESTRUCTURA METÁLICA', null, 26006], [],
  ['EL PRESENTE PRESUPUESTO…', null, null, 'PRELIMINARES', null, 4360], [null, null, null, 'SUB-TOTAL', null, 30366], [null, null, null, 'IVA 16%', null, 4858.56], ['SE REQUIERE ANTICIPO', null, null, 'TOTAL', null, 35224.56]];
const r = leerPresupuesto([{ nombre: 'Presupuesto', filas: ivsa }]);
ok(r.capitulos.map((c) => [c.nombre, c.partidas.length]), [['PRELIMINARES', 2], ['ESTRUCTURA METÁLICA', 1]], 'formato IVSa: capítulos y sus conceptos; sin subtotales, notas, IVA ni total');
ok(r.capitulos[0].partidas[0], { clave: '1.1', texto: 'TRAZO Y NIVELACIÓN', unidad: 'M2', cantidad: 120, pu: 15.5 }, 'cada concepto con clave, unidad, cantidad y precio');
ok(r.total, 30366, 'el total es antes de IVA');
const simple = [['Concepto', 'Unidad', 'Cantidad', 'Precio', 'Importe'], ['Cimentación'], ['Excavación', 'm3', '10', '$350.00', '$3,500.00'], ['Plantilla', 'm2', 20, null, 2400], ['Subtotal', null, null, null, 5900]];
const s = leerPresupuesto([{ nombre: 'Hoja1', filas: simple }]);
ok(s.capitulos.map((c) => [c.nombre, c.partidas.map((p) => [p.texto, p.cantidad, p.pu])]), [['Cimentación', [['Excavación', 10, 350], ['Plantilla', 20, 120]]]], 'Excel sencillo: precio sacado del importe si falta');
ok(leerPresupuesto([{ nombre: 'x', filas: [['hola'], ['mundo']] }]), null, 'sin encabezados no inventa nada');
console.log(n + ' pruebas de Excel OK');
