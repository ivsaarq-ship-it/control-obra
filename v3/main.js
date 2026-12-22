// Arranque, navegación (máximo 4 secciones) y sesión.
import { sb, mensaje, memoria } from './core/base.js';
import { obraAbierta } from './core/empresa.js';
import { almacen } from './core/almacen.js';
import { iniciarCola, alCambiarCola, porMezclar } from './core/cola.js';
import { h, icono, hayHoja } from './ui/piezas.js';
import { refrescar } from './ui/carga.js';
import { conectarFranja } from './ui/franja.js';
import { leerTodo } from './modules/tablero/esquema/tablero.js';
import { conPendientes } from './modules/tablero/reglas/pendientes.js';
import { pantallaObras } from './modules/obras/pantalla/obras.js';
import { pantallaTablero } from './modules/tablero/pantalla/tablero.js';
import { pantallaGastos } from './modules/gastos/pantalla/gastos.js';
import { pantallaExtras } from './modules/extras/pantalla/extras.js';
import { abrirRegistrar } from './modules/gastos/pantalla/registrar.js';

const VERSION = '4'; // la sube herramientas/version.mjs junto con la de sw.js
const $ = (id) => document.getElementById(id), USUARIO = 'co3:usuario';
const SECCIONES = [['obras', 'Obras', 'casa'], ['tablero', 'Tablero', 'tablero'], ['gastos', 'Gastos y raya', 'gastos'], ['extras', 'Extras', 'extras']];
let vista = null, turno = 0;

// Cambia el contenido sin perder el campo donde se está escribiendo. «mas»: lo que abre el botón de tres puntos.
function pintar({ titulo, sub, mas }, ...contenido) {
  const a = document.activeElement, foco = a && a.id && $('app').contains(a) ? { id: a.id, desde: a.selectionStart, hasta: a.selectionEnd } : null;
  $('titulo').textContent = titulo; $('sub').textContent = sub || ''; $('opciones').hidden = !mas; $('opciones').onclick = mas || null;
  $('app').replaceChildren(...contenido.flat(Infinity).filter((x) => x != null && x !== false));
  const otra = foco && $(foco.id);
  if (otra) { otra.focus({ preventScroll: true }); if (foco.desde != null && otra.setSelectionRange) otra.setSelectionRange(foco.desde, foco.hasta); }
}

const PANTALLAS = {
  obras: (vigente) => pantallaObras({ pintar, vigente, abrirObra: (id) => { obraAbierta.guardar(id); ir('tablero'); } }),
  tablero: (vigente) => pantallaTablero({ pintar, vigente, irObras: () => ir('obras') }),
  gastos: (vigente) => pantallaGastos({ pintar, vigente }),
  extras: (vigente) => pantallaExtras({ pintar, vigente }),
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
  vista = null; turno++; $('nav').hidden = true; $('mas').hidden = true; $('franja').hidden = true; $('side').replaceChildren(); document.body.classList.add('sin-menu');
  const correo = h('input', { type: 'email', placeholder: 'tu correo', autocomplete: 'email' }), nota = h('p', { class: 'nota', role: 'status' });
  pintar({ titulo: 'Control de Obra', sub: 'Entrar' }, h('form', { class: 'tarjeta formulario', novalidate: true, onsubmit: async (e) => {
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

// Con sesión: se abre la última sección y se cargan las capturas que quedaron en el celular.
function entrar(uid) {
  memoria.guardar(USUARIO, uid); almacen.conectar(leerTodo, conPendientes);
  const v = (history.state && history.state.vista) || 'obras'; history.replaceState({ vista: v }, ''); ir(v, true);
  iniciarCola(uid).then(() => { if (porMezclar().length) refrescar(); });
}
function salir() { memoria.limpiar('co3:'); almacen.olvidar(); pantallaEntrar(); } // lo que falta por subir se queda guardado
async function arrancar() {
  const antes = memoria.leer(USUARIO); if (antes) entrar(antes); // al instante, aunque no haya señal
  try {
    const { data, error } = await sb.auth.getSession();
    if (data.session) { if (data.session.user.id !== antes) { if (antes) { memoria.limpiar('co3:'); almacen.olvidar(); } entrar(data.session.user.id); } }
    else if (!error) salir();
    else if (!antes) throw error;
  } catch (e) { if (!antes) pintar({ titulo: 'Control de Obra' }, h('div', { class: 'tarjeta' }, h('p', { class: 'error' }, mensaje(e)), h('button', { class: 'btn', onclick: arrancar }, 'Reintentar'))); }
}
$('mas').onclick = () => abrirRegistrar();
conectarFranja($('franja'));
let espera = null; // lo que se sube en segundo plano se confirma con la base sin que haya que recargar
alCambiarCola((que) => { if (que !== 'subio') return; clearTimeout(espera); espera = setTimeout(() => { if (!almacen.alDia()) refrescar(); }, 500); });
sb.auth.onAuthStateChange((ev) => { if (ev === 'SIGNED_IN' && !vista) arrancar(); if (ev === 'SIGNED_OUT') salir(); });
arrancar();

// Versión nueva: se recarga sola, pero nunca a media captura.
if ('serviceWorker' in navigator) {
  const habia = !!navigator.serviceWorker.controller;
  const ocupado = () => hayHoja() || /^(input|select|textarea)$/i.test((document.activeElement || {}).tagName || '');
  navigator.serviceWorker.addEventListener('controllerchange', () => { if (!habia) return; const t = setInterval(() => { if (!ocupado()) { clearInterval(t); location.reload(); } }, 1000); });
  navigator.serviceWorker.register('sw.js').then((r) => { r.update().catch(() => {}); document.addEventListener('visibilitychange', () => { if (!document.hidden) r.update().catch(() => {}); }); }).catch(() => {});
}
