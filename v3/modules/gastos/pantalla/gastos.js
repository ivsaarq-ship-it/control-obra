// Lista de gastos tipo estado de cuenta: buscador, filtros, por día; el detalle con su comprobante, corregir, pagar y cancelar.
import { h, icono, hoja, foto, verFoto, botonFoto, dato, pastilla } from '../../../ui/piezas.js';
import { pesos, fecha, fechaDia, cantidad, sinAcentos, sumar, varios, hoy } from '../../../core/formato.js';
import { mensaje } from '../../../core/base.js';
import { almacen } from '../../../core/almacen.js';
import { guardarFoto } from '../../../core/fotos.js';
import { mostrar, errorConReintento, guardado } from '../../../ui/carga.js';
import { agrupar } from '../../tablero/reglas/partidas.js';
import { raya, semanaDe } from '../../raya/reglas/semana.js';
import { abrirRaya } from '../../raya/pantalla/raya.js';
import { recientes, TIPOS } from '../reglas/tipos.js';
import { corregir, cancelar, pagar, deLaCompra } from './corregir.js';
const DE_GOLPE = 60; // renglones que se dibujan antes de «Ver más»
const DIBUJO = { materiales: 'material', mano: 'persona', sub: 'contrato' };
const tipoDe = (g) => TIPOS[g.tipo] || 'Pago';

export function renglon(g, alAbrir) {
  return h('button', { class: 'mov' + (g.porSubir ? ' por-subir' : ''), type: 'button', onclick: () => alAbrir(g) },
    g.ticket ? foto(g.ticket, 'Comprobante') : h('span', { class: 'mov-i' }, icono(DIBUJO[g.clase])),
    h('span', { class: 'mov-t' }, h('b', {}, g.que), h('span', {}, [g.tipo === 'gasto' ? g.quien : tipoDe(g), g.lugar].filter(Boolean).join(' · '))),
    h('span', { class: 'mov-m' }, h('b', {}, pesos(g.monto)), g.rechazo ? h('span', { class: 'debe rojo' }, 'No se guardó') : g.porSubir ? h('span', { class: 'debe' }, 'Por subir') : g.debe > 0 ? h('span', { class: 'debe' }, 'Por pagar') : null));
}

export function detalleGasto(g) {
  const todo = almacen.ver(), d = todo && todo.obras.find((x) => x.obra.id === g.obraId), caja = todo && todo.cajas.find((c) => c.id === g.cajaId);
  const comprobante = h('div', { class: 'comprobante' }), error = h('p', { class: 'error', role: 'alert' }), debe = d ? sumar(deLaCompra(d, g), 'debe') : g.debe;
  const pintarFoto = () => comprobante.replaceChildren(g.ticket ? foto(g.ticket, 'Ver comprobante', () => verFoto(g.ticket, 'Comprobante'))
    : botonFoto('Agregar foto del comprobante', async ([archivo]) => {
      error.textContent = '';
      try { g.ticket = await guardarFoto({ empresaId: d.obra.empresaId, obraId: g.obraId, archivo, tipo: 'ticket', compraId: g.compraId || null, pagoId: g.compraId ? null : g.id, despuesDe: g.compraId || g.id, titulo: 'Comprobante de ' + g.que }); pintarFoto(); guardado(true, 'Comprobante guardado'); }
      catch (e) { error.textContent = mensaje(e); }
    }));
  if (!g.soloCancelar) pintarFoto();
  const v = hoja(g.que, [
    h('b', { class: 'cifra' }, pesos(g.monto)),
    g.rechazo ? h('p', { class: 'error' }, 'No se guardó: ' + g.rechazo) : g.porSubir ? h('p', { class: 'motivo amarillo' }, 'Guardado en tu celular; se sube solo con señal.') : null,
    h('div', { class: 'datos' }, dato('Fecha', fecha(g.fecha)), dato('Tipo', tipoDe(g)), g.quien ? dato('Proveedor', g.quien) : null, dato(g.rotulo || 'Partida', g.lugar || 'Sin partida'),
      g.folio ? dato('Folio', g.folio) : null, caja ? dato('Salió de', caja.nombre) : null, debe > 0 ? dato('Falta pagar', pesos(debe), 'rojo') : null),
    g.notas ? h('p', { class: 'nota' }, g.notas) : null,
    g.renglones && g.renglones.length > 1 ? h('div', { class: 'lista' }, g.renglones.map((r) => h('div', { class: 'linea' }, h('span', {}, r.texto, r.cantidad !== 1 ? h('small', {}, `${cantidad(r.cantidad)} ${r.unidad || ''}`) : null), h('b', {}, pesos(r.monto))))) : null,
    g.soloCancelar ? null : comprobante, error,
    d && !g.rechazo ? h('div', { class: 'botones' },
      g.soloCancelar ? null : h('button', { class: 'btn', type: 'button', onclick: async () => { await v.cerrar(); corregir(g); } }, icono('lapiz'), 'Corregir'),
      debe > 0 ? h('button', { class: 'btn claro', type: 'button', onclick: async () => { await v.cerrar(); pagar(g); } }, 'Marcar pagado') : null,
      h('button', { class: 'btn claro', type: 'button', onclick: async () => { await v.cerrar(); cancelar(g); } }, 'Cancelar gasto')) : null,
  ]);
}

// Raya de la semana de cada obra: lo que se debe y un toque para pasar lista o pagar.
function tarjetaRaya(todo, obras) {
  const lunes = semanaDe(hoy()), filas = obras.map((d) => ({ d, f: raya({ ...todo, gastos: d.gastos, obraId: d.obra.id, lunes }) })).filter((x) => x.f.length);
  if (!filas.length) return null;
  return h('section', { class: 'tarjeta raya-t' }, h('h3', {}, 'Raya de esta semana'), filas.map(({ d, f }) => {
    const debe = sumar(f.filter((x) => x.debe > 0), 'debe'), vinieron = f.filter((x) => x.jornadas).length;
    return h('button', { class: 'pendiente ' + (debe > 0 ? 'amarillo' : 'verde'), type: 'button', onclick: () => abrirRaya(d.obra.id) },
      h('span', {}, h('b', {}, obras.length > 1 ? d.obra.nombre : 'Pasar lista y pagar'), h('small', {}, `${varios(vinieron, 'persona trabajó', 'personas trabajaron')} · ${debe > 0 ? 'debes ' + pesos(debe) : 'al corriente'}`)), icono('derecha'));
  }));
}

// filtro: { texto, grupo } se conserva mientras la pantalla se renueva.
export function vistaGastos({ gastos, grupos, filtro, todo, obras }) {
  const lista = h('div', { class: 'movs' }), cuenta = h('div', { class: 'cuenta', role: 'status' }), chips = h('div', { class: 'chips', role: 'group', 'aria-label': 'Filtrar' });
  let tope = DE_GOLPE;
  const deben = gastos.some((g) => g.debe > 0), suben = gastos.some((g) => g.porSubir);
  if (filtro.grupo && !['debe', 'subir'].includes(filtro.grupo) && !grupos.some((x) => x.id === filtro.grupo)) filtro.grupo = null;
  if (filtro.grupo === 'debe' && !deben || filtro.grupo === 'subir' && !suben) filtro.grupo = null;
  const pintarLista = () => {
    const palabras = sinAcentos(filtro.texto).split(/\s+/).filter(Boolean);
    const vistos = gastos.filter((g) => (!filtro.grupo || (filtro.grupo === 'debe' ? g.debe > 0 : filtro.grupo === 'subir' ? g.porSubir : g.grupo === filtro.grupo))
      && palabras.every((p) => sinAcentos([g.que, g.quien, tipoDe(g), g.lugar, g.folio, g.notas, g.monto, ...(g.renglones || []).map((r) => r.texto)].join(' ')).includes(p)));
    cuenta.replaceChildren(h('span', {}, varios(vistos.length, 'gasto', 'gastos')), h('b', {}, pesos(sumar(vistos, 'monto'))));
    const nodos = []; let dia = null;
    for (const g of vistos.slice(0, tope)) { if (g.fecha !== dia) { dia = g.fecha; nodos.push(h('h3', { class: 'dia' }, fechaDia(dia))); } nodos.push(renglon(g, detalleGasto)); }
    if (!vistos.length) nodos.push(h('p', { class: 'vacio' }, gastos.length ? 'Nada coincide con la búsqueda.' : 'Todavía no hay gastos.'));
    if (vistos.length > tope) nodos.push(h('button', { class: 'btn claro', type: 'button', onclick: () => { tope += DE_GOLPE; pintarLista(); } }, `Ver más (${vistos.length - tope})`));
    lista.replaceChildren(...nodos);
  };
  const pintarChips = () => chips.replaceChildren(...[{ id: null, nombre: 'Todos' }, ...(suben ? [{ id: 'subir', nombre: 'Por subir' }] : []), ...(deben ? [{ id: 'debe', nombre: 'Por pagar' }] : []), ...grupos].map((x) =>
    h('button', { type: 'button', class: 'chip', 'aria-pressed': String((filtro.grupo || null) === x.id), onclick: () => { filtro.grupo = x.id; tope = DE_GOLPE; pintarChips(); pintarLista(); } }, x.nombre)));
  const buscar = h('input', { id: 'buscar', type: 'search', placeholder: 'Buscar gasto, persona o folio', 'aria-label': 'Buscar gasto, persona o folio', autocomplete: 'off', value: filtro.texto || '', oninput: () => { filtro.texto = buscar.value; tope = DE_GOLPE; pintarLista(); } });
  pintarChips(); pintarLista();
  return h('div', { class: 'gastos' }, todo ? tarjetaRaya(todo, obras) : null, h('div', { class: 'buscador' }, icono('buscar'), buscar), chips, cuenta, lista);
}

// Sección «Gastos y raya»: todas las obras juntas.
const filtroGeneral = { texto: '', grupo: null };
export function pantallaGastos({ pintar, vigente }) {
  const titulo = { titulo: 'Gastos y raya' };
  return mostrar({ vigente,
    esperar: () => pintar(titulo, h('p', { class: 'nota' }, 'Cargando…')),
    pintarError: (e) => pintar(titulo, errorConReintento(e, () => pantallaGastos({ pintar, vigente }))),
    dibujar: (todo, nota) => {
      const varias = todo.obras.length > 1;
      const gastos = todo.obras.flatMap((d) => agrupar(d).flatMap((p) => p.gastos.map((g) => ({ ...g, grupo: d.obra.id, rotulo: varias ? 'Obra y partida' : 'Partida', lugar: varias ? `${d.obra.nombre} · ${p.nombre}` : p.nombre })))).sort(recientes);
      pintar({ ...titulo, sub: varias ? 'Todas las obras' : '' }, nota ? h('p', { class: 'nota' }, nota) : null,
        vistaGastos({ gastos, grupos: varias ? todo.obras.map((d) => ({ id: d.obra.id, nombre: d.obra.nombre })) : [], filtro: filtroGeneral, todo, obras: todo.obras }));
    },
  });
}
