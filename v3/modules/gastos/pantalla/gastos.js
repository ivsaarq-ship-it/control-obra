// Lista de gastos tipo estado de cuenta: buscador, filtros, por día, y el comprobante a un toque.
import { h, icono, hoja, foto, verFoto, botonFoto, avisar, dato } from '../../../ui/piezas.js';
import { pesos, fecha, fechaDia, cantidad, sinAcentos, sumar, varios } from '../../../core/formato.js';
import { mensaje } from '../../../core/base.js';
import { subirFoto } from '../../../core/fotos.js';
import { leerEmpresa, listaObras } from '../../../core/empresa.js';
import { cargar, errorConReintento } from '../../../ui/carga.js';
import { leerTableros } from '../../tablero/esquema/tablero.js';
import { agrupar } from '../../tablero/reglas/partidas.js';
import { recientes } from '../esquema/gastos.js';
const DE_GOLPE = 60; // renglones que se dibujan antes de «Ver más»
const DIBUJO = { materiales: 'material', mano: 'persona', sub: 'contrato' };

// Un renglón. «lugar» es la partida (y la obra, si se ven varias).
export function renglon(g, alAbrir) {
  return h('button', { class: 'mov', type: 'button', onclick: () => alAbrir(g) },
    g.ticket ? foto(g.ticket, 'Comprobante') : h('span', { class: 'mov-i' }, icono(DIBUJO[g.clase])),
    h('span', { class: 'mov-t' }, h('b', {}, g.que), h('span', {}, [g.tipo === 'Compra' ? g.quien : g.tipo, g.lugar].filter(Boolean).join(' · '))),
    h('span', { class: 'mov-m' }, h('b', {}, pesos(g.monto)), g.debe > 0 ? h('span', { class: 'debe' }, 'Por pagar') : null));
}

export function detalleGasto(g, { empresaId, alCambiar }) {
  const comprobante = h('div', { class: 'comprobante' }), error = h('p', { class: 'error', role: 'alert' });
  const pintarFoto = () => comprobante.replaceChildren(g.ticket ? foto(g.ticket, 'Ver comprobante', () => verFoto(g.ticket, 'Comprobante'))
    : botonFoto('Agregar foto del comprobante', async ([archivo]) => {
      error.textContent = '';
      try { g.ticket = await subirFoto({ empresaId, obraId: g.obraId, archivo, tipo: 'ticket', compraId: g.compraId }); pintarFoto(); avisar('Comprobante guardado'); alCambiar(); }
      catch (e) { error.textContent = mensaje(e); }
    }));
  if (g.compraId) pintarFoto();
  hoja(g.que, [
    h('b', { class: 'cifra' }, pesos(g.monto)),
    h('div', { class: 'datos' }, dato('Fecha', fecha(g.fecha)), dato('Tipo', g.tipo), g.quien ? dato('Proveedor', g.quien) : null, dato(g.rotulo || 'Partida', g.lugar || 'Sin partida'), g.folio ? dato('Folio', g.folio) : null, g.debe > 0 ? dato('Falta pagar', pesos(g.debe), 'rojo') : null),
    g.notas ? h('p', { class: 'nota' }, g.notas) : null,
    g.renglones && g.renglones.length > 1 ? h('div', { class: 'lista' }, g.renglones.map((r) => h('div', { class: 'linea' }, h('span', {}, r.texto, r.cantidad !== 1 ? h('small', {}, `${cantidad(r.cantidad)} ${r.unidad || ''}`) : null), h('b', {}, pesos(r.monto))))) : null,
    g.compraId ? comprobante : null, error,
  ]);
}

// filtro: { texto, grupo } se conserva mientras la pantalla se renueva.
export function vistaGastos({ gastos, grupos, filtro, empresaId, alCambiar }) {
  const lista = h('div', { class: 'movs' }), cuenta = h('div', { class: 'cuenta', role: 'status' }), chips = h('div', { class: 'chips', role: 'group', 'aria-label': 'Filtrar' });
  let tope = DE_GOLPE;
  const deben = gastos.some((g) => g.debe > 0);
  if (filtro.grupo && filtro.grupo !== 'debe' && !grupos.some((x) => x.id === filtro.grupo)) filtro.grupo = null;
  if (filtro.grupo === 'debe' && !deben) filtro.grupo = null;
  const pintarLista = () => {
    const palabras = sinAcentos(filtro.texto).split(/\s+/).filter(Boolean);
    const vistos = gastos.filter((g) => (!filtro.grupo || (filtro.grupo === 'debe' ? g.debe > 0 : g.grupo === filtro.grupo))
      && palabras.every((p) => sinAcentos([g.que, g.quien, g.tipo, g.lugar, g.folio, g.notas, g.monto, ...(g.renglones || []).map((r) => r.texto)].join(' ')).includes(p)));
    cuenta.replaceChildren(h('span', {}, varios(vistos.length, 'gasto', 'gastos')), h('b', {}, pesos(sumar(vistos, 'monto'))));
    const nodos = []; let dia = null;
    for (const g of vistos.slice(0, tope)) { if (g.fecha !== dia) { dia = g.fecha; nodos.push(h('h3', { class: 'dia' }, fechaDia(dia))); } nodos.push(renglon(g, (x) => detalleGasto(x, { empresaId, alCambiar }))); }
    if (!vistos.length) nodos.push(h('p', { class: 'vacio' }, gastos.length ? 'Nada coincide con la búsqueda.' : 'Todavía no hay gastos.'));
    if (vistos.length > tope) nodos.push(h('button', { class: 'btn claro', type: 'button', onclick: () => { tope += DE_GOLPE; pintarLista(); } }, `Ver más (${vistos.length - tope})`));
    lista.replaceChildren(...nodos);
  };
  const pintarChips = () => chips.replaceChildren(...[{ id: null, nombre: 'Todos' }, ...(deben ? [{ id: 'debe', nombre: 'Por pagar' }] : []), ...grupos].map((x) =>
    h('button', { type: 'button', class: 'chip', 'aria-pressed': String((filtro.grupo || null) === x.id), onclick: () => { filtro.grupo = x.id; tope = DE_GOLPE; pintarChips(); pintarLista(); } }, x.nombre)));
  const buscar = h('input', { id: 'buscar', type: 'search', placeholder: 'Buscar gasto, persona o folio', 'aria-label': 'Buscar gasto, persona o folio', autocomplete: 'off', value: filtro.texto || '', oninput: () => { filtro.texto = buscar.value; tope = DE_GOLPE; pintarLista(); } });
  pintarChips(); pintarLista();
  return h('div', { class: 'gastos' }, h('div', { class: 'buscador' }, icono('buscar'), buscar), chips, cuenta, lista);
}

// Sección «Gastos y raya»: todas las obras juntas.
const filtroGeneral = { texto: '', grupo: null };
export function pantallaGastos({ pintar, vigente, renovar }) {
  const otra = (guardo) => pantallaGastos({ pintar, vigente, renovar: guardo === true });
  return cargar({
    clave: 'co3:gastos', vigente, renovar,
    leer: async () => { const empresa = await leerEmpresa(); return { empresa, tableros: empresa ? await leerTableros(await listaObras(empresa.id)) : [] }; },
    esperar: () => pintar('Gastos y raya', '', h('p', { class: 'nota' }, 'Cargando…')),
    pintarError: (e) => pintar('Gastos y raya', '', errorConReintento(e, otra)),
    dibujar: ({ empresa, tableros }, nota) => {
      const gastos = tableros.flatMap((d) => agrupar(d).flatMap((p) => p.gastos.map((g) => ({ ...g, grupo: d.obra.id, rotulo: 'Obra y partida', lugar: `${d.obra.nombre} · ${p.nombre}` })))).sort(recientes);
      pintar('Gastos y raya', 'Todas las obras', nota ? h('p', { class: 'nota' }, nota) : null,
        vistaGastos({ gastos, grupos: tableros.map((d) => ({ id: d.obra.id, nombre: d.obra.nombre })), filtro: filtroGeneral, empresaId: empresa && empresa.id, alCambiar: () => otra(true) }));
    },
  });
}
