// Tablero de una obra: Resumen, Partidas, Gastos y raya, Extras.
import { h, icono, barra, foto, verFoto } from '../../../ui/piezas.js';
import { pesos, porciento, fecha } from '../../../core/formato.js';
import { obraAbierta } from '../../../core/empresa.js';
import { almacen } from '../../../core/almacen.js';
import { mostrar, errorConReintento } from '../../../ui/carga.js';
import { agrupar, deLaObra, porTipo, porRevisar } from '../reglas/partidas.js';
import { vistaPartidas, panelPartida } from './partidas.js';
import { recientes } from '../../gastos/reglas/tipos.js';
import { vistaGastos } from '../../gastos/pantalla/gastos.js';
import { vistaExtras } from '../../extras/pantalla/extras.js';
import { menuObra } from '../../mas/pantalla/mas.js';
const PESTANAS = [['resumen', 'Resumen'], ['partidas', 'Partidas'], ['gastos', 'Gastos y raya'], ['extras', 'Extras']];
const FOTOS_EN_RESUMEN = 12;
const estado = { obra: null, pestana: 'resumen', filtro: { texto: '', grupo: null } };
let panel = null;

const kpi = (rotulo, valor, detalle, tono) => h('div', { class: 'kpi' }, h('span', { class: 'rot' }, rotulo), h('b', { class: 'cifra ' + (tono || '') }, valor), h('span', { class: 'de' }, detalle));

function resumen(d, grupos, ir) {
  const s = deLaObra(d, grupos), con = s.dinero != null, tipos = porTipo(grupos, con).filter((t) => con || t.id !== 'extras'), mayor = Math.max(...tipos.map((t) => t.monto), 1), pend = porRevisar(d, grupos);
  const aprobados = d.extras.filter((x) => ['aprobado', 'cobrado'].includes(x.estado)).reduce((a, x) => a + x.monto, 0);
  return h('div', { class: 'resumen' },
    h('div', { class: 'kpis' },
      kpi('Presupuesto total', con ? pesos(s.presupuesto) : '—', !con ? 'Falta subir el presupuesto' : aprobados ? `Incluye ${pesos(aprobados)} de extras` : 'Sin extras aprobados'),
      kpi('Gastado real', pesos(s.gastado), con ? porciento(s.dinero) + ' del presupuesto' : 'Compras, raya y pagos'),
      kpi(s.queda < 0 && con ? 'Se pasó' : 'Te queda', con ? pesos(Math.abs(s.queda)) : '—', con ? 'Presupuesto menos gastado' : 'Se calcula con el presupuesto', con ? (s.queda < 0 ? 'rojo' : 'verde') : '')),
    con || s.fisico != null ? h('div', { class: 'tarjeta dos' }, con ? barra('Dinero usado', s.dinero, porciento(s.dinero), s.tono === 'gris' ? 'verde' : s.tono) : null, barra('Avance de obra', s.fisico, porciento(s.fisico), 'azul'), s.motivo ? h('p', { class: 'motivo ' + s.tono }, s.motivo) : null) : null,
    h('div', { class: 'mitades' },
      h('section', { class: 'tarjeta' }, h('h3', {}, 'En qué se ha gastado'),
        s.gastado ? h('div', { class: 'grafica' }, tipos.map((t) => h('div', { class: 'g-f' }, h('span', { class: 'g-n' }, t.nombre), h('span', { class: 'g-m' }, h('b', {}, pesos(t.monto)), ' ', h('small', {}, porciento(t.monto / s.gastado * 100))),
          h('span', { class: 'g-b', 'aria-hidden': 'true' }, h('i', { style: `width:${Math.max(0, t.monto) / mayor * 100}%` }))))) : h('p', { class: 'vacio' }, 'Todavía no hay gastos.')),
      h('section', { class: 'tarjeta' }, h('h3', {}, 'Por revisar'),
        pend.length ? h('div', { class: 'pendientes' }, pend.map((x) => h('button', { class: 'pendiente ' + x.tono, type: 'button', onclick: () => ir(x.va) }, h('span', {}, h('b', {}, x.texto), h('small', {}, x.detalle)), icono('derecha')))) : h('p', { class: 'bien' }, icono('bien'), 'Todo en orden.'))),
    d.fotos.length ? h('section', { class: 'tarjeta' }, h('h3', {}, 'Fotos de avance'), h('div', { class: 'fotos' }, d.fotos.slice(0, FOTOS_EN_RESUMEN).map((f) => foto(f.ruta, 'Foto del ' + fecha(f.fecha), () => verFoto(f.ruta, 'Avance del ' + fecha(f.fecha)))))) : null);
}

export function pantallaTablero({ pintar, vigente, irObras }) {
  panel = null;
  const abrirPartida = (d, grupos, gid) => { const g = grupos.find((x) => x.id === gid); if (g) panel = panelPartida(g, d, { alCerrar: () => { panel = null; } }); };
  const dibujar = (todo, nota) => {
    const id = obraAbierta.leer(), d = todo.obras.find((x) => x.obra.id === id) || todo.obras[0];
    if (!d) return pintar({ titulo: 'Tablero' }, h('div', { class: 'tarjeta centro' }, h('p', {}, 'Primero crea una obra.'), h('button', { class: 'btn', onclick: irObras }, 'Ir a Obras')));
    if (d.obra.id !== id) obraAbierta.guardar(d.obra.id);
    if (estado.obra !== d.obra.id) Object.assign(estado, { obra: d.obra.id, pestana: 'resumen', filtro: { texto: '', grupo: null } });
    const grupos = agrupar(d), volver = () => dibujar(almacen.ver(), nota), cambiar = (p) => { estado.pestana = p; volver(); scrollTo(0, 0); };
    const ir = (va) => { if (va.grupo) { cambiar('partidas'); abrirPartida(d, grupos, va.grupo); } else { if (va.pestana === 'gastos') estado.filtro = { texto: '', grupo: va.filtro || null }; cambiar(va.pestana); } };
    const conPartida = grupos.flatMap((p) => p.gastos.map((g) => ({ ...g, grupo: p.id, lugar: p.nombre }))).sort(recientes);
    const sueltos = d.vigente ? d.vigente - grupos.reduce((s, g) => s + g.presupuesto, 0) : 0;
    const vistas = {
      resumen: () => resumen(d, grupos, ir),
      partidas: () => vistaPartidas(grupos, Math.abs(sueltos) >= 0.01 ? sueltos : 0, (gid) => abrirPartida(d, grupos, gid), () => cambiar('extras'), d),
      gastos: () => vistaGastos({ gastos: conPartida, grupos: grupos.filter((g) => g.gastos.length).map((g) => ({ id: g.id, nombre: g.nombre })), filtro: estado.filtro, todo, obras: [d] }),
      extras: () => vistaExtras({ extras: d.extras, obras: [d.obra] }),
    };
    pintar({ titulo: d.obra.nombre, sub: todo.obras.length > 1 ? 'Tablero · toca ⋯ para cambiar de obra' : 'Tablero', mas: () => menuObra(d, { irObras }) },
      h('div', { class: 'pestanas', role: 'tablist' }, PESTANAS.map(([p, t]) => h('button', { role: 'tab', type: 'button', id: 'p-' + p, 'aria-selected': String(p === estado.pestana), onclick: () => cambiar(p) }, t))),
      nota ? h('p', { class: 'nota' }, nota) : null, h('div', { role: 'tabpanel', 'aria-labelledby': 'p-' + estado.pestana }, vistas[estado.pestana]()));
    if (panel) panel.renovar(grupos.find((g) => g.id === panel.id), d);
  };
  return mostrar({ vigente, dibujar, esperar: () => pintar({ titulo: 'Tablero' }, h('p', { class: 'nota' }, 'Cargando…')), pintarError: (e) => pintar({ titulo: 'Tablero' }, errorConReintento(e, () => pantallaTablero({ pintar, vigente, irObras }))) });
}
