// Lee todo lo que usa la app en una sola vuelta: obras con su presupuesto, avance, gastos, extras y fotos; personal, tratos y cajas.
import { sb, q, uuid, todo, porPartes } from '../../../core/base.js';
import { guardar } from '../../../core/cola.js';
import { leerEmpresa, listaObras } from '../../../core/empresa.js';
import { hoy, n } from '../../../core/formato.js';
import { leerGastos } from '../../gastos/esquema/gastos.js';
import { leerExtras } from '../../extras/esquema/extras.js';
import { leerPersonal } from '../../raya/esquema/raya.js';

export async function leerTodo() {
  const { data, error } = await sb.auth.getSession(); if (!data.session) throw error || new Error('Se cerró tu sesión. Vuelve a entrar.'); // sin sesión la base responde vacío: no se confunde con «no hay obras»
  const empresa = await leerEmpresa(), lista = empresa ? await listaObras(empresa.id) : [], ids = lista.map((o) => o.id);
  if (!empresa) return { empresa: null, obras: [], personas: [], asistencias: [], tratos: [], cajas: [], proveedores: [] };
  const proveedores = todo(() => sb.from('proveedores').select('id,nombre,archivado_en').eq('empresa_id', empresa.id).order('id'));
  const personal = leerPersonal(empresa.id, ids);
  const [obras, gente, cajas, provs] = await Promise.all([
    ids.length ? leerObras(lista, { proveedores, trabajadores: personal.then((x) => x.personas) }) : [], personal,
    q(sb.from('cajas').select('id,nombre').eq('empresa_id', empresa.id).is('archivado_en', null).order('creado_en')), proveedores,
  ]);
  return { empresa, obras, ...gente, cajas, proveedores: provs.filter((p) => !p.archivado_en).map((p) => p.nombre) };
}

async function leerObras(lista, nombres) {
  const ids = lista.map((o) => o.id);
  const [finanzas, presupuestos, conceptos, avances, fotos, gastos, extras] = await Promise.all([
    q(sb.from('v_proyecto_finanzas').select('proyecto_id,presupuesto_vigente').in('proyecto_id', ids)),
    q(sb.from('presupuestos').select('id,proyecto_id,version').in('proyecto_id', ids).eq('estado', 'base')),
    todo(() => sb.from('conceptos_obra').select('id,proyecto_id,nombre,orden').in('proyecto_id', ids).order('id')),
    todo(() => sb.from('v_avance_concepto').select('proyecto_id,concepto_id,avance_real').in('proyecto_id', ids).order('concepto_id')),
    // Las fotos son un apoyo: si fallan, lo demás se muestra igual.
    todo(() => sb.from('fotos_obra').select('id,proyecto_id,concepto_id,ruta,nota,fecha,creado_en').in('proyecto_id', ids).eq('tipo', 'avance').is('cancelado_en', null).order('fecha', { ascending: false }).order('creado_en', { ascending: false }).order('id')).catch(() => []),
    leerGastos(ids, nombres), leerExtras(ids),
  ]);
  const partidas = await porPartes(presupuestos.map((p) => p.id), (x) => sb.from('partidas').select('id,presupuesto_id,capitulo,clave,descripcion,unidad,cantidad,precio_unitario,importe,concepto_id,orden').in('presupuesto_id', x).order('id'));
  const avance = Object.fromEntries(avances.map((a) => [a.concepto_id, n(a.avance_real)]));
  return lista.map((o) => {
    const suyo = (x) => x.proyecto_id === o.id, base = new Set(presupuestos.filter(suyo).map((p) => p.id));
    return { obra: { id: o.id, nombre: o.nombre, ubicacion: o.ubicacion, empresaId: o.empresa_id }, vigente: n((finanzas.find(suyo) || {}).presupuesto_vigente),
      partidas: partidas.filter((r) => base.has(r.presupuesto_id)).map((r) => ({ id: r.id, capitulo: r.capitulo, clave: r.clave, texto: r.descripcion, unidad: r.unidad, cantidad: n(r.cantidad), pu: n(r.precio_unitario), importe: n(r.importe), conceptoId: r.concepto_id, orden: n(r.orden) })),
      conceptos: conceptos.filter(suyo).map((c) => ({ id: c.id, nombre: c.nombre, orden: n(c.orden), avance: avance[c.id] || 0 })),
      gastos: gastos.filter((g) => g.obraId === o.id), extras: extras.filter((x) => x.obraId === o.id),
      fotos: fotos.filter(suyo).map((f) => ({ id: f.id, ruta: f.ruta, fecha: f.fecha, nota: f.nota, conceptoId: f.concepto_id })) };
  });
}

export function guardarAvance({ empresaId, obraId, concepto, avance }) {
  const id = uuid();
  return guardar({ id, obraId, titulo: `Avance de ${concepto.nombre}: ${avance}%`, hacer: { tipo: 'crear', tabla: 'avances_obra', fila: { id, empresa_id: empresaId, proyecto_id: obraId, concepto_id: concepto.id, fecha: hoy(), avance } } });
}
