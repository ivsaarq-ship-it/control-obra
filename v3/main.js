// Arranque, navegación (máximo 4 secciones) y sesión.
import { sb, mensaje, memoria } from './core/base.js';
import { h, icono } from './ui/piezas.js';
import { pantallaObras } from './modules/obras/pantalla/obras.js';
import { copia } from './modules/obras/esquema/obras.js';

const VERSION = '1'; // súbela junto con CACHE en sw.js
const $ = (id) => document.getElementById(id);
const SECCIONES = [['obras', 'Obras', 'casa'], ['tablero', 'Tablero', 'tablero'], ['gastos', 'Gastos y raya', 'gastos'], ['extras', 'Extras', 'extras']];
let vista = null, turno = 0;

function pintar(titulo, sub, ...contenido) {
  $('titulo').textContent = titulo; $('sub').textContent = sub || '';
  $('app').replaceChildren(...contenido.flat(Infinity).filter((x) => x != null && x !== false));
}

// Secciones que todavía no se construyen: siguen en la app actual, con la misma obra abierta.
const EN_LA_ACTUAL = { tablero: ['inicio', 'Tablero'], gastos: ['pagos', 'Gastos y raya'], extras: ['inicio', 'Extras'], registrar: ['compra', 'Registrar gasto'] };
function abrirActual(cual) {
  memoria.guardar('co2:volverA', { vista: EN_LA_ACTUAL[cual][0], t: Date.now() });
  location.href = '../v2/';
}
const pendiente = (cual) => () => pintar(EN_LA_ACTUAL[cual][1], (memoria.leer('co3:obra') || {}).nombre || '',
  h('div', { class: 'tarjeta centro' }, h('p', {}, 'Esta sección todavía no se construye. Por ahora sigue en la app actual.'),
    h('button', { class: 'btn', onclick: () => abrirActual(cual) }, 'Abrir en la app actual')));

const PANTALLAS = {
  obras: (vigente) => pantallaObras({ pintar, vigente, abrirObra: (o) => { memoria.guardar('co2:proyecto', o.id); memoria.guardar('co3:obra', { id: o.id, nombre: o.nombre }); ir('tablero'); } }),
  tablero: pendiente('tablero'), gastos: pendiente('gastos'), extras: pendiente('extras'),
};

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
    history.replaceState({ vista: 'obras' }, ''); ir('obras', true);
  } catch (e) { pintar('Control de Obra', '', h('div', { class: 'tarjeta' }, h('p', { class: 'error' }, mensaje(e)), h('button', { class: 'btn', onclick: arrancar }, 'Reintentar'))); }
}
$('mas').onclick = () => abrirActual('registrar');
sb.auth.onAuthStateChange((ev) => { if (ev === 'SIGNED_IN' && !vista) arrancar(); if (ev === 'SIGNED_OUT') { copia.quitar(); pantallaEntrar(); } });
arrancar();
if ('serviceWorker' in navigator) navigator.serviceWorker.register('sw.js').then((r) => r.update()).catch(() => {});
