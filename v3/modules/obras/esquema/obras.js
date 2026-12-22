// Crear y corregir obras. Sus totales salen de todo lo que ya se leyó (tablero).
import { uuid } from '../../../core/base.js';
import { guardar } from '../../../core/cola.js';
export async function crearObra(empresaId, { nombre, ubicacion }) {
  const id = uuid();
  return { id, listo: await guardar({ id, obraId: id, titulo: 'Obra ' + nombre, hacer: { tipo: 'crear', tabla: 'proyectos', fila: { id, empresa_id: empresaId, nombre, ubicacion: ubicacion || null } } }) };
}
export const corregirObra = (id, { nombre, ubicacion }) => guardar({ id: uuid(), obraId: id, titulo: 'Cambios de ' + nombre, hacer: { tipo: 'cambiar', tabla: 'proyectos', clave: id, fila: { nombre, ubicacion: ubicacion || null } } });
