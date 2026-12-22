// Todos los gastos de una o varias obras en una sola lista: compras, raya y destajos, y pagos a proveedor por contrato.
// La suma es la misma que v_costo_concepto más los pagos sin compra (lo que muestra la tarjeta de la obra).
import { sb, todo, porPartes } from '../../../core/base.js';
import { centavos, n } from '../../../core/formato.js';
const TIPOS = { raya: 'Raya', anticipo: 'Anticipo', abono: 'Abono', finiquito: 'Finiquito' };
// Lo más reciente primero.
export const recientes = (a, b) => String(b.fecha).localeCompare(String(a.fecha)) || String(b.creado).localeCompare(String(a.creado));
const porId = (filas) => Object.fromEntries(filas.map((x) => [x.id, x]));

export async function leerGastos(empresaId, obraIds) {
  const [compras, resumen, contratos, proveedores, trabajadores, tratos, sinCompra, tickets] = await Promise.all([
    todo(() => sb.from('compras').select('id,proyecto_id,fecha,folio,notas,proveedor_id,precios_incluyen_iva,tasa_iva,creado_en').in('proyecto_id', obraIds).neq('estado', 'cancelada').order('id')),
    todo(() => sb.from('v_compras_resumen').select('compra_id,por_pagar').in('proyecto_id', obraIds).order('compra_id')),
    todo(() => sb.from('contratos_mano_obra').select('id,proyecto_id,trabajador_id,forma_pago').in('proyecto_id', obraIds).order('id')),
    todo(() => sb.from('proveedores').select('id,nombre').eq('empresa_id', empresaId).order('id')),
    todo(() => sb.from('trabajadores').select('id,nombre').eq('empresa_id', empresaId).order('id')),
    todo(() => sb.from('contratos_proveedor').select('id,proveedor_id').in('proyecto_id', obraIds).order('id')),
    todo(() => sb.from('pagos').select('id,proyecto_id,fecha,monto,referencia,notas,contrato_proveedor_id,creado_en').in('proyecto_id', obraIds).is('compra_id', null).is('cancelado_en', null).order('id')),
    todo(() => sb.from('fotos_obra').select('id,compra_id,ruta').in('proyecto_id', obraIds).eq('tipo', 'ticket').is('cancelado_en', null).order('id')).catch(() => []),
  ]);
  const [lineas, rayas] = await Promise.all([
    porPartes(compras.map((c) => c.id), (ids) => sb.from('compra_lineas').select('id,compra_id,descripcion,cantidad,unidad,importe,concepto_id,partida_id').in('compra_id', ids).is('cancelado_en', null).order('id')),
    porPartes(contratos.map((c) => c.id), (ids) => sb.from('pagos_mano_obra').select('id,contrato_id,fecha,tipo,monto,notas,concepto_id,creado_en').in('contrato_id', ids).is('cancelado_en', null).order('id')),
  ]);
  const prov = porId(proveedores), trab = porId(trabajadores), contrato = porId(contratos), trato = porId(tratos);
  const debe = Object.fromEntries(resumen.map((x) => [x.compra_id, n(x.por_pagar)])), ticket = {};
  for (const t of tickets) if (t.compra_id) ticket[t.compra_id] = t.ruta;
  const nombre = (x) => (x && x.nombre) || null, gastos = [];

  // Una compra es un renglón; si repartió material en varias partidas, un renglón por partida.
  const grupos = new Map();
  for (const l of lineas) { const k = [l.compra_id, l.concepto_id, l.partida_id].join(':'); if (!grupos.has(k)) grupos.set(k, []); grupos.get(k).push(l); }
  const compra = porId(compras);
  for (const [k, ls] of grupos) {
    const c = compra[ls[0].compra_id], iva = c.precios_incluyen_iva ? 1 : 1 + n(c.tasa_iva);
    const renglones = ls.map((l) => ({ texto: l.descripcion, cantidad: n(l.cantidad), unidad: l.unidad, monto: centavos(n(l.importe) * iva) }));
    gastos.push({ id: k, obraId: c.proyecto_id, fecha: c.fecha, creado: c.creado_en, clase: 'materiales', tipo: 'Compra', compraId: c.id,
      que: renglones[0].texto + (renglones.length > 1 ? ` y ${renglones.length - 1} más` : ''), quien: nombre(prov[c.proveedor_id]),
      monto: centavos(renglones.reduce((s, r) => s + r.monto, 0)), conceptoId: ls[0].concepto_id, partidaId: ls[0].partida_id,
      folio: c.folio, notas: c.notas, renglones, ticket: ticket[c.id] || null, debe: debe[c.id] > 0 ? debe[c.id] : 0 });
  }
  for (const r of rayas) {
    const k = contrato[r.contrato_id];
    gastos.push({ id: r.id, obraId: k.proyecto_id, fecha: r.fecha, creado: r.creado_en, clase: k.forma_pago === 'destajo' ? 'sub' : 'mano', tipo: TIPOS[r.tipo] || 'Pago',
      que: nombre(trab[k.trabajador_id]) || 'Persona', quien: null, monto: n(r.monto), conceptoId: r.concepto_id, partidaId: null, notas: r.notas, debe: 0, ticket: null });
  }
  for (const p of sinCompra) {
    const t = trato[p.contrato_proveedor_id];
    gastos.push({ id: p.id, obraId: p.proyecto_id, fecha: p.fecha, creado: p.creado_en, clase: 'sub', tipo: TIPOS[p.referencia] || 'Pago',
      que: nombre(t && prov[t.proveedor_id]) || 'Pago a proveedor', quien: null, monto: n(p.monto), conceptoId: null, partidaId: null, notas: p.notas || (TIPOS[p.referencia] ? null : p.referencia), debe: 0, ticket: null });
  }
  return gastos.sort(recientes);
}
