// Dibuja una pantalla al instante con lo guardado en el celular y la renueva con la base. Sin señal, dice de cuándo es lo que se ve.
import { h, avisar } from './piezas.js';
import { mensaje } from '../core/base.js';
import { almacen } from '../core/almacen.js';
let otraVez = null; // cómo volver a dibujar la pantalla que se está viendo
export async function mostrar(pantalla, renovar) {
  const { dibujar, esperar, pintarError, vigente } = pantalla, habia = almacen.ver();
  otraVez = () => { if (vigente()) mostrar(pantalla, true); };
  if (habia) dibujar(habia); else esperar();
  try { const cambio = await almacen.renovar(); if (vigente() && (cambio || !habia)) dibujar(almacen.ver()); }
  catch (e) {
    if (!vigente()) return;
    if (!habia) pintarError(e);
    else if (!renovar) dibujar(almacen.ver(), `${mensaje(e)} Ves lo guardado el ${new Date(almacen.guardadoEl()).toLocaleString('es-MX', { day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit' })}`);
  }
}
// Después de guardar algo: se ve de inmediato y luego se confirma con la base.
export const refrescar = () => { if (otraVez) otraVez(); };
export const errorConReintento = (e, reintentar) => h('div', { class: 'tarjeta' }, h('p', { class: 'error' }, mensaje(e)), h('button', { class: 'btn', onclick: reintentar }, 'Reintentar'));
// Mensaje después de guardar: dice la verdad sobre dónde quedó.
export function guardado(enLaBase, texto = 'Guardado') { avisar(enLaBase ? texto : 'Guardado en tu celular. Se sube solo cuando haya señal.'); refrescar(); }
