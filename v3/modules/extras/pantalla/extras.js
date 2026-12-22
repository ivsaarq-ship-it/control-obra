// Extras y cambios: lo que falta aprobar, lo que falta cobrar y lo cobrado.
import { h, icono, pastilla, hoja, avisar, dato } from '../../../ui/piezas.js';
import { pesos, fecha, n, sumar } from '../../../core/formato.js';
import { mensaje } from '../../../core/base.js';
import { leerEmpresa, listaObras, obraAbierta } from '../../../core/empresa.js';
import { cargar, errorConReintento } from '../../../ui/carga.js';
import { leerExtras, crearExtra, decidirExtra, cobrarExtra } from '../esquema/extras.js';
const ESTADOS = { pendiente: ['Pendiente', 'rojo'], aprobado: ['Aprobado', 'amarillo'], cobrado: ['Cobrado', 'verde'], rechazado: ['Rechazado', 'gris'] };

export function vistaExtras({ extras, obras, alCambiar }) {
  const nombreObra = obras.length > 1 ? Object.fromEntries(obras.map((o) => [o.id, o.nombre])) : null;
  const error = h('p', { class: 'error', role: 'alert' });
  const hacer = (fn, listo) => async (ev) => {
    const b = ev.currentTarget; b.disabled = true; error.textContent = '';
    try { await fn(); avisar(listo); alCambiar(); } catch (e) { error.textContent = mensaje(e); b.disabled = false; }
  };
  const decidir = (x) => {
    const aviso = h('p', { class: 'error', role: 'alert' });
    const boton = (texto, estado, listo, clase) => h('button', { class: 'btn ' + clase, type: 'button', onclick: async (ev) => {
      ev.currentTarget.disabled = true;
      try { await decidirExtra(x.id, estado); ventana.cerrar(); avisar(listo); alCambiar(); } catch (e) { aviso.textContent = mensaje(e); ev.target.disabled = false; }
    } }, texto);
    const ventana = hoja(x.texto, [h('b', { class: 'cifra' }, pesos(x.monto)), h('p', { class: 'nota' }, `Si lo apruebas, se ${x.monto < 0 ? 'resta del' : 'suma al'} presupuesto de la obra. Después ya no se cambia el monto.`), aviso,
      boton('Aprobar', 'aprobado', 'Extra aprobado', ''), boton('Rechazar', 'rechazado', 'Extra rechazado', 'claro')]);
  };
  const accion = (x) => x.estado === 'pendiente' ? h('button', { class: 'btn chico', type: 'button', onclick: () => decidir(x) }, 'Decidir')
    : x.estado === 'aprobado' ? h('button', { class: 'btn chico', type: 'button', onclick: hacer(() => cobrarExtra(x.id, true), 'Marcado como cobrado') }, 'Marcar cobrado')
    : x.estado === 'cobrado' ? h('button', { class: 'btn claro chico', type: 'button', onclick: hacer(() => cobrarExtra(x.id, false), 'Regresó a aprobado') }, 'Quitar cobro') : null;
  const suma = (estado) => pesos(sumar(extras.filter((x) => x.estado === estado), 'monto'));
  return h('div', { class: 'extras' },
    h('div', { class: 'tarjeta tres' }, dato('Por aprobar', suma('pendiente')), dato('Por cobrar', suma('aprobado')), dato('Cobrado', suma('cobrado'))),
    error,
    extras.length ? h('div', { class: 'rejilla' }, extras.map((x) => h('article', { class: 'tarjeta extra' },
      h('div', { class: 'obra-n' }, h('h3', {}, x.texto), pastilla(...ESTADOS[x.estado])),
      h('b', { class: 'cifra media' }, pesos(x.monto)),
      h('p', { class: 'nota' }, [nombreObra && nombreObra[x.obraId], x.cobradoEn ? 'Cobrado el ' + fecha(x.cobradoEn) : 'Registrado el ' + fecha(x.fecha)].filter(Boolean).join(' · ')),
      accion(x)))) : h('p', { class: 'vacio' }, 'Todavía no hay extras.'),
    obras.length ? h('button', { class: 'obra-nueva', type: 'button', onclick: () => nuevoExtra(obras, alCambiar) }, icono('mas'), 'Nuevo extra') : null);
}

function nuevoExtra(obras, alCrear) {
  const texto = h('input', { placeholder: 'Ej. Barda de atrás', autocomplete: 'off' }), monto = h('input', { type: 'text', inputmode: 'decimal', placeholder: '$0.00', autocomplete: 'off' });
  const obra = obras.length > 1 ? h('select', {}, obras.map((o) => h('option', { value: o.id, selected: o.id === obraAbierta.leer() }, o.nombre))) : null;
  const descuento = h('input', { type: 'checkbox' }), aprobado = h('input', { type: 'checkbox' });
  const error = h('p', { class: 'error', role: 'alert' }), boton = h('button', { class: 'btn', type: 'submit' }, 'Guardar extra');
  const ventana = hoja('Nuevo extra', h('form', { class: 'formulario', novalidate: true, onsubmit: async (e) => {
    e.preventDefault(); error.textContent = '';
    const valor = n(monto.value.replace(/[$,\s]/g, ''));
    if (!texto.value.trim()) { error.textContent = 'Escribe qué se agregó.'; texto.focus(); return; }
    if (!(valor > 0)) { error.textContent = 'Escribe el monto.'; monto.focus(); return; }
    boton.disabled = true;
    const o = obra ? obras.find((x) => x.id === obra.value) : obras[0];
    try { await crearExtra({ empresaId: o.empresa_id || o.empresaId, obraId: o.id, texto: texto.value.trim(), monto: valor, descuento: descuento.checked, aprobado: aprobado.checked }); ventana.cerrar(); avisar('Extra guardado'); alCrear(); }
    catch (x) { error.textContent = mensaje(x); boton.disabled = false; }
  } }, h('label', {}, '¿Qué se agregó?', texto), h('label', {}, 'Monto', monto), obra ? h('label', {}, 'Obra', obra) : null,
    h('label', { class: 'palomita' }, aprobado, 'Ya está aprobado'), h('label', { class: 'palomita' }, descuento, 'Es un descuento (resta)'), error, boton));
}

// Sección «Extras»: todas las obras juntas.
export function pantallaExtras({ pintar, vigente, renovar }) {
  const otra = (guardo) => pantallaExtras({ pintar, vigente, renovar: guardo === true });
  return cargar({
    clave: 'co3:extras', vigente, renovar,
    leer: async () => { const empresa = await leerEmpresa(), obras = empresa ? await listaObras(empresa.id) : []; return { obras, extras: obras.length ? await leerExtras(obras.map((o) => o.id)) : [] }; },
    esperar: () => pintar('Extras', '', h('p', { class: 'nota' }, 'Cargando…')),
    pintarError: (e) => pintar('Extras', '', errorConReintento(e, otra)),
    dibujar: ({ obras, extras }, nota) => pintar('Extras', 'Todas las obras', nota ? h('p', { class: 'nota' }, nota) : null, vistaExtras({ extras, obras, alCambiar: () => otra(true) })),
  });
}
