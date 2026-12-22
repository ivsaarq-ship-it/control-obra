// Uso: node v3/modules/gastos/pruebas/dictado.test.mjs   ·   frases como las que se dictan en obra
import assert from 'node:assert/strict';
import { entender } from '../reglas/dictado.js';
import { conCifras } from '../reglas/numeros.js';
let n = 0; const ok = (a, b, m) => { assert.deepEqual(a, b, m); n++; console.log('OK ', m); };
const c = { hoy: '2026-12-22', // martes
  partidas: [['p1', 'Preliminares'], ['p2', 'Firme y concreto'], ['p3', 'Estructura'], ['p4', 'Techumbre'], ['p5', 'Muros'], ['p6', 'Acabados'], ['p7', 'Indirectos'], ['p8', 'Pasto alfombra alrededor del rodete']].map(([id, nombre]) => ({ id, nombre })),
  personas: [{ id: 'i', nombre: 'Tomás Vela', sueldo: 500 }, { id: 'p', nombre: 'Quique', sueldo: 250 }, { id: 'c', nombre: 'Cuñado Quique', sueldo: 400 }, { id: 'j', nombre: 'Rubén (herrero)', sueldo: null }, { id: 'k', nombre: 'Brandon', sueldo: null }],
  tratos: [{ personaId: 'j', destajo: true, cerrado: false }], proveedores: ['Aceros Rentería Casa y Jardín', 'Distribuidora Monte Blanco de Guadalajara', 'Casa Ferretera (Suc. 12 GDL)', 'Tornillos Ferre-Materiales'],
  sugerir: (t) => /gasolina/i.test(t) ? 'p7' : null };
const corto = (t) => entender(t, c).map((x) => x.tipo === 'asistencia' ? ['asistencia', x.texto, x.valor] : x.tipo === 'avance' ? ['avance', x.conceptoId, x.avance] : [x.tipo, x.texto, x.monto, ...(x.conceptoId ? [x.conceptoId] : [])]);
for (const [a, b] of [['mil quinientos', '1500'], ['2 mil 500', '2500'], ['dos mil quinientos cincuenta', '2550'], ['ciento cincuenta y cinco', '155'], ['mil', '1000'], ['quinientos', '500'], ['veinticinco', '25'], ['treinta y un mil', '31000'], ['un bulto', 'un bulto'], ['5 bultos', '5 bultos'], ['mil 250 y luego 300', '1250 y luego 300']]) ok(conCifras(a), b, `número: ${a} = ${b}`);
const casos = [
  ['gasté 160 en humus de lombriz', [['gasto', 'Humus de lombriz', 160]]],
  ['súmale 150 pesos de soldadura', [['gasto', 'Soldadura', 150]]],
  ['300 pesos más de piedra y grava', [['gasto', 'Piedra y grava', 300]]],
  ['cemento 1250 en estructura', [['gasto', 'Cemento', 1250, 'p3']]],
  ['cemento 1250 estructura', [['gasto', 'Cemento', 1250, 'p3']]],
  ['compré 5 bultos de cemento a 250 para la estructura', [['gasto', '5 bultos de cemento', 1250, 'p3']]],
  ['cemento 5 bultos a 250 pesos cada uno', [['gasto', 'Cemento 5 bultos', 1250]]],
  ['Gastos: 150 de jal con tierra negra, 100 pesos de arena de río. 100 pesos de flete de piedras.', [['gasto', 'Jal con tierra negra', 150], ['gasto', 'Arena de río', 100], ['gasto', 'Flete de piedras', 100]]],
  ['Estufa 1800, conexiones para boiler 1200, gasolina y varios 600.', [['gasto', 'Estufa', 1800], ['gasto', 'Conexiones para boiler', 1200], ['gasto', 'Gasolina y varios', 600, 'p7']]],
  ['740 luces, 250 instalación, 500 mano de obra Tomás', [['gasto', 'Luces', 740], ['gasto', 'Instalación', 250], ['raya', 'Tomás Vela', 500]]],
  ['Pago Tomás 800 kike 250', [['raya', 'Tomás Vela', 800], ['raya', 'Quique', 250]]],
  ['Rubén herrero mil, Tomás dos mil, kike setecientos cincuenta y Brandon 350', [['abono', 'Rubén (herrero)', 1000], ['raya', 'Tomás Vela', 2000], ['raya', 'Quique', 750], ['anticipo', 'Brandon', 350]]],
  ['agrégale 150 pesos de abono a Tomás', [['raya', 'Tomás Vela', 150]]],
  ['anticipo a Rubén de 2 mil para techumbre', [['anticipo', 'Rubén (herrero)', 2000, 'p4']]],
  ['finiquito de Rubén 3000', [['finiquito', 'Rubén (herrero)', 3000]]],
  ['anticipo 1500 a don Beto en muros', [['anticipo', 'Don Beto', 1500, 'p5']]],
  ['cuñado 200', [['raya', 'Cuñado Quique', 200]]],
  ['agregar hoy día de Tomás y medio de kike', [['asistencia', 'Tomás Vela', 1], ['asistencia', 'Quique', 0.5]]],
  ['Tomás y kike vinieron hoy', [['asistencia', 'Tomás Vela', 1], ['asistencia', 'Quique', 1]]],
  ['faltó kike', [['asistencia', 'Quique', 0]]],
  ['avance de estructura 40 por ciento', [['avance', 'p3', 40]]],
  ['preliminares terminado', [['avance', 'p1', 100]]],
  ['varilla de 3/8 480 pesos', [['gasto', 'Varilla de 3/8', 480]]],
  ['4 focos 200', [['gasto', '4 focos', 200]]],
  ['polín de 2x4 1,350.50', [['gasto', 'Polín de 2x4', 1350.5]]],
  ['cemento 250, varilla 300, todo para estructura', [['gasto', 'Cemento', 250, 'p3'], ['gasto', 'Varilla', 300, 'p3']]],
  ['concreto 500', [['gasto', 'Concreto', 500, 'p2']]],
  ['comida para Tomás 180', [['gasto', 'Comida para Tomás', 180]]],
  ['100 de gasolina', [['gasto', 'Gasolina', 100, 'p7']]],
  ['cemento y sellador 587 en Rentería con tarjeta', [['gasto', 'Cemento y sellador', 587]]],
];
for (const [t, r] of casos) ok(corto(t), r, t);
const u = (t) => entender(t, c)[0];
ok([u('cemento y sellador 587 en Rentería con tarjeta').proveedor, u('cemento y sellador 587 en Rentería con tarjeta').metodo], ['Aceros Rentería Casa y Jardín', 'tarjeta'], 'reconoce el proveedor y la forma de pago');
ok(u('cemento 548 en Monte Blanco').proveedor, 'Distribuidora Monte Blanco de Guadalajara', 'reconoce el proveedor por su nombre corto');
ok(u('compré block 900 y lo debo').pagado, false, '«lo debo» queda por pagar');
ok(entender('ayer cemento 250, varilla 300', c).map((x) => x.fecha), ['2026-12-21', '2026-12-21'], 'la fecha dicha al inicio vale para todo');
ok([u('el sábado kike 250').fecha, u('el 18 de diciembre grava 200').fecha, u('gasolina 100').fecha], ['2026-12-19', '2026-12-18', '2026-12-22'], 'fechas: sábado pasado, 18 de diciembre y hoy');
ok(corto('A ver, el día de hoy agrega kike mediodía y su cuñado 180'), [['asistencia', 'Quique', 0.5], ['raya', 'Cuñado Quique', 180]], 'asistencia y pago en la misma frase');
ok(corto('Ok, a kike le di 600, a Tomás le di 1200 y les dejé 40 para la coca'), [['raya', 'Quique', 600], ['raya', 'Tomás Vela', 1200], ['gasto', 'Coca', 40]], 'plática normal: se quitan las muletillas');
ok(corto('le di mil pesos a Rubén para la estructura'), [['abono', 'Rubén (herrero)', 1000, 'p3']], 'pago dicho de corrido, con su partida');
ok(corto('compré dos botes de pintura en 900 pesos para muros'), [['gasto', '2 botes de pintura', 900, 'p5']], 'cantidad con letra y monto con «en»');
ok(corto('varilla de tres octavos 10 piezas 1800'), [['gasto', 'Varilla de 3 octavos 10 piezas', 1800]], 'las medidas no se confunden con dinero');
ok(corto('ya quedó la estructura'), [['avance', 'p3', 100]], '«ya quedó» es avance terminado');
for (const t of ['Tomás trabajó 2 días y 2 medios días', 'préstamo a Tomás 500', 'Tomás y kike 500', 'los dos vinieron hoy', 'hoy no se movió la camioneta']) ok(corto(t).map((x) => x[0]), ['duda'], `no adivina: «${t}»`);
ok(u('compré material por 2,300 en Monte Blanco y lo debo').texto, 'Material', 'no deja preposiciones colgando');
ok(entender('gasolina 100 de caja grande', { ...c, cajas: [{ id: 'g', nombre: 'Caja grande' }, { id: 'm', nombre: 'Mi bolsa' }] }).map((x) => [x.texto, x.cajaId]), [['Gasolina', 'g']], 'reconoce de qué caja salió');
ok(entender('   ', c), [], 'sin texto no inventa nada');
console.log(n + ' pruebas de dictado OK');
