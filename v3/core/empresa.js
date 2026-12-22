// Empresa y obra abierta. La obra abierta se comparte con la app anterior (claves «co2:»).
import { sb, q, memoria } from './base.js';
export async function leerEmpresa() {
  const filas = await q(sb.from('empresas').select('id,nombre').is('archivado_en', null).order('creado_en'));
  return filas.find((e) => e.id === memoria.leer('co2:empresa')) || filas[0] || null;
}
export const listaObras = (empresaId) => q(sb.from('proyectos').select('id,nombre,ubicacion,empresa_id').eq('empresa_id', empresaId).is('archivado_en', null).order('creado_en'));
export const obraAbierta = { leer: () => memoria.leer('co2:proyecto'), guardar: (id) => memoria.guardar('co2:proyecto', id) };
