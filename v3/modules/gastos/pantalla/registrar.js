// «+ Registrar gasto»: monto, concepto, partida y foto. Lo demás es opcional, en «Más datos».
import { h, icono, hoja, botonFoto, avisar } from '../../../ui/piezas.js';
import { pesos, hoy, leerDinero } from '../../../core/formato.js';
import { mensaje } from '../../../core/base.js';
import { almacen } from '../../../core/almacen.js';
import { obraAbierta } from '../../../core/empresa.js';
import { guardarFoto } from '../../../core/fotos.js';
import { leerTexto } from '../../../core/lector.js';
import { guardado } from '../../../ui/carga.js';
import { registrarGasto } from '../esquema/captura.js';
import { elegirPartida } from './elegirPartida.js';
import { sugerirPartida, ultimaPartida, frecuentes } from '../reglas/sugerencias.js';
import { leerTicket } from '../reglas/ticket.js';
import { raya, semanaDe, faltaTrato } from '../../raya/reglas/semana.js';
import { abrirDictado } from './dictar.js';
const TIPOS = [['gasto', 'Gasto'], ['raya', 'Raya'], ['anticipo', 'Anticipo'], ['finiquito', 'Finiquito']], NUEVA = '+';

// Botones de una sola opción (obra, tipo).
export function opciones(lista, valor, alElegir, etiqueta) {
  const caja = h('div', { class: 'chips', role: 'group', 'aria-label': etiqueta });
  const pintar = (v) => caja.replaceChildren(...lista.map(([id, t]) => h('button', { type: 'button', class: 'chip', 'aria-pressed': String(id === v), onclick: () => { pintar(id); alElegir(id); } }, t)));
  pintar(valor); return caja;
}
export const obrasDe = (todo) => todo.obras.map((x) => [x.obra.id, x.obra.nombre]);

export function abrirRegistrar({ obraId, tipo: tipo0 = 'gasto', personaId } = {}) {
  const todo = almacen.ver();
  if (!todo || !todo.obras.length) return avisar(todo ? 'Primero crea una obra.' : 'Abre la app una vez con señal para traer tus obras.');
  const obraDe = (id) => todo.obras.find((x) => x.obra.id === id);
  let d = obraDe(obraId) || obraDe(obraAbierta.leer()) || todo.obras[0], tipo = tipo0, archivo = null, vuelta = 0, tocoPartida = false, tocoMonto = false;
  const tratoAbierto = (pid) => todo.tratos.find((t) => t.obraId === d.obra.id && t.personaId === pid && t.destajo && !t.cerrado);
  const error = h('p', { class: 'error', role: 'alert' }), pista = h('p', { class: 'nota pista', role: 'status' });
  const monto = h('input', { id: 'r-monto', class: 'grande', inputmode: 'decimal', placeholder: '$0.00', autocomplete: 'off', 'data-foco': true, oninput: () => { tocoMonto = true; } });
  const concepto = h('input', { id: 'r-que', placeholder: 'Ej. cemento, gasolina, flete', autocomplete: 'off', list: 'r-lista', oninput: () => { if (!tocoPartida) { const s = sugerirPartida(d.gastos, concepto.value); if (s) partida.poner(s); } } });
  const lista = h('datalist', { id: 'r-lista' }), provs = h('datalist', { id: 'r-provs' }, todo.proveedores.map((p) => h('option', { value: p })));
  const persona = h('select', { 'aria-label': 'Persona', onchange: alPersona }), nombre = h('input', { placeholder: 'Nombre de la persona nueva', autocomplete: 'off', hidden: true });
  const sueldo = h('input', { inputmode: 'decimal', placeholder: 'Sueldo por día (opcional)', autocomplete: 'off', hidden: true });
  const trato = h('input', { inputmode: 'decimal', placeholder: 'Total del trato (opcional)', autocomplete: 'off' });
  const partida = elegirPartida(d, { alElegir: () => { tocoPartida = true; } });
  const fecha = h('input', { type: 'date', value: hoy(), max: hoy() }), prov = h('input', { placeholder: 'Proveedor o tienda', autocomplete: 'off', list: 'r-provs' }), folio = h('input', { placeholder: 'Folio o nota', autocomplete: 'off' });
  const caja = h('select', {}, todo.cajas.map((c) => h('option', { value: c.id, selected: /mi bolsa/i.test(c.nombre) }, c.nombre))), debo = h('input', { type: 'checkbox' }), notas = h('input', { placeholder: 'Notas', autocomplete: 'off' });
  const frec = h('div', { class: 'chips', role: 'group', 'aria-label': 'Lo de siempre' }), vistaFoto = h('div', { class: 'foto-elegida' });
  const mas = h('details', { class: 'mas-datos' }, h('summary', {}, 'Más datos'), h('div', { class: 'formulario' },
    h('label', {}, 'Fecha', fecha), h('label', { 'data-solo': 'gasto' }, 'Proveedor', prov), h('label', { 'data-solo': 'gasto' }, 'Folio', folio),
    todo.cajas.length ? h('label', {}, 'Salió de', caja) : null, h('label', { class: 'palomita', 'data-solo': 'gasto' }, debo, 'Todavía no lo pago'), h('label', {}, 'Notas', notas)));
  const filaQue = h('label', { 'data-solo': 'gasto' }, '¿Qué fue?', concepto, lista), filaQuien = h('label', { 'data-no': 'gasto' }, '¿A quién?', persona, nombre, sueldo), filaTrato = h('label', { 'data-no': 'gasto' }, 'Trato', trato);
  const foto = botonFoto('Foto del ticket', ([f]) => { archivo = f; pintarFoto(); if (!monto.value.trim()) leerFoto(f); });
  const pintarFoto = () => vistaFoto.replaceChildren(...(archivo ? [h('img', { src: URL.createObjectURL(archivo), alt: 'Ticket' }), h('button', { class: 'btn claro chico', type: 'button', onclick: () => { archivo = null; vuelta++; pista.textContent = ''; pintarFoto(); } }, 'Quitar foto')] : [foto]));
  const boton = (t, otro, clase) => h('button', { class: 'btn ' + clase, type: 'button', onclick: (e) => guardar(otro, e.currentTarget) }, t);
  const cuerpo = h('form', { class: 'formulario registrar', novalidate: true, onsubmit: (e) => { e.preventDefault(); guardar(false); } },
    todo.obras.length > 1 ? opciones(obrasDe(todo), d.obra.id, (id) => { d = obraDe(id); partida.obra(d); tocoPartida = false; obraLista(); }, 'Obra') : null,
    opciones(TIPOS, tipo, (t) => { tipo = t; tipoListo(); }, 'Tipo'),
    h('label', {}, 'Monto', monto), frec, filaQue, filaQuien, filaTrato, h('label', {}, 'Partida', partida.nodo), vistaFoto, pista, mas, provs, error,
    h('div', { class: 'botones' }, boton('Guardar', false, ''), boton('Guardar y otro', true, 'claro')),
    h('button', { class: 'btn claro', type: 'button', onclick: () => abrirDictado({ obraId: d.obra.id }) }, icono('micro'), 'Dictar o escribir varias cosas'));
  const v = hoja('Registrar gasto', cuerpo);

  function obraLista() {
    lista.replaceChildren(...[...new Set(d.gastos.filter((g) => g.compraId).flatMap((g) => g.renglones.map((r) => r.texto)))].slice(0, 40).map((t) => h('option', { value: t })));
    frec.replaceChildren(...frecuentes(d.gastos).map((x) => h('button', { type: 'button', class: 'chip', onclick: () => { concepto.value = x.que; monto.value = String(x.monto); tocoMonto = true; if (x.conceptoId) { partida.poner(x.conceptoId); tocoPartida = true; } } }, `${x.que} ${pesos(x.monto)}`)));
    tipoListo();
  }
  function tipoListo() {
    cuerpo.querySelectorAll('[data-solo]').forEach((x) => { x.hidden = x.dataset.solo !== tipo; }); cuerpo.querySelectorAll('[data-no]').forEach((x) => { x.hidden = x.dataset.no === tipo; });
    frec.hidden = tipo !== 'gasto' || !frec.children.length;
    if (tipo !== 'gasto') {
      const elegida = persona.value || personaId || '', vivas = todo.personas.filter((p) => !p.archivada), primero = vivas.filter((p) => tipo === 'raya' ? p.sueldo != null : tratoAbierto(p.id));
      const grupo = (t, xs) => xs.length ? h('optgroup', { label: t }, xs.map((p) => h('option', { value: p.id }, p.nombre))) : null;
      persona.replaceChildren(...[h('option', { value: '' }, 'Elige a quién'), grupo(tipo === 'raya' ? 'Por día' : 'Con trato en esta obra', primero), grupo('Otras personas', vivas.filter((p) => !primero.includes(p))), h('option', { value: NUEVA }, 'Persona nueva…')].filter(Boolean));
      persona.value = elegida; alPersona();
    } else { pista.textContent = ''; if (!tocoPartida) partida.poner(ultimaPartida(d.gastos)); }
  }
  function alPersona() {
    const pid = persona.value, nueva = pid === NUEVA, t = tratoAbierto(pid);
    nombre.hidden = !nueva; sueldo.hidden = !nueva || tipo !== 'raya'; filaTrato.hidden = tipo === 'raya' || !!t;
    if (nueva) nombre.focus();
    if (!tocoPartida) partida.poner(ultimaPartida(d.gastos, pid) || ultimaPartida(d.gastos));
    let sugerido = null; pista.textContent = '';
    if (tipo === 'raya' && pid && !nueva) {
      const f = raya({ ...todo, gastos: d.gastos, obraId: d.obra.id, lunes: semanaDe(hoy()) }).find((x) => x.persona.id === pid);
      if (f && (f.ganado || f.pagado)) { pista.textContent = `Esta semana ganó ${pesos(f.ganado)} y le has dado ${pesos(f.pagado)}. ${f.debe > 0 ? 'Le debes ' + pesos(f.debe) + '.' : 'Está al corriente.'}`; if (f.debe > 0) sugerido = f.debe; }
    } else if (t) { const falta = faltaTrato(t); pista.textContent = `Trato de ${pesos(t.monto)}: le has dado ${pesos(t.pagado)}${t.monto ? ', faltan ' + pesos(falta) : ''}.`; if (tipo === 'finiquito' && falta > 0) sugerido = falta; }
    if (sugerido && !tocoMonto) monto.value = String(sugerido);
  }
  async function leerFoto(f) {
    const mia = ++vuelta; pista.textContent = 'Leyendo el ticket…';
    try {
      const t = leerTicket(await leerTexto(f), { proveedores: todo.proveedores, hoy: hoy() }), puse = [];
      if (mia !== vuelta) return;
      if (t.total && !monto.value.trim()) { monto.value = String(t.total); puse.push(pesos(t.total)); }
      if (t.fecha && fecha.value === hoy() && t.fecha !== hoy()) { fecha.value = t.fecha; puse.push('fecha ' + t.fecha.split('-').reverse().join('/')); }
      if (t.proveedor && !prov.value.trim()) { prov.value = t.proveedor; puse.push(t.proveedor); }
      if (t.folio && !folio.value.trim()) { folio.value = t.folio; puse.push('folio ' + t.folio); }
      if (puse.length > 1) mas.open = true;
      pista.textContent = puse.length ? `Leí del ticket: ${puse.join(' · ')}. Revisa que esté bien.` : 'No alcancé a leer el ticket. Escribe el monto.';
    } catch (e) { if (mia === vuelta) pista.textContent = 'No pude leer el ticket (' + mensaje(e) + '). Escribe el monto.'; }
  }
  const fallo = (t, campo) => { error.textContent = t; if (campo) campo.focus(); };
  async function guardar(otro, b) {
    error.textContent = '';
    const m = leerDinero(monto.value);
    if (!(m > 0)) return fallo('Escribe el monto.', monto);
    if (!fecha.value || fecha.value > hoy()) return fallo('Revisa la fecha.', fecha);
    const datos = { obraId: d.obra.id, tipo, monto: m, fecha: fecha.value, ...(partida.leer() || {}), cajaId: caja.value || null, notas: notas.value.trim() || null };
    let titulo;
    if (tipo === 'gasto') {
      titulo = concepto.value.trim(); if (!titulo) return fallo('Escribe qué fue.', concepto);
      Object.assign(datos, { concepto: titulo, proveedor: prov.value.trim() || null, folio: folio.value.trim() || null, pagado: !debo.checked });
    } else {
      const p = persona.value === NUEVA ? (nombre.value.trim() ? { id: null, nombre: nombre.value.trim() } : null) : todo.personas.find((x) => x.id === persona.value);
      if (!p) return fallo('Elige a quién le pagaste.', persona.value === NUEVA ? nombre : persona);
      titulo = p.nombre; datos.persona = { id: p.id, nombre: p.nombre };
      const t = p.id && tratoAbierto(p.id); if (tipo === 'anticipo' && t && t.pagado > 0) datos.tipo = 'abono';
      if (!p.id && tipo === 'raya' && leerDinero(sueldo.value) > 0) datos.sueldo = leerDinero(sueldo.value);
      if (tipo !== 'raya' && leerDinero(trato.value) > 0) datos.trato = leerDinero(trato.value);
    }
    const botones = cuerpo.querySelectorAll('.botones button'); botones.forEach((x) => { x.disabled = true; });
    try {
      const r = await registrarGasto(datos);
      if (archivo) await guardarFoto({ empresaId: d.obra.empresaId, obraId: d.obra.id, archivo, tipo: 'ticket', compraId: tipo === 'gasto' ? r.id : null, pagoId: tipo === 'gasto' ? null : r.id, despuesDe: r.id, titulo: 'Ticket de ' + titulo });
      guardado(r.listo, `${titulo}: ${pesos(m)} guardado`);
      if (!otro) { await v.cerrar(); return; }
      monto.value = concepto.value = prov.value = folio.value = notas.value = trato.value = ''; archivo = null; vuelta++; tocoMonto = false; debo.checked = false; pintarFoto(); pista.textContent = ''; monto.focus();
      if (tipo !== 'gasto') { persona.value = ''; alPersona(); }
    } catch (e) { fallo(mensaje(e)); }
    finally { botones.forEach((x) => { x.disabled = false; }); }
  }
  pintarFoto(); obraLista();
}
