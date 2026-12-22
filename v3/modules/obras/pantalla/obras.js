// Pantalla «Obras»: una tarjeta por obra con foto, estatus, dinero y avance.
import { h, icono, pastilla, barra, hoja, avisar } from '../../../ui/piezas.js';
import { pesos, porciento } from '../../../core/formato.js';
import { mensaje } from '../../../core/base.js';
import { salud } from '../reglas/salud.js';
import { leerEmpresa, leerObras, crearObra, copia } from '../esquema/obras.js';

function portada(o) {
  const caja = h('div', { class: 'portada' }, icono('obra'));
  if (o.foto) caja.append(h('img', { src: o.foto, alt: '', loading: 'lazy', onerror: (e) => e.target.remove() }));
  return caja;
}

export function tarjeta(o, abrir) {
  const s = salud(o);
  const cifra = s.dinero == null
    ? [h('span', { class: 'rot' }, 'Gastado'), h('b', { class: 'cifra' }, pesos(s.gastado)), h('span', { class: 'de' }, 'Falta subir su presupuesto')]
    : [h('span', { class: 'rot' }, s.queda < 0 ? 'Se pasó' : 'Quedan'), h('b', { class: 'cifra ' + (s.queda < 0 ? 'rojo' : 'verde') }, pesos(Math.abs(s.queda))), h('span', { class: 'de' }, 'de ' + pesos(s.presupuesto))];
  return h('button', { class: 'obra-t', onclick: () => abrir(o) },
    portada(o),
    h('div', { class: 'obra-c' },
      h('div', { class: 'obra-n' }, h('h2', {}, o.nombre), pastilla(s.estado, s.tono)),
      o.ubicacion ? h('p', { class: 'lugar' }, o.ubicacion) : null,
      h('div', { class: 'saldo' }, cifra),
      s.dinero == null ? null : barra('Dinero usado', s.dinero, porciento(s.dinero), s.tono === 'gris' ? 'verde' : s.tono),
      s.fisico == null && s.dinero == null ? null : barra('Avance de obra', s.fisico, porciento(s.fisico), 'azul'),
      s.motivo ? h('p', { class: 'motivo ' + s.tono }, s.motivo) : null));
}

function nuevaObra(empresaId, alCrear) {
  const nombre = h('input', { placeholder: 'Ej. Casa Juárez', autocomplete: 'off', required: true });
  const lugar = h('input', { placeholder: 'Calle, colonia o ciudad (opcional)', autocomplete: 'off' });
  const error = h('p', { class: 'error', role: 'alert' }), boton = h('button', { class: 'btn', type: 'submit' }, 'Crear obra');
  const cerrar = hoja('Nueva obra', h('form', { class: 'formulario', novalidate: true, onsubmit: async (e) => {
    e.preventDefault(); error.textContent = '';
    if (!nombre.value.trim()) { error.textContent = 'Escribe el nombre de la obra.'; nombre.focus(); return; }
    boton.disabled = true;
    try { await crearObra(empresaId, { nombre: nombre.value.trim(), ubicacion: lugar.value.trim() }); cerrar(); avisar('Obra creada'); alCrear(); }
    catch (x) { error.textContent = mensaje(x); boton.disabled = false; }
  } }, h('label', {}, 'Nombre', nombre), h('label', {}, 'Lugar', lugar), error, boton));
}

export async function pantallaObras({ pintar, vigente, abrirObra }) {
  let empresa = null;
  const dibujar = (obras, nota) => pintar('Obras', empresa ? empresa.nombre : '',
    nota ? h('p', { class: 'nota' }, nota) : null,
    h('div', { class: 'rejilla' }, obras.map((o) => tarjeta(o, abrirObra)),
      empresa ? h('button', { class: 'obra-nueva', onclick: () => nuevaObra(empresa.id, () => pantallaObras({ pintar, vigente, abrirObra })) }, icono('mas'), 'Nueva obra') : null));
  const c = copia.leer();
  if (c && c.obras) { empresa = c.empresa; dibujar(c.obras); }
  else pintar('Obras', '', h('div', { class: 'rejilla' }, h('div', { class: 'obra-t hueco' }), h('div', { class: 'obra-t hueco' })));
  try {
    const e = await leerEmpresa(), obras = e ? await leerObras(e.id) : [];
    copia.guardar(e, obras.map((o) => ({ ...o, foto: null })));
    if (!vigente()) return;
    empresa = e; dibujar(obras, e ? null : 'No encontré tu empresa. Entra una vez a la app actual para crearla.');
  } catch (x) {
    if (!vigente()) return;
    if (c && c.obras) dibujar(c.obras, `${mensaje(x)} Ves lo guardado el ${new Date(c.t).toLocaleString('es-MX', { day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit' })}.`);
    else pintar('Obras', '', h('div', { class: 'tarjeta' }, h('p', { class: 'error' }, mensaje(x)), h('button', { class: 'btn', onclick: () => pantallaObras({ pintar, vigente, abrirObra }) }, 'Reintentar')));
  }
}
