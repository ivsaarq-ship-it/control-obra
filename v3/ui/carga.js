// Abre una pantalla al instante con la copia del celular y la renueva con la base. Sin señal, dice de cuándo es lo que se ve.
import { h, avisar } from './piezas.js';
import { mensaje, memoria } from '../core/base.js';
// renovar: después de guardar algo, vuelve a leer sin mostrar la copia vieja mientras tanto.
export async function cargar({ clave, leer, dibujar, esperar, pintarError, vigente, sinFotos, renovar }) {
  const c = memoria.leer(clave), copia = c && c.datos;
  if (!renovar) { if (copia) dibujar(copia); else esperar(); }
  try {
    const datos = await leer(), guarda = sinFotos ? sinFotos(datos) : datos;
    const igual = !renovar && copia && !sinFotos && JSON.stringify(copia) === JSON.stringify(guarda);
    memoria.guardar(clave, { datos: guarda, t: Date.now() });
    if (vigente() && !igual) dibujar(datos);
  } catch (e) {
    if (!vigente()) return;
    if (renovar) avisar('Se guardó. Falta señal para actualizar la pantalla.');
    else if (copia) dibujar(copia, `${mensaje(e)} Ves lo guardado el ${new Date(c.t).toLocaleString('es-MX', { day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit' })}.`);
    else pintarError(e);
  }
}
export const errorConReintento = (e, reintentar) => h('div', { class: 'tarjeta' }, h('p', { class: 'error' }, mensaje(e)), h('button', { class: 'btn', onclick: reintentar }, 'Reintentar'));
