// Menú de partidas: primero las del presupuesto, luego las que ya tienen gastos, y al final «Nueva partida…».
import { h } from '../../../ui/piezas.js';
import { opcionesPartida, partidaDe } from '../reglas/sugerencias.js';
const NUEVA = '+';
// Regresa { nodo, leer(), poner(conceptoId), obra(d) }. leer(): { conceptoId } o { conceptoNuevo }; null si no se eligió.
export function elegirPartida(d, { valor = null, varias = false, alElegir, etiqueta = 'Partida' } = {}) {
  let obra = d; const menu = h('select', { 'aria-label': etiqueta }), nombre = h('input', { placeholder: 'Nombre de la partida nueva', 'aria-label': 'Nombre de la partida nueva', autocomplete: 'off', hidden: true });
  const llenar = (elegida) => {
    const ops = opcionesPartida(obra).filter((x) => x.id), grupo = (clase, titulo) => { const xs = ops.filter((x) => x.clase === clase); return xs.length ? h('optgroup', { label: titulo }, xs.map((x) => h('option', { value: x.id }, x.nombre))) : null; };
    menu.replaceChildren(...[h('option', { value: '' }, varias ? 'Varias partidas (no cambiar)' : 'Elige la partida'), grupo('presupuesto', 'Del presupuesto'), grupo('fuera', 'Fuera del presupuesto'), grupo('otros', 'Otras de esta obra'), h('option', { value: NUEVA }, 'Nueva partida…')].filter(Boolean));
    const id = partidaDe(obra, elegida) || ''; menu.value = id; if (menu.value !== id) menu.value = '';
    nombre.hidden = true;
  };
  menu.onchange = () => { nombre.hidden = menu.value !== NUEVA; if (!nombre.hidden) nombre.focus(); if (alElegir) alElegir(); };
  if (alElegir) nombre.onchange = alElegir;
  llenar(valor);
  return { nodo: h('div', { class: 'elegir' }, menu, nombre), poner: llenar, obra: (nueva) => { obra = nueva; llenar(null); },
    leer: () => menu.value === NUEVA ? (nombre.value.trim() ? { conceptoNuevo: nombre.value.trim() } : null) : menu.value ? { conceptoId: menu.value } : null };
}
