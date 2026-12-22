// Guardar lo que se captura. Las cuentas y el historial los lleva la base (migración 028); aquí solo se arma lo que se manda.
import { uuid } from '../../../core/base.js';
import { guardar } from '../../../core/cola.js';
const funcion = (nombre, datos) => ({ tipo: 'funcion', nombre, datos });

// d: { obraId, tipo, monto, fecha, conceptoId | conceptoNuevo, concepto, proveedor, folio, pagado, metodo, persona{id,nombre}, contratoId, trato, sueldo, cajaId, notas }
export async function registrarGasto(d) {
  const id = d.id || uuid(), titulo = d.tipo === 'gasto' ? d.concepto : d.persona.nombre;
  const p = { id, proyecto_id: d.obraId, tipo: d.tipo, monto: d.monto, fecha: d.fecha, concepto_id: d.conceptoId || null, concepto_nuevo: d.conceptoNuevo || null, caja_id: d.cajaId || null, notas: d.notas || null,
    ...(d.tipo === 'gasto' ? { concepto: d.concepto, proveedor: d.proveedor || null, folio: d.folio || null, pagado: d.pagado !== false, metodo: d.metodo || 'efectivo' }
      : { contrato_id: d.contratoId || null, trabajador_id: d.contratoId ? null : (d.persona.id || null), persona: d.persona.id ? null : d.persona.nombre, trato: d.trato ?? null, sueldo: d.sueldo ?? null }) };
  return { id, listo: await guardar({ id, obraId: d.obraId, titulo, monto: d.monto, ver: { persona: d.persona || null }, hacer: funcion('registrar_gasto', { p }) }) };
}
// cambios: solo lo que cambió. Un pago a persona se guarda como registro nuevo; regresa la clave vigente.
export async function corregirGasto(g, cambios, ver = {}) {
  const nuevo = g.compraId ? null : uuid(), id = g.compraId || g.id;
  const p = { id, ...(nuevo ? { nuevo_id: nuevo } : {}), ...cambios };
  return { id: nuevo || id, listo: await guardar({ id: nuevo || uuid(), obraId: g.obraId, titulo: 'Corrección de ' + g.que, monto: cambios.monto, ver: ver.persona ? { persona: { id: ver.persona.id, nombre: ver.persona.nombre } } : null, hacer: funcion('corregir_gasto', { p }) }) };
}
export const cancelarGasto = (g, motivo) => guardar({ id: uuid(), obraId: g.obraId, titulo: 'Cancelar ' + g.que, monto: g.monto, hacer: funcion('cancelar_gasto', { p_id: g.compraId || g.id, p_motivo: motivo || null }) });
export const pagarCompra = (g) => { const id = uuid(); return guardar({ id, obraId: g.obraId, titulo: 'Pagar ' + g.que, monto: g.debe, hacer: funcion('pagar_compra', { p_id: id, p_compra: g.compraId }) }); };
