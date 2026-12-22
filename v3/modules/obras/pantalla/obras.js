// Pantalla «Obras»: una tarjeta por obra con foto, estatus, dinero y avance.
import { h, icono, pastilla, barra, hoja } from '../../../ui/piezas.js';
import { pesos, porciento } from '../../../core/formato.js';
import { mensaje } from '../../../core/base.js';
import { firmar } from '../../../core/fotos.js';
import { mostrar, errorConReintento, guardado } from '../../../ui/carga.js';
import { agrupar, deLaObra } from '../../tablero/reglas/partidas.js';
import { crearObra, corregirObra } from '../esquema/obras.js';
import { menuGeneral } from '../../mas/pantalla/mas.js';

function portada(ruta) {
  const caja = h('div', { class: 'portada', 'data-ruta': ruta || null }, icono('obra'));
  if (ruta) firmar([ruta]).then((u) => { if (u[ruta]) caja.append(h('img', { src: u[ruta], alt: '', loading: 'lazy', onerror: (e) => e.target.remove() })); });
  return caja;
}

export function tarjeta(d, abrir) {
  const s = deLaObra(d, agrupar(d));
  const cifra = s.dinero == null
    ? [h('span', { class: 'rot' }, 'Gastado'), h('b', { class: 'cifra' }, pesos(s.gastado)), h('span', { class: 'de' }, 'Falta subir su presupuesto')]
    : [h('span', { class: 'rot' }, s.queda < 0 ? 'Se pasó' : 'Quedan'), h('b', { class: 'cifra ' + (s.queda < 0 ? 'rojo' : 'verde') }, pesos(Math.abs(s.queda))), h('span', { class: 'de' }, 'de ' + pesos(s.presupuesto))];
  return h('button', { class: 'obra-t', onclick: () => abrir(d.obra.id) },
    portada(d.fotos.length ? d.fotos[0].ruta : null),
    h('div', { class: 'obra-c' },
      h('div', { class: 'obra-n' }, h('h2', {}, d.obra.nombre), pastilla(s.estado, s.tono)),
      d.obra.ubicacion ? h('p', { class: 'lugar' }, d.obra.ubicacion) : null,
      h('div', { class: 'saldo' }, cifra),
      s.dinero == null ? null : barra('Dinero usado', s.dinero, porciento(s.dinero), s.tono === 'gris' ? 'verde' : s.tono),
      s.fisico == null && s.dinero == null ? null : barra('Avance de obra', s.fisico, porciento(s.fisico), 'azul'),
      s.motivo ? h('p', { class: 'motivo ' + s.tono }, s.motivo) : null));
}

// Crear una obra o corregir su nombre y lugar.
export function formularioObra({ empresaId, obra, alCrear }) {
  const nombre = h('input', { placeholder: 'Ej. Casa Juárez', autocomplete: 'off', required: true, value: obra ? obra.nombre : '' });
  const lugar = h('input', { placeholder: 'Calle, colonia o ciudad (opcional)', autocomplete: 'off', value: (obra && obra.ubicacion) || '' });
  const error = h('p', { class: 'error', role: 'alert' }), boton = h('button', { class: 'btn', type: 'submit' }, obra ? 'Guardar cambios' : 'Crear obra');
  const abierta = hoja(obra ? 'Editar obra' : 'Nueva obra', h('form', { class: 'formulario', novalidate: true, onsubmit: async (e) => {
    e.preventDefault(); error.textContent = '';
    if (!nombre.value.trim()) { error.textContent = 'Escribe el nombre de la obra.'; nombre.focus(); return; }
    boton.disabled = true;
    const datos = { nombre: nombre.value.trim(), ubicacion: lugar.value.trim() };
    try {
      const r = obra ? { id: obra.id, listo: await corregirObra(obra.id, datos) } : await crearObra(empresaId, datos);
      await abierta.cerrar(); guardado(r.listo, obra ? 'Obra corregida' : 'Obra creada'); if (alCrear) alCrear(r.id);
    } catch (x) { error.textContent = mensaje(x); boton.disabled = false; }
  } }, h('label', {}, 'Nombre', nombre), h('label', {}, 'Lugar', lugar), error, boton));
}

export function pantallaObras({ pintar, vigente, abrirObra }) {
  const titulo = { titulo: 'Obras' };
  return mostrar({ vigente,
    esperar: () => pintar(titulo, h('div', { class: 'rejilla' }, h('div', { class: 'obra-t hueco' }), h('div', { class: 'obra-t hueco' }))),
    pintarError: (e) => pintar(titulo, errorConReintento(e, () => pantallaObras({ pintar, vigente, abrirObra }))),
    dibujar: ({ empresa, obras }, nota) => pintar({ ...titulo, sub: empresa ? empresa.nombre : '', mas: menuGeneral },
      nota || !empresa ? h('p', { class: 'nota' }, nota || 'No encontré tu empresa. Entra una vez a la app actual para crearla.') : null,
      h('div', { class: 'rejilla' }, obras.map((d) => tarjeta(d, abrirObra)),
        empresa ? h('button', { class: 'obra-nueva', onclick: () => formularioObra({ empresaId: empresa.id }) }, icono('mas'), 'Nueva obra') : null)),
  });
}
