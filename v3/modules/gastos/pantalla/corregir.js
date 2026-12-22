// Corregir un gasto con el mismo formulario; solo se manda lo que cambió. Cancelar deja el registro en el historial.
import { h, hoja, preguntar, avisar } from '../../../ui/piezas.js';
import { pesos, hoy, leerDinero, centavos } from '../../../core/formato.js';
import { mensaje } from '../../../core/base.js';
import { almacen } from '../../../core/almacen.js';
import { guardado } from '../../../ui/carga.js';
import { corregirGasto, cancelarGasto, pagarCompra } from '../esquema/captura.js';
import { TIPOS } from '../reglas/tipos.js';
import { elegirPartida } from './elegirPartida.js';
const PERSONA = ['raya', 'anticipo', 'abono', 'finiquito'];

// Una compra repartida en varias partidas se ve en varios renglones: al corregir se junta completa.
export const deLaCompra = (d, g) => g.compraId ? d.gastos.filter((x) => x.compraId === g.compraId) : [g];

export function corregir(g, alTerminar) {
  const todo = almacen.ver(), d = todo && todo.obras.find((x) => x.obra.id === g.obraId); if (!d) return;
  const partes = deLaCompra(d, g), renglones = partes.flatMap((x) => x.renglones || []).map((r) => ({ ...r })), mismas = new Set(partes.map((x) => x.conceptoId)).size === 1;
  const error = h('p', { class: 'error', role: 'alert' }), campos = [];
  const partida = elegirPartida(d, { valor: mismas ? g.conceptoId : null, varias: !mismas });
  const fecha = h('input', { type: 'date', value: g.fecha, max: hoy() }), notas = h('input', { value: g.notas || '', placeholder: 'Notas', autocomplete: 'off' });
  const caja = todo.cajas.length ? h('select', {}, h('option', { value: '' }, '—'), todo.cajas.map((c) => h('option', { value: c.id, selected: c.id === g.cajaId }, c.nombre))) : null;
  let monto = null, que = null, prov = null, folio = null, pagado = null, tipo = null, persona = null, lista = null;
  if (g.compraId) {
    prov = h('input', { value: g.quien || '', placeholder: 'Proveedor', autocomplete: 'off' }); folio = h('input', { value: g.folio || '', placeholder: 'Folio', autocomplete: 'off' });
    const debe = partes.reduce((s, x) => s + x.debe, 0); pagado = h('input', { type: 'checkbox', checked: debe <= 0 });
    if (renglones.length === 1) { que = h('input', { value: renglones[0].texto, autocomplete: 'off' }); monto = h('input', { inputmode: 'decimal', value: String(renglones[0].monto), autocomplete: 'off', 'data-foco': true }); }
    else {
      lista = h('div', { class: 'renglones-ed' });
      const pintar = () => lista.replaceChildren(...renglones.map((r, i) => h('div', { class: 'renglon-ed' },
        h('input', { value: r.texto, 'aria-label': 'Qué', oninput: (e) => { r.texto = e.target.value; } }), h('input', { inputmode: 'decimal', value: String(r.monto), 'aria-label': 'Monto', oninput: (e) => { r.monto = leerDinero(e.target.value); } }),
        h('button', { class: 'redondo', type: 'button', 'aria-label': 'Quitar renglón', onclick: () => { renglones.splice(i, 1); pintar(); } }, '×'))),
        h('button', { class: 'btn claro chico', type: 'button', onclick: () => { renglones.push({ id: null, texto: '', cantidad: 1, monto: null }); pintar(); } }, 'Agregar renglón'));
      pintar();
    }
  } else {
    monto = h('input', { inputmode: 'decimal', value: String(g.monto), autocomplete: 'off', 'data-foco': true });
    tipo = h('select', {}, PERSONA.map((t) => h('option', { value: t, selected: t === g.tipo }, TIPOS[t])));
    persona = h('select', {}, todo.personas.filter((p) => !p.archivada || p.id === g.personaId).map((p) => h('option', { value: p.id, selected: p.id === g.personaId }, p.nombre)));
  }
  const guardar = h('button', { class: 'btn', type: 'submit' }, 'Guardar cambios');
  const v = hoja('Corregir', h('form', { class: 'formulario', novalidate: true, onsubmit: enviar },
    monto ? h('label', {}, 'Monto', monto) : null, que ? h('label', {}, '¿Qué fue?', que) : null, lista ? h('div', {}, h('span', { class: 'rot' }, 'Renglones'), lista) : null,
    persona ? h('label', {}, '¿A quién?', persona) : null, tipo ? h('label', {}, 'Tipo', tipo) : null,
    h('label', {}, 'Partida', partida.nodo), h('label', {}, 'Fecha', fecha), prov ? h('label', {}, 'Proveedor', prov) : null, folio ? h('label', {}, 'Folio', folio) : null,
    caja ? h('label', {}, 'Salió de', caja) : null, pagado ? h('label', { class: 'palomita' }, pagado, 'Ya está pagado') : null, h('label', {}, 'Notas', notas), error, guardar));

  async function enviar(e) {
    e.preventDefault(); error.textContent = '';
    const c = {}, p = partida.leer();
    if (p && !(p.conceptoId && mismas && p.conceptoId === g.conceptoId)) Object.assign(c, p.conceptoId ? { concepto_id: p.conceptoId } : { concepto_nuevo: p.conceptoNuevo });
    if (fecha.value !== g.fecha) { if (!fecha.value || fecha.value > hoy()) { error.textContent = 'Revisa la fecha.'; return; } c.fecha = fecha.value; }
    if (notas.value.trim() !== (g.notas || '')) c.notas = notas.value.trim();
    if (caja && caja.value && caja.value !== g.cajaId) c.caja_id = caja.value;
    if (monto) { const m = leerDinero(monto.value); if (!(m > 0)) { error.textContent = 'Escribe el monto.'; return; } if (m !== (que ? renglones[0].monto : g.monto)) c.monto = m; }
    if (que) { if (!que.value.trim()) { error.textContent = 'Escribe qué fue.'; return; } if (que.value.trim() !== renglones[0].texto) c.concepto = que.value.trim(); }
    if (lista) {
      if (renglones.some((r) => !r.texto.trim() || !(r.monto > 0))) { error.textContent = 'A cada renglón le falta qué fue o el monto.'; return; }
      const antes = partes.flatMap((x) => x.renglones);
      if (renglones.length !== antes.length || renglones.some((r, i) => r.id !== antes[i].id || r.texto !== antes[i].texto || r.monto !== antes[i].monto)) c.renglones = renglones.map((r) => ({ id: r.id || undefined, texto: r.texto.trim(), cantidad: r.cantidad || 1, monto: r.monto }));
    }
    if (prov && prov.value.trim() !== (g.quien || '')) c.proveedor = prov.value.trim();
    if (folio && folio.value.trim() !== (g.folio || '')) c.folio = folio.value.trim();
    if (pagado && pagado.checked !== (partes.reduce((s, x) => s + x.debe, 0) <= 0)) c.pagado = pagado.checked;
    if (tipo && tipo.value !== g.tipo) c.tipo = tipo.value;
    if (persona && persona.value !== g.personaId) c.trabajador_id = persona.value;
    if (!Object.keys(c).length) { await v.cerrar(); return; }
    guardar.disabled = true;
    try {
      const r = await corregirGasto(g, c, { persona: c.trabajador_id ? todo.personas.find((x) => x.id === c.trabajador_id) : null });
      await v.cerrar(); guardado(r.listo, 'Corregido'); if (alTerminar) alTerminar();
    } catch (x) { error.textContent = mensaje(x); guardar.disabled = false; }
  }
}

export async function cancelar(g, alTerminar) {
  const r = await preguntar('Cancelar ' + g.que, `${pesos(g.monto)}. Deja de contar en los gastos, pero queda en el historial.`, 'Sí, cancelarlo', { campo: 'Motivo (opcional)' });
  if (!r) return;
  try { guardado(await cancelarGasto(g, r.texto), 'Cancelado'); if (alTerminar) alTerminar(); } catch (e) { avisar(mensaje(e)); }
}
export async function pagar(g, alTerminar) {
  const todo = almacen.ver(), d = todo.obras.find((x) => x.obra.id === g.obraId), debe = centavos(deLaCompra(d, g).reduce((s, x) => s + x.debe, 0));
  if (!(await preguntar('Marcar pagado', `Se registra el pago de ${pesos(debe)} de ${g.que}.`, 'Sí, ya lo pagué'))) return;
  try { guardado(await pagarCompra({ ...g, debe }), 'Pagado'); if (alTerminar) alTerminar(); } catch (e) { avisar(mensaje(e)); }
}
