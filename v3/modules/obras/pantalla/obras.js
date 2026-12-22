// Pantalla «Obras»: una tarjeta por obra con foto, estatus, dinero y avance.
import { h, icono, pastilla, barra, hoja, avisar } from '../../../ui/piezas.js';
import { pesos, porciento } from '../../../core/formato.js';
import { mensaje } from '../../../core/base.js';
import { leerEmpresa } from '../../../core/empresa.js';
import { cargar, errorConReintento } from '../../../ui/carga.js';
import { salud } from '../reglas/salud.js';
import { leerObras, crearObra } from '../esquema/obras.js';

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
  const abierta = hoja('Nueva obra', h('form', { class: 'formulario', novalidate: true, onsubmit: async (e) => {
    e.preventDefault(); error.textContent = '';
    if (!nombre.value.trim()) { error.textContent = 'Escribe el nombre de la obra.'; nombre.focus(); return; }
    boton.disabled = true;
    try { await crearObra(empresaId, { nombre: nombre.value.trim(), ubicacion: lugar.value.trim() }); abierta.cerrar(); avisar('Obra creada'); alCrear(); }
    catch (x) { error.textContent = mensaje(x); boton.disabled = false; }
  } }, h('label', {}, 'Nombre', nombre), h('label', {}, 'Lugar', lugar), error, boton));
}

export function pantallaObras({ pintar, vigente, abrirObra }) {
  const otra = () => pantallaObras({ pintar, vigente, abrirObra });
  return cargar({
    clave: 'co3:obras', vigente,
    leer: async () => { const empresa = await leerEmpresa(); return { empresa, obras: empresa ? await leerObras(empresa.id) : [] }; },
    sinFotos: (d) => ({ ...d, obras: d.obras.map((o) => ({ ...o, foto: null })) }), // los enlaces de las fotos caducan: no se guardan
    esperar: () => pintar('Obras', '', h('div', { class: 'rejilla' }, h('div', { class: 'obra-t hueco' }), h('div', { class: 'obra-t hueco' }))),
    pintarError: (e) => pintar('Obras', '', errorConReintento(e, otra)),
    dibujar: ({ empresa, obras }, nota) => pintar('Obras', empresa ? empresa.nombre : '',
      nota || !empresa ? h('p', { class: 'nota' }, nota || 'No encontré tu empresa. Entra una vez a la app actual para crearla.') : null,
      h('div', { class: 'rejilla' }, obras.map((o) => tarjeta(o, abrirObra)),
        empresa ? h('button', { class: 'obra-nueva', onclick: () => nuevaObra(empresa.id, otra) }, icono('mas'), 'Nueva obra') : null)),
  });
}
