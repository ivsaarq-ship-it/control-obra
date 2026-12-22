// Partidas: tabla en la computadora, tarjetas en el celular. Al tocar una se abre su panel con avance, gastos y fotos.
import { h, icono, pastilla, barra, linea, dato, hoja, foto, verFoto, botonFoto, avisar } from '../../../ui/piezas.js';
import { pesos, porciento, cantidad, fecha, varios } from '../../../core/formato.js';
import { mensaje } from '../../../core/base.js';
import { subirFoto } from '../../../core/fotos.js';
import { renglon, detalleGasto } from '../../gastos/pantalla/gastos.js';
import { guardarAvance } from '../esquema/tablero.js';

export function vistaPartidas(grupos, sueltos, abrir, verExtras) {
  if (!grupos.length) return h('p', { class: 'vacio' }, 'Todavía no hay partidas ni gastos.');
  const fila = (g) => h('tr', { onclick: () => abrir(g.id) },
    h('td', { class: 'p-n' }, h('b', {}, g.nombre), g.motivo ? h('span', { class: 'motivo ' + g.tono }, g.motivo) : null),
    h('td', { class: 'p-e' }, pastilla(g.estado, g.tono)),
    h('td', { class: 'p-p num' + (g.enPresupuesto ? '' : ' fuera') }, g.enPresupuesto ? pesos(g.presupuesto) : '—'),
    h('td', { class: 'p-g num' }, h('b', {}, pesos(g.gastado))),
    h('td', { class: 'p-b' }, g.dinero == null ? null : linea(g.dinero, g.color),
      h('span', { class: 'p-d' }, g.dinero == null ? null : h('span', {}, porciento(g.dinero) + ' usado'), g.fisico == null ? null : h('span', {}, porciento(g.fisico) + ' hecho'))),
    h('td', { class: 'p-a' }, h('button', { class: 'ver', type: 'button', 'aria-label': 'Ver ' + g.nombre, onclick: (e) => { e.stopPropagation(); abrir(g.id); } }, h('span', {}, 'Ver'), icono('derecha'))));
  return h('div', { class: 'partidas' }, h('table', {},
    h('thead', {}, h('tr', {}, h('th', {}, 'Concepto'), h('th', {}, 'Estatus'), h('th', { class: 'num' }, 'Presupuestado'), h('th', { class: 'num' }, 'Gastado real'), h('th', {}, 'Dinero y avance'), h('th', {}, h('span', { class: 'oculto' }, 'Acción')))),
    h('tbody', {}, grupos.map(fila))),
    sueltos ? h('button', { class: 'suma-extras', type: 'button', onclick: verExtras }, h('span', {}, 'Extras aprobados, aparte de las partidas'), h('b', {}, pesos(sueltos))) : null);
}

function controlAvance(c, { obra, solo, alGuardar }) {
  let valor = c.avance;
  const cifra = h('output', { class: 'avance-n' }), control = h('input', { type: 'range', min: 0, max: 100, step: 5, 'aria-label': 'Avance de ' + c.nombre, oninput: () => poner(Number(control.value)) });
  const error = h('p', { class: 'error', role: 'alert' });
  const guardar = h('button', { class: 'btn', type: 'button', onclick: async () => {
    guardar.disabled = true; error.textContent = '';
    try { await guardarAvance({ empresaId: obra.empresaId, obraId: obra.id, conceptoId: c.id, avance: valor }); avisar('Avance guardado'); alGuardar(); }
    catch (e) { error.textContent = mensaje(e); guardar.disabled = false; }
  } }, 'Guardar avance');
  const poner = (v) => { valor = Math.max(0, Math.min(100, v)); control.value = valor; control.style.setProperty('--v', valor + '%'); cifra.textContent = porciento(valor); guardar.hidden = valor === c.avance; };
  poner(valor);
  const paso = (d, t) => h('button', { class: 'redondo', type: 'button', 'aria-label': t, onclick: () => poner(d > 0 ? Math.floor(valor / 5) * 5 + 5 : Math.ceil(valor / 5) * 5 - 5) }, d > 0 ? '+' : '−');
  return h('div', { class: 'avance' }, h('div', { class: 'avance-t' }, h('span', {}, solo ? 'Avance de obra' : c.nombre), cifra), h('div', { class: 'avance-c' }, paso(-1, 'Bajar 5'), control, paso(1, 'Subir 5')), error, guardar);
}

function contenido(g, d, acciones) {
  const { recargar } = acciones, obra = d.obra, ids = new Set(g.conceptos.map((c) => c.id)), fotos = d.fotos.filter((f) => ids.has(f.conceptoId));
  const error = h('p', { class: 'error', role: 'alert' });
  return [
    h('div', { class: 'panel-e' }, pastilla(g.estado, g.tono), g.motivo ? h('span', { class: 'motivo ' + g.tono }, g.motivo) : null),
    h('div', { class: 'tres' }, dato('Presupuesto', g.enPresupuesto ? pesos(g.presupuesto) : '—'), dato('Gastado', pesos(g.gastado)), dato(g.queda < 0 && g.enPresupuesto ? 'Se pasó' : 'Queda', g.enPresupuesto ? pesos(Math.abs(g.queda)) : '—', !g.enPresupuesto ? null : g.queda < 0 ? 'rojo' : 'verde')),
    g.dinero == null ? null : barra('Dinero usado', g.dinero, porciento(g.dinero), g.color),
    g.conceptos.map((c) => controlAvance(c, { obra, solo: g.conceptos.length === 1, alGuardar: recargar })),
    h('section', {}, h('h3', {}, 'Gastos', h('small', {}, varios(g.gastos.length, 'gasto', 'gastos'))),
      g.gastos.length ? h('div', { class: 'movs' }, g.gastos.map((x) => renglon({ ...x, lugar: fecha(x.fecha) }, () => detalleGasto({ ...x, lugar: g.nombre }, { empresaId: obra.empresaId, alCambiar: recargar })))) : h('p', { class: 'vacio' }, 'Sin gastos todavía.')),
    g.conceptos.length ? h('section', {}, h('h3', {}, 'Fotos'),
      fotos.length ? h('div', { class: 'fotos' }, fotos.map((f) => foto(f.ruta, 'Foto del ' + fecha(f.fecha), () => verFoto(f.ruta, `${g.nombre}, ${fecha(f.fecha)}`)))) : null, error,
      botonFoto('Agregar fotos', async (archivos) => {
        error.textContent = '';
        try { for (const archivo of archivos) await subirFoto({ empresaId: obra.empresaId, obraId: obra.id, archivo, tipo: 'avance', conceptoId: g.conceptos[0].id }); avisar(archivos.length > 1 ? 'Fotos guardadas' : 'Foto guardada'); }
        catch (e) { error.textContent = mensaje(e); return; }
        recargar();
      }, { varias: true })) : null,
    g.renglones.length ? h('details', { class: 'renglones' }, h('summary', {}, h('b', {}, 'Conceptos del presupuesto'), h('small', {}, String(g.renglones.length))),
      g.renglones.map((r) => h('div', { class: 'linea' }, h('span', {}, h('span', {}, [r.clave, r.texto].filter(Boolean).join(' ')), h('small', {}, `${cantidad(r.cantidad)} ${r.unidad || ''} × ${pesos(r.pu)}`)), h('b', {}, pesos(r.importe))))) : null,
  ].flat();
}

// Abre el panel de una partida y regresa con qué renovarlo cuando cambian los datos.
export function panelPartida(g, d, acciones) {
  const ventana = hoja(g.nombre, contenido(g, d, acciones), { lateral: true, alCerrar: acciones.alCerrar });
  return { id: g.id, renovar: (g2, d2) => { if (g2 && ventana.abierta()) ventana.cambiar(contenido(g2, d2, acciones)); } };
}
