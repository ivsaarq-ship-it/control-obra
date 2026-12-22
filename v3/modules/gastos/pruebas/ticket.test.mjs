// Uso: node v3/modules/gastos/pruebas/ticket.test.mjs   ·   textos como los que saca el lector de fotos (inventados)
import assert from 'node:assert/strict';
import { leerTicket } from '../reglas/ticket.js';
let n = 0; const ok = (a, b, m) => { assert.deepEqual(a, b, m); n++; console.log('OK ', m); };
const prov = ['Ferretería La Tuerca', 'Materiales El Roble', 'Distribuidora Monte Blanco de Guadalajara'];
const t1 = `FERRETERIA LA TUERCA\nSUC CENTRO\nFOLIO: 98765\nFECHA 15/12/2026 13:05\n2 PZA CODO PVC 1/2  24.00\nCEMENTO GRIS 50KG 1 245.00\nSUBTOTAL 269.00\nIVA 0.00\nTOTAL $269.00\nEFECTIVO 300.00\nCAMBIO 31.00`;
ok(leerTicket(t1, { proveedores: prov, hoy: '2026-12-22' }), { total: 269, fecha: '2026-12-15', folio: '98765', proveedor: 'Ferretería La Tuerca' }, 'ticket común: total, fecha, folio y tienda conocida');
const t2 = `MATERIALES EL ROBLE\nNOTA DE VENTA LP-15002\n18 DIC 2026\nARENA 1 M3 450.00\nGRAVA 1 M3 480.00\nIMPORTE TOTAL\n1,130.47\nGRACIAS`;
ok(leerTicket(t2, { proveedores: prov, hoy: '2026-12-22' }), { total: 1130.47, fecha: '2026-12-18', folio: 'LP-15002', proveedor: 'Materiales El Roble' }, 'total en el renglón de abajo y fecha con mes en letra');
const t3 = `ABARROTES\n20-12-26\nREFRESCO 2L 38.50\nHIELO 25.00\nPAGO CON TARJETA 63.50`;
ok(leerTicket(t3, { proveedores: prov, hoy: '2026-12-22' }), { total: 38.5, fecha: '2026-12-20', folio: null, proveedor: null }, 'sin TOTAL: el monto más grande que no es pago ni cambio');
ok(leerTicket('borroso sin numeros', { hoy: '2026-12-22' }), { total: null, fecha: null, folio: null, proveedor: null }, 'si no se lee nada, no inventa');
ok(leerTicket('TOTAL 100.00\nFECHA 01/02/2027', { hoy: '2026-12-22' }).fecha, null, 'no acepta fechas futuras');
console.log(n + ' pruebas de ticket OK');
