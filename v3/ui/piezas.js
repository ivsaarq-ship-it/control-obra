// Piezas que usan todas las pantallas.
import { firmar } from '../core/fotos.js';
const SVGNS = 'http://www.w3.org/2000/svg';
export function h(tag, attrs, ...hijos) {
  const e = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs || {})) {
    if (v == null || v === false) continue;
    if (k.startsWith('on')) e.addEventListener(k.slice(2), v);
    else if (k === 'value') e.value = v;
    else e.setAttribute(k, v === true ? '' : v);
  }
  for (const x of hijos.flat(Infinity)) if (x != null && x !== false) e.append(x instanceof Node ? x : String(x));
  return e;
}
export function icono(id) {
  const s = document.createElementNS(SVGNS, 'svg'), u = document.createElementNS(SVGNS, 'use');
  s.setAttribute('class', 'i'); s.setAttribute('aria-hidden', 'true'); u.setAttribute('href', '#i-' + id); s.append(u); return s;
}
// tono: verde (bien), amarillo (en proceso o atención), rojo (se pasó o pendiente), gris (sin datos)
export const pastilla = (texto, tono) => h('span', { class: 'pastilla ' + tono }, texto);
// Barra de 0 a 100; un valor chico se alcanza a ver, el cero no pinta nada.
export const linea = (valor, tono) => h('div', { class: 'barra ' + tono, 'aria-hidden': 'true' }, valor > 0 ? h('i', { style: `width:max(4px,${Math.min(100, valor)}%)` }) : null);
export function barra(etiqueta, valor, texto, tono) {
  return h('div', { class: 'medida' },
    h('div', { class: 'medida-t' }, h('span', {}, etiqueta), h('b', {}, texto)),
    linea(valor, tono));
}
export const dato = (rotulo, valor, tono) => h('div', { class: 'dato' }, h('span', {}, rotulo), h('b', { class: tono || null }, valor));

export function avisar(texto) {
  document.querySelectorAll('.nota-flota').forEach((x) => x.remove());
  const a = h('div', { class: 'nota-flota', role: 'status' }, texto);
  document.body.append(a); setTimeout(() => a.remove(), 3500);
}

// Hojas: suben desde abajo en el celular; en la computadora van al centro o de lado (lateral). «Atrás» cierra solo la de encima.
const pila = [], cerrando = [];
function quitarUltima() {
  const x = pila.pop(); x.velo.remove(); x.panel.remove(); x.tapados.forEach((t) => { t.inert = false; });
  if (!pila.length) document.body.classList.remove('sin-scroll');
  if (x.antes && x.antes.isConnected) x.antes.focus({ preventScroll: true });
  if (x.alCerrar) x.alCerrar();
}
addEventListener('popstate', () => { const nivel = (history.state && history.state.hoja) || 0; while (pila.length > nivel) quitarUltima(); cerrando.splice(0).forEach((f) => f()); });
addEventListener('keydown', (e) => { if (e.key === 'Escape' && pila.length) history.back(); });
export function hoja(titulo, contenido, { lateral = false, alCerrar } = {}) {
  let saliendo = false; // dos «cerrar» seguidos no deben regresar dos pantallas
  const cerrar = () => new Promise((ok) => { if (!pila.some((x) => x.panel === panel)) return ok(); cerrando.push(ok); if (!saliendo) { saliendo = true; history.back(); } }); // para abrir otra hoja o cambiar de sección, primero hay que esperar a que cierre
  const cuerpo = h('div', { class: 'hoja-c' }, contenido), velo = h('div', { class: 'velo', onclick: cerrar });
  const panel = h('section', { class: 'hoja' + (lateral ? ' lateral' : ''), role: 'dialog', 'aria-modal': 'true', 'aria-label': titulo, tabindex: '-1' },
    h('div', { class: 'hoja-t' }, h('h2', {}, titulo), h('button', { class: 'redondo', type: 'button', 'aria-label': 'Cerrar', onclick: cerrar }, icono('cerrar'))), cuerpo);
  velo.style.zIndex = 40 + pila.length * 2; panel.style.zIndex = 41 + pila.length * 2;
  const tapados = [...document.body.children].filter((x) => !x.inert && !x.matches('.nota-flota, script'));
  const antes = document.activeElement;
  document.body.append(velo, panel); document.body.classList.add('sin-scroll'); tapados.forEach((t) => { t.inert = true; });
  pila.push({ velo, panel, tapados, antes, alCerrar }); history.pushState({ ...history.state, hoja: pila.length }, '');
  const campo = lateral ? null : panel.querySelector('[data-foco], input:not([type=file]):not([type=checkbox])');
  (campo || panel).focus({ preventScroll: true });
  return { cerrar, cambiar: (nuevo) => { const y = panel.scrollTop; cuerpo.replaceChildren(...[nuevo].flat(Infinity).filter(Boolean)); panel.scrollTop = y; }, abierta: () => !saliendo && pila.some((x) => x.panel === panel) };
}
export const hayHoja = () => pila.length > 0;
// Pregunta antes de algo delicado. Regresa true solo si se confirma. «campo» agrega un renglón para escribir y se regresa lo escrito.
export function preguntar(titulo, texto, si, { campo } = {}) {
  return new Promise((ok) => {
    let r = false; const escrito = campo ? h('input', { placeholder: campo, autocomplete: 'off', 'aria-label': campo }) : null;
    const v = hoja(titulo, [h('p', {}, texto), escrito, h('button', { class: 'btn', type: 'button', 'data-foco': true, onclick: () => { r = escrito ? { texto: escrito.value.trim() } : true; v.cerrar(); } }, si), h('button', { class: 'btn claro', type: 'button', onclick: () => v.cerrar() }, 'No, regresar')], { alCerrar: () => setTimeout(() => ok(r)) });
  });
}

// Fotos: el recuadro aparece de inmediato y la imagen llega después.
export function foto(ruta, texto, alTocar) {
  const caja = h(alTocar ? 'button' : 'span', { class: 'foto', type: alTocar ? 'button' : null, 'data-ruta': ruta, 'aria-label': texto, onclick: alTocar ? (e) => { e.stopPropagation(); alTocar(); } : null }, icono('foto'));
  firmar([ruta]).then((u) => { if (u[ruta]) caja.append(h('img', { src: u[ruta], alt: '', loading: 'lazy', onerror: (e) => e.target.remove() })); });
  return caja;
}
export function verFoto(ruta, titulo) {
  const caja = h('div', { class: 'foto-grande' }, h('p', { class: 'nota' }, 'Abriendo foto…'));
  hoja(titulo, caja);
  firmar([ruta]).then((u) => caja.replaceChildren(u[ruta] ? h('img', { src: u[ruta], alt: titulo }) : h('p', { class: 'error' }, 'No se pudo abrir la foto. Revisa tu señal.')));
}
// Botón que abre la cámara o la galería.
export function botonFoto(texto, alElegir, { varias = false } = {}) {
  const campo = h('input', { type: 'file', accept: 'image/*', multiple: varias, class: 'oculto', onchange: async () => { const f = [...campo.files]; campo.value = ''; if (f.length) { caja.classList.add('ocupado'); try { await alElegir(f); } finally { caja.classList.remove('ocupado'); } } } });
  const caja = h('label', { class: 'btn claro chico' }, icono('foto'), texto, campo);
  return caja;
}
