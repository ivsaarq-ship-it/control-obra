// Personal, asistencia y tratos. La raya se paga con registrarGasto, como todo lo demás.
import { sb, uuid, todo } from '../../../core/base.js';
import { guardar } from '../../../core/cola.js';
import { n } from '../../../core/formato.js';
const SEMANAS = 5; // cuántas semanas de asistencia se traen al celular

export async function leerPersonal(empresaId, obraIds) {
  const desde = new Date(Date.now() - SEMANAS * 7 * 864e5).toLocaleDateString('en-CA');
  const [personas, asistencias, tratos] = await Promise.all([
    todo(() => sb.from('trabajadores').select('id,nombre,oficio,sueldo_diario,archivado_en').eq('empresa_id', empresaId).order('id')),
    todo(() => sb.from('asistencias').select('id,trabajador_id,proyecto_id,fecha,valor,extra').eq('empresa_id', empresaId).gte('fecha', desde).order('id')),
    obraIds.length ? todo(() => sb.from('v_contratos_saldo').select('contrato_id,proyecto_id,trabajador_id,trabajador,forma_pago,monto_contratado,pagado,finiquitado,prestado').in('proyecto_id', obraIds).order('contrato_id')) : [],
  ]);
  return {
    personas: personas.map((p) => ({ id: p.id, nombre: p.nombre, oficio: p.oficio, sueldo: p.sueldo_diario == null ? null : n(p.sueldo_diario), archivada: !!p.archivado_en })),
    asistencias: asistencias.map((a) => ({ personaId: a.trabajador_id, obraId: a.proyecto_id, fecha: a.fecha, valor: n(a.valor), extra: n(a.extra) })),
    tratos: tratos.map((k) => ({ id: k.contrato_id, obraId: k.proyecto_id, personaId: k.trabajador_id, nombre: k.trabajador, destajo: k.forma_pago === 'destajo', monto: n(k.monto_contratado), pagado: n(k.pagado), cerrado: k.finiquitado, prestado: n(k.prestado) })),
  };
}

// Un día de una persona. valor: 1, 0.5, 0 (faltó) o null (sin marcar). extra: pesos.
export function ponerAsistencia({ empresaId, obraId, persona, fecha, valor, extra }, opciones) {
  const id = `${persona.id}:${fecha}`, titulo = `Asistencia de ${persona.nombre}`;
  if (valor == null && !extra) return guardar({ id, obraId, titulo, hacer: { tipo: 'quitar', tabla: 'asistencias', donde: { trabajador_id: persona.id, fecha } } }, opciones);
  return guardar({ id, obraId, titulo, hacer: { tipo: 'poner', tabla: 'asistencias', conflicto: 'trabajador_id,fecha', fila: { empresa_id: empresaId, proyecto_id: obraId, trabajador_id: persona.id, fecha, valor: valor || 0, extra: extra || 0 } } }, opciones);
}
export async function crearPersona(empresaId, { nombre, sueldo, oficio }) {
  const id = uuid();
  return guardar({ id, titulo: nombre, hacer: { tipo: 'crear', tabla: 'trabajadores', fila: { id, empresa_id: empresaId, nombre, sueldo_diario: sueldo, oficio: oficio || null } } });
}
export const corregirPersona = (p, fila) => guardar({ id: uuid(), titulo: p.nombre, hacer: { tipo: 'cambiar', tabla: 'trabajadores', clave: p.id, fila } });
export const cambiarTrato = (t, monto) => guardar({ id: uuid(), obraId: t.obraId, titulo: 'Trato de ' + t.nombre, hacer: { tipo: 'cambiar', tabla: 'contratos_mano_obra', clave: t.id, fila: { monto_contratado: monto } } });
