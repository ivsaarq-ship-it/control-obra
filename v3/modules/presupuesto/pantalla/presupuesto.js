// Presupuesto de la obra: subir el Excel o editar en pantalla (capítulos = partidas). Se guarda como versión nueva; nada se pierde.
import { h, icono, hoja, preguntar, avisar } from '../../../ui/piezas.js';
import { pesos, leerDinero, centavos } from '../../../core/formato.js';
import { mensaje } from '../../../core/base.js';
import { almacen } from '../../../core/almacen.js';
import { leerExcel } from '../../../core/excel.js';
import { guardado } from '../../../ui/carga.js';
import { leerPresupuesto } from '../reglas/leerExcel.js';
import { guardarPresupuesto, capitulosDe } from '../esquema/presupuesto.js';
const importe = (p) => centavos(p.cantidad * p.pu), totalDe = (caps) => centavos(caps.reduce((s, c) => s + c.partidas.reduce((a, p) => a + importe(p), 0), 0));

export function abrirPresupuesto(obraId) {
  const d = (almacen.ver() || { obras: [] }).obras.find((x) => x.obra.id === obraId); if (!d) return avisar('Abre la app una vez con señal.');
  let caps = capitulosDe(d), cambios = false, origen = caps.length ? null : 'nuevo';
  const antes = totalDe(caps), aviso = h('p', { class: 'nota', role: 'status' }), error = h('p', { class: 'error', role: 'alert' }), total = h('b', { class: 'cifra media' }), zona = h('div', { class: 'pres' });
  const archivo = h('input', { type: 'file', accept: '.xlsx,.csv', class: 'oculto', onchange: async () => {
    const f = archivo.files[0]; archivo.value = ''; if (!f) return; error.textContent = ''; aviso.textContent = 'Leyendo el Excel…';
    try {
      const r = leerPresupuesto(await leerExcel(f)); if (!r) throw new Error('No encontré los encabezados DESCRIPCIÓN, U, VOLUMEN, P. U. y TOTAL en el Excel.');
      if (caps.length && !(await preguntar('Reemplazar con el Excel', `El Excel trae ${r.capitulos.length} partidas por ${pesos(r.total)}. Reemplaza lo que ves (el presupuesto anterior queda guardado en el historial).`, 'Sí, usar el Excel'))) { aviso.textContent = ''; return; }
      caps = r.capitulos.map((c) => ({ nombre: c.nombre, conceptoId: null, partidas: c.partidas })); cambios = true; origen = f.name;
      aviso.textContent = `Del Excel: ${r.capitulos.length} partidas, ${r.capitulos.reduce((s, c) => s + c.partidas.length, 0)} conceptos, ${pesos(r.total)} antes de IVA.${r.avisos.length ? ' ' + r.avisos.join(' ') : ''} Revisa y guarda.`;
      pintar();
    } catch (e) { aviso.textContent = ''; error.textContent = mensaje(e); }
  } });
  const subir = h('label', { class: 'btn claro' }, icono('hoja'), caps.length ? 'Reemplazar con un Excel' : 'Subir Excel', archivo);
  const guardar = h('button', { class: 'btn', type: 'button', onclick: enviar }, 'Guardar presupuesto');
  const v = hoja('Presupuesto · ' + d.obra.nombre, [subir, aviso, h('div', { class: 'cuenta' }, h('span', {}, 'Total antes de IVA'), total), h('p', { class: 'nota' }, 'Cada concepto: descripción; abajo unidad, cantidad y precio unitario.'), zona, error, guardar], { lateral: true });

  function numero(p, campo, etiqueta) { return h('input', { inputmode: 'decimal', value: String(p[campo] ?? ''), 'aria-label': etiqueta, oninput: (e) => { p[campo] = leerDinero(e.target.value) ?? 0; cambios = true; fila(); } }); }
  function fila() { total.textContent = pesos(totalDe(caps)); zona.querySelectorAll('[data-imp]').forEach((x) => { const [i, j] = x.dataset.imp.split('.').map(Number); x.textContent = pesos(importe(caps[i].partidas[j])); }); zona.querySelectorAll('[data-sub]').forEach((x) => { x.textContent = pesos(caps[+x.dataset.sub].partidas.reduce((s, p) => s + importe(p), 0)); }); }
  function pintar() {
    zona.replaceChildren(...caps.map((c, i) => h('section', { class: 'pres-cap' },
      h('div', { class: 'pres-t' }, h('input', { value: c.nombre, 'aria-label': 'Nombre de la partida', class: 'pres-n', oninput: (e) => { c.nombre = e.target.value; cambios = true; } }), h('b', { 'data-sub': i }),
        h('button', { class: 'redondo', type: 'button', 'aria-label': 'Quitar partida ' + c.nombre, onclick: async () => { if (await preguntar('Quitar ' + c.nombre, 'Se quita del presupuesto nuevo con sus conceptos. Sus gastos no se borran.', 'Sí, quitar')) { caps.splice(i, 1); cambios = true; pintar(); } } }, '×')),
      c.partidas.map((p, j) => h('div', { class: 'pres-r' },
        h('input', { value: p.texto, 'aria-label': 'Concepto', class: 'pres-x', oninput: (e) => { p.texto = e.target.value; cambios = true; } }),
        h('input', { value: p.unidad || '', 'aria-label': 'Unidad', class: 'pres-u', placeholder: 'Unidad', oninput: (e) => { p.unidad = e.target.value; cambios = true; } }),
        numero(p, 'cantidad', 'Cantidad'), numero(p, 'pu', 'Precio unitario'), h('b', { 'data-imp': `${i}.${j}` }),
        h('button', { class: 'redondo', type: 'button', 'aria-label': 'Quitar concepto', onclick: () => { c.partidas.splice(j, 1); cambios = true; pintar(); } }, '×'))),
      h('button', { class: 'btn claro chico', type: 'button', onclick: () => { c.partidas.push({ clave: null, texto: '', unidad: '', cantidad: 1, pu: 0 }); cambios = true; pintar(); zona.querySelectorAll('.pres-x')[zona.querySelectorAll('.pres-x').length - 1]?.focus(); } }, '+ Concepto'))),
      h('button', { class: 'btn claro', type: 'button', onclick: () => { caps.push({ nombre: 'Partida nueva', conceptoId: null, partidas: [{ clave: null, texto: '', unidad: '', cantidad: 1, pu: 0 }] }); cambios = true; pintar(); } }, '+ Partida'));
    if (!caps.length) zona.prepend(h('p', { class: 'vacio' }, 'Sube tu Excel o agrega partidas a mano.'));
    fila();
  }
  async function enviar() {
    error.textContent = '';
    const limpio = caps.map((c) => ({ ...c, partidas: c.partidas.filter((p) => p.texto.trim() || p.pu) })).filter((c) => c.partidas.length);
    if (!limpio.length) { error.textContent = 'El presupuesto no tiene conceptos.'; return; }
    if (limpio.some((c) => !c.nombre.trim())) { error.textContent = 'A una partida le falta el nombre.'; return; }
    if (limpio.some((c) => c.partidas.some((p) => !p.texto.trim()))) { error.textContent = 'A un concepto le falta la descripción.'; return; }
    if (!cambios) { await v.cerrar(); return; }
    const nuevo = totalDe(limpio);
    if (antes && !(await preguntar('Guardar presupuesto', `Pasa de ${pesos(antes)} a ${pesos(nuevo)}. El anterior queda en el historial.`, 'Sí, guardar'))) return;
    guardar.disabled = true;
    try { const listo = await guardarPresupuesto(d, limpio, origen && origen !== 'nuevo' ? origen.replace(/\.(xlsx|csv)$/i, '') : null); await v.cerrar(); guardado(listo, 'Presupuesto guardado'); }
    catch (e) { error.textContent = mensaje(e); guardar.disabled = false; }
  }
  pintar();
}
