// Botón ⋯ : cambiar de obra, mandar, presupuesto, raya, editar la obra y lo que todavía vive en la app anterior.
import { h, icono, hoja } from '../../../ui/piezas.js';
import { hoy } from '../../../core/formato.js';
import { memoria } from '../../../core/base.js';
import { almacen } from '../../../core/almacen.js';
import { obraAbierta } from '../../../core/empresa.js';
import { refrescar } from '../../../ui/carga.js';
import { abrirEnviar, compartir } from '../../enviar/pantalla/enviar.js';
import { textoGeneral } from '../../enviar/reglas/desglose.js';
import { abrirPresupuesto } from '../../presupuesto/pantalla/presupuesto.js';
import { abrirRaya } from '../../raya/pantalla/raya.js';
import { abrirDictado } from '../../gastos/pantalla/dictar.js';
import { formularioObra } from '../../obras/pantalla/obras.js';
// Pantallas de la app anterior, con la misma obra abierta.
const ANTERIOR = [['cajas', 'Cajas y cortes'], ['pagos', 'Personal y préstamos'], ['calendario', 'Calendario'], ['tareas', 'Tareas y pendientes'], ['planos', 'Planos y documentos'], ['permisos', 'Permisos y trámites'], ['reporte', 'Reporte']];
const irAnterior = (vista) => { memoria.guardar('co2:volverA', { vista, t: Date.now() }); location.href = '../v2/'; };
const opcion = (ic, texto, accion) => h('button', { class: 'opcion', type: 'button', onclick: accion }, icono(ic), h('span', {}, texto), icono('derecha'));

export function menuObra(d, { irObras }) {
  const otras = (almacen.ver() || { obras: [] }).obras.filter((x) => x.obra.id !== d.obra.id);
  const v = hoja(d.obra.nombre, [
    otras.length ? h('section', {}, h('h3', {}, 'Cambiar de obra'), h('div', { class: 'chips' }, otras.map((x) => h('button', { class: 'chip', type: 'button', onclick: async () => { obraAbierta.guardar(x.obra.id); await v.cerrar(); refrescar(); } }, x.obra.nombre)))) : null,
    h('div', { class: 'opciones' },
      opcion('mandar', 'Mandar desglose (WhatsApp o Excel)', async () => { await v.cerrar(); abrirEnviar(d); }),
      opcion('semana', 'Raya de la semana y tratos', async () => { await v.cerrar(); abrirRaya(d.obra.id); }),
      opcion('micro', 'Dictar varias cosas', async () => { await v.cerrar(); abrirDictado({ obraId: d.obra.id }); }),
      opcion('hoja', d.partidas.length ? 'Presupuesto (editar o subir Excel)' : 'Subir presupuesto (Excel)', async () => { await v.cerrar(); abrirPresupuesto(d.obra.id); }),
      opcion('lapiz', 'Editar nombre y lugar de la obra', async () => { await v.cerrar(); formularioObra({ obra: d.obra }); }),
      opcion('casa', 'Ver todas las obras', async () => { await v.cerrar(); irObras(); })),
    h('section', {}, h('h3', {}, 'En la app anterior'), h('div', { class: 'opciones' }, ANTERIOR.map(([vista, t]) => opcion('derecha', t, () => { obraAbierta.guardar(d.obra.id); irAnterior(vista); })))),
  ]);
}
export function menuGeneral() {
  const todo = almacen.ver();
  hoja('Todas las obras', h('div', { class: 'opciones' },
    todo && todo.obras.length ? opcion('mandar', 'Mandar resumen de todas las obras', () => compartir(textoGeneral(todo.obras, hoy()))) : null,
    opcion('micro', 'Dictar varias cosas', () => abrirDictado({})),
    opcion('derecha', 'Abrir la app anterior', () => irAnterior('inicio'))));
}
