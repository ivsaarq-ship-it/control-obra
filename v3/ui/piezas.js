// Piezas que usan todas las pantallas.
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
// tono: verde (bien), amarillo (atención), rojo (se pasó), gris (sin datos)
export const pastilla = (texto, tono) => h('span', { class: 'pastilla ' + tono }, texto);
export function barra(etiqueta, valor, texto, tono) {
  const ancho = Math.max(0, Math.min(100, valor || 0));
  return h('div', { class: 'medida' },
    h('div', { class: 'medida-t' }, h('span', {}, etiqueta), h('b', {}, texto)),
    h('div', { class: 'barra ' + tono, role: 'img', 'aria-label': `${etiqueta}: ${texto}` }, h('i', { style: `width:${ancho}%` })));
}
export function avisar(texto) {
  document.querySelectorAll('.nota-flota').forEach((x) => x.remove());
  const a = h('div', { class: 'nota-flota', role: 'status' }, texto);
  document.body.append(a); setTimeout(() => a.remove(), 3500);
}
// Hoja que sube desde abajo en el celular y se centra en la computadora. «Atrás» la cierra.
export function hoja(titulo, contenido) {
  const antes = document.activeElement;
  const velo = h('div', { class: 'velo' });
  const panel = h('section', { class: 'hoja', role: 'dialog', 'aria-modal': 'true', 'aria-label': titulo },
    h('div', { class: 'hoja-t' }, h('h2', {}, titulo), h('button', { class: 'redondo', 'aria-label': 'Cerrar', onclick: () => cerrar() }, icono('cerrar'))), contenido);
  let abierta = true;
  const quitar = () => { if (!abierta) return; abierta = false; velo.remove(); panel.remove(); document.body.classList.remove('sin-scroll'); removeEventListener('popstate', quitar); removeEventListener('keydown', tecla); if (antes && antes.focus) antes.focus(); };
  const cerrar = () => { if (abierta) history.back(); };
  const tecla = (e) => { if (e.key === 'Escape') cerrar(); };
  velo.onclick = cerrar; history.pushState({ ...history.state, hoja: true }, '');
  addEventListener('popstate', quitar); addEventListener('keydown', tecla);
  document.body.append(velo, panel); document.body.classList.add('sin-scroll');
  const campo = panel.querySelector('input'); if (campo) setTimeout(() => campo.focus(), 60);
  return cerrar;
}
