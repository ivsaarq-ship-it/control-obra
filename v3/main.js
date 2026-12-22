// Arranque, navegación (máximo 4 secciones) y sesión.
import { sb, mensaje, memoria } from './core/base.js';
import { obraAbierta } from './core/empresa.js';
import { h, icono, hayHoja } from './ui/piezas.js';
import { pantallaObras } from './modules/obras/pantalla/obras.js';
import { pantallaTablero } from './modules/tablero/pantalla/tablero.js';
import { pantallaGastos } from './modules/gastos/pantalla/gastos.js';
import { pantallaExtras } from './modules/extras/pantalla/extras.js';

const VERSION = '2'; // la sube herramientas/version.mjs junto con la de sw.js
const $ = (id) => document.getElementById(id);
const SECCIONES = [['obras', 'Obras', 'casa'], ['tablero', 'Tablero', 'tablero'], ['gastos', 'Gastos y raya', 'gastos'], ['extras', 'Extras', 'extras']];
let vista = null, turno = 0;

// Cambia el contenido sin perder el campo donde se está escribiendo.
function pintar(titulo, sub, ...contenido) {
  const a = document.activeElement, foco = a && a.id && $('app').contains(a) ? { id: a.id, desde: a.selectionStart, hasta: a.selectionEnd } : null;
  $('titulo').textContent = titulo; $('sub').textContent = sub || '';
  $('app').replaceChildren(...contenido.flat(Infinity).filter((x) => x != null && x !== false));
  const otra = foco && $(foco.id);
  if (otra) { otra.focus({ preventScroll: true }); if (foco.desde != null && otra.setSelectionRange) otra.setSelectionRange(foco.desde, foco.hasta); }
}

const PANTALLAS = {
  obras: (vigente) => pantallaObras({ pintar, vigente, abrirObra: (o) => { obraAbierta.guardar(o.id); ir('tablero'); } }),
  tablero: (vigente) => pantallaTablero({ pintar, vigente, irObras: () => ir('obras') }),
  gastos: (vigente) => pantallaGastos({ pintar, vigente }),
  extras: (vigente) => pantallaExtras({ pintar, vigente }),
};

// Registrar gasto todavía no se construye: abre la captura de la app actual con la misma obra.
function registrar() { memoria.guardar('co2:volverA', { vista: 'compra', t: Date.now() }); location.href = '../v2/'; }

function menu() {
  const botones = () => SECCIONES.map(([v, t, ic]) => h('button', { class: v === vista ? 'on' : null, 'aria-current': v === vista ? 'page' : null, onclick: () => ir(v) }, icono(ic), h('span', {}, t)));
  $('nav').replaceChildren(...botones());
  $('side').replaceChildren(h('div', { class: 'marca' }, 'Control de Obra'), ...botones(), h('div', { class: 'version' }, 'Versión nueva ' + VERSION));
  $('nav').hidden = false; $('mas').hidden = false; document.body.classList.remove('sin-menu');
}

function ir(v, desdeAtras) {
  if (!PANTALLAS[v]) v = 'obras';
  if (vista && v !== vista && !desdeAtras) history.pushState({ vista: v }, '');
  vista = v; const mio = ++turno; menu(); scrollTo(0, 0);
  PANTALLAS[v](() => mio === turno);
}
addEventListener('popstate', (e) => { const v = (e.state && e.state.vista) || 'obras'; if (vista && v !== vista) ir(v, true); });

function pantallaEntrar() {
  vista = null; turno++; $('nav').hidden = true; $('mas').hidden = true; $('side').replaceChildren(); document.body.classList.add('sin-menu');
  const correo = h('input', { type: 'email', placeholder: 'tu correo', autocomplete: 'email' }), nota = h('p', { class: 'nota', role: 'status' });
  pintar('Control de Obra', 'Entrar', h('form', { class: 'tarjeta formulario', novalidate: true, onsubmit: async (e) => {
    e.preventDefault();
    try {
      const { error } = await sb.auth.signInWithOtp({ email: correo.value.trim(), options: { shouldCreateUser: false, emailRedirectTo: location.href.split('#')[0] } });
      if (error) throw error; nota.textContent = 'Revisa tu correo y abre el enlace en este mismo celular.';
    } catch (x) { nota.textContent = mensaje(x); }
  } },
    h('label', {}, 'Tu correo registrado', correo), h('button', { class: 'btn', type: 'submit' }, 'Mandar enlace'),
    sb.auth.signInWithPasskey ? h('button', { class: 'btn claro', type: 'button', onclick: async () => {
      try { const { error } = await sb.auth.signInWithPasskey(); if (error) throw error; arrancar(); } catch (x) { nota.textContent = mensaje(x); }
    } }, 'Entrar con huella') : null, nota));
}

async function arrancar() {
  try {
    const { data } = await sb.auth.getSession();
    if (!data.session) return pantallaEntrar();
    const v = (history.state && history.state.vista) || 'obras'; // al recargar se queda en la misma sección
    history.replaceState({ vista: v }, ''); ir(v, true);
  } catch (e) { pintar('Control de Obra', '', h('div', { class: 'tarjeta' }, h('p', { class: 'error' }, mensaje(e)), h('button', { class: 'btn', onclick: arrancar }, 'Reintentar'))); }
}
$('mas').onclick = registrar;
sb.auth.onAuthStateChange((ev) => { if (ev === 'SIGNED_IN' && !vista) arrancar(); if (ev === 'SIGNED_OUT') { memoria.limpiar('co3:'); pantallaEntrar(); } });
arrancar();

// Versión nueva: se recarga sola, pero nunca a media captura.
if ('serviceWorker' in navigator) {
  const habia = !!navigator.serviceWorker.controller;
  const ocupado = () => hayHoja() || /^(input|select|textarea)$/i.test((document.activeElement || {}).tagName || '');
  navigator.serviceWorker.addEventListener('controllerchange', () => { if (!habia) return; const t = setInterval(() => { if (!ocupado()) { clearInterval(t); location.reload(); } }, 1000); });
  navigator.serviceWorker.register('sw.js').then((r) => { r.update().catch(() => {}); document.addEventListener('visibilitychange', () => { if (!document.hidden) r.update().catch(() => {}); }); }).catch(() => {});
}
