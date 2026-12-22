// Extras y descuentos al presupuesto. Pendiente → aprobado (suma al presupuesto) → cobrado (con fecha).
import { sb, q, uuid, todo, cambiar } from '../../../core/base.js';
import { hoy, n } from '../../../core/formato.js';
export async function leerExtras(obraIds) {
  const filas = await todo(() => sb.from('cambios').select('id,proyecto_id,partida_id,tipo,descripcion,importe,estado,cobrado_en,creado_en').in('proyecto_id', obraIds).is('archivado_en', null).order('creado_en', { ascending: false }).order('id'));
  return filas.map((x) => ({ id: x.id, obraId: x.proyecto_id, partidaId: x.partida_id, texto: x.descripcion, monto: n(x.importe), fecha: x.creado_en,
    cobradoEn: x.cobrado_en, estado: x.estado === 'aprobado' && x.cobrado_en ? 'cobrado' : x.estado }));
}
export const crearExtra = ({ empresaId, obraId, texto, monto, descuento, aprobado }) => q(sb.from('cambios').insert({ id: uuid(), empresa_id: empresaId, proyecto_id: obraId,
  tipo: descuento ? 'reduccion' : 'extra', descripcion: texto, importe: descuento ? -Math.abs(monto) : Math.abs(monto),
  estado: aprobado ? 'aprobado' : 'pendiente', decidido_en: aprobado ? new Date().toISOString() : null }));
export const decidirExtra = (id, estado) => cambiar(sb.from('cambios').update({ estado }).eq('id', id));
export const cobrarExtra = (id, cobrado) => cambiar(sb.from('cambios').update({ cobrado_en: cobrado ? hoy() : null }).eq('id', id));
