// Dibuja una pantalla al instante con lo guardado en el celular y la renueva con la base. Sin señal, dice de cuándo es lo que se ve.
import { h, avisar } from './piezas.js';
import { mensaje } from '../core/base.js';
import { almacen } from '../core/almacen.js';
// renovar: después de guardar algo, vuelve a leer sin mostrar mientras tanto el dato viejo.
export async function mostrar({ dibujar, esperar, pintarError, vigente, renovar }) {
  const habia = almacen.ver();
  if (habia) dibujar(habia); else if (!renovar) esperar();
  try { const cambio = await almacen.renovar(renovar); if (vigente() && (cambio || !habia)) dibujar(almacen.ver()); }
  catch (e) {
    if (!vigente()) return;
    if (!habia) pintarError(e);
    else if (!renovar) dibujar(habia, `${mensaje(e)} Ves lo guardado el ${new Date(almacen.guardadoEl()).toLocaleString('es-MX', { day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit' })}.`);
  }
}
export const errorConReintento = (e, reintentar) => h('div', { class: 'tarjeta' }, h('p', { class: 'error' }, mensaje(e)), h('button', { class: 'btn', onclick: reintentar }, 'Reintentar'));
// Mensaje después de guardar: dice la verdad sobre dónde quedó.
export const avisarGuardado = (enLaBase, texto = 'Guardado') => avisar(enLaBase ? texto : 'Guardado en tu celular. Se sube solo cuando haya señal.');
