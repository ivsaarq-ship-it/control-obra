// Uso: node v3/modules/raya/pruebas/semana.test.mjs
import assert from 'node:assert/strict';
import { raya, semanaDe, diasDe, lunesDe } from '../reglas/semana.js';
let n = 0; const ok = (a, b, m) => { assert.deepEqual(a, b, m); n++; console.log('OK ', m); };
ok([semanaDe('2026-12-22'), semanaDe('2026-12-27'), semanaDe('2026-12-21'), lunesDe('2026-12-27')], ['2026-12-21', '2026-12-21', '2026-12-21', '2026-12-21'], 'semana de lunes; el domingo sigue en la que terminó');
ok(diasDe('2026-12-21'), ['2026-12-21', '2026-12-22', '2026-12-23', '2026-12-24', '2026-12-25', '2026-12-26'], 'lunes a sábado');
const personas = [{ id: 'a', nombre: 'Tomás', sueldo: 500 }, { id: 'b', nombre: 'Quique', sueldo: 250 }, { id: 'c', nombre: 'Rubén', sueldo: null }, { id: 'd', nombre: 'Ya no viene', sueldo: 300, archivada: true }];
const asistencias = [
  { personaId: 'a', obraId: 'o1', fecha: '2026-12-21', valor: 1, extra: 0 }, { personaId: 'a', obraId: 'o1', fecha: '2026-12-22', valor: 0.5, extra: 100 },
  { personaId: 'a', obraId: 'o2', fecha: '2026-12-23', valor: 1, extra: 0 }, { personaId: 'b', obraId: 'o1', fecha: '2026-12-19', valor: 1, extra: 0 }];
const gastos = [{ tipo: 'raya', personaId: 'a', fecha: '2026-12-27', monto: 300 }, { tipo: 'raya', personaId: 'a', fecha: '2026-12-20', monto: 999 }, { tipo: 'anticipo', personaId: 'c', fecha: '2026-12-22', monto: 1000 }];
const r = raya({ personas, asistencias, gastos, obraId: 'o1', lunes: '2026-12-21' });
ok(r.map((f) => f.persona.nombre), ['Tomás', 'Quique'], 'salen los que cobran por día; primero los que trabajaron; no los archivados ni los de destajo');
ok([r[0].jornadas, r[0].extra, r[0].ganado, r[0].pagado, r[0].debe], [1.5, 100, 850, 300, 550], 'días, extra, ganado, pagado el domingo y lo que se debe');
ok([Object.keys(r[0].dia), r[0].otra], [['2026-12-21', '2026-12-22'], { '2026-12-23': 'o2' }], 'los días en otra obra se marcan aparte y no suman aquí');
ok([r[1].ganado, r[1].debe], [0, 0], 'lo de la semana pasada no cuenta');
console.log(n + ' pruebas de raya OK');
