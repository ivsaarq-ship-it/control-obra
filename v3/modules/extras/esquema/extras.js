// Extras y descuentos al presupuesto. Pendiente → aprobado (suma al presupuesto) → cobrado (con fecha).
import { sb, uuid, todo } from '../../../core/base.js';
import { guardar } from '../../../core/cola.js';
import { hoy, n } from '../../../core/formato.js';
export async function leerExtras(obraIds) {
  const filas = await todo(() => sb.from('cambios').select('id,proyecto_id,partida_id,tipo,descripcion,importe,estado,cobrado_en,creado_en').in('proyecto_id', obraIds).is('archivado_en', null).order('creado_en', { ascending: false }).order('id'));
  return filas.map((x) => ({ id: x.id, obraId: x.proyecto_id, partidaId: x.partida_id, texto: x.descripcion, monto: n(x.importe), fecha: x.creado_en, cobradoEn: x.cobrado_en, estado: x.estado === 'aprobado' && x.cobrado_en ? 'cobrado' : x.estado }));
}
export function crearExtra({ empresaId, obraId, texto, monto, descuento, aprobado }) {
  const id = uuid(), importe = descuento ? -Math.abs(monto) : Math.abs(monto);
  return guardar({ id, obraId, titulo: 'Extra: ' + texto, monto: importe, hacer: { tipo: 'crear', tabla: 'cambios', fila: { id, empresa_id: empresaId, proyecto_id: obraId, tipo: descuento ? 'reduccion' : 'extra', descripcion: texto, importe,
    estado: aprobado ? 'aprobado' : 'pendiente', decidido_en: aprobado ? new Date().toISOString() : null } } });
}
const cambiar = (x, fila) => guardar({ id: uuid(), obraId: x.obraId, titulo: 'Extra: ' + x.texto, hacer: { tipo: 'cambiar', tabla: 'cambios', clave: x.id, fila } });
export const decidirExtra = (x, estado) => cambiar(x, { estado });
export const cobrarExtra = (x, cobrado) => cambiar(x, { cobrado_en: cobrado ? hoy() : null });
