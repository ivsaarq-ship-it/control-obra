// Franja «por subir»: dice qué falta de mandar a la base y qué no aceptó. Si todo está arriba, no se ve.
import { h, hoja } from './piezas.js';
import { pesos, varios } from '../core/formato.js';
import { pendientes, reintentar, descartar, alCambiarCola } from '../core/cola.js';
const GRACIA = 3000; // con buena señal todo sube en menos de esto: no hace falta avisar

export function conectarFranja(boton) {
  let abierta = null, reloj = null;
  const pintar = () => {
    clearTimeout(reloj);
    const lista = pendientes(), mal = lista.filter((x) => x.error), espera = lista.filter((x) => !x.error), listas = navigator.onLine === false || espera.some((x) => Date.now() - x.creado >= GRACIA);
    boton.hidden = !mal.length && !(espera.length && listas); boton.className = 'franja ' + (mal.length ? 'rojo' : 'amarillo');
    boton.textContent = mal.length ? `${varios(mal.length, 'captura no se guardó', 'capturas no se guardaron')}. Toca para revisar.` : `${varios(espera.length, 'captura por subir', 'capturas por subir')}. Se ${espera.length === 1 ? 'sube sola' : 'suben solas'} con señal.`;
    if (espera.length && !listas) reloj = setTimeout(pintar, GRACIA);
    if (abierta && abierta.abierta()) { if (lista.length) abierta.cambiar(contenido()); else abierta.cerrar(); }
  };
  const contenido = () => pendientes().map((x) => h('article', { class: 'por-subir' },
    h('div', { class: 'linea' }, h('span', {}, h('b', {}, x.titulo), h('small', { class: x.error ? 'error' : null }, x.error || 'Esperando señal')), x.monto ? h('b', {}, pesos(x.monto)) : null),
    h('div', { class: 'botones' }, h('button', { class: 'btn claro chico', type: 'button', onclick: () => reintentar(x.n) }, 'Intentar ahora'),
      x.error ? h('button', { class: 'btn claro chico', type: 'button', onclick: (e) => { const b = e.currentTarget; if (b.dataset.si) return descartar(x.n); b.dataset.si = 1; b.textContent = '¿Quitarla? Toca otra vez'; } }, 'Quitar') : null)));
  boton.onclick = () => { abierta = hoja('Por subir', contenido(), { alCerrar: () => { abierta = null; } }); };
  alCambiarCola(pintar); addEventListener('online', pintar); addEventListener('offline', pintar);
}
