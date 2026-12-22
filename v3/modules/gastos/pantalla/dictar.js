// Dictar o escribir varias cosas de corrido: «Esto entendí», se corrige lo que haga falta y se guarda todo junto.
import { h, icono, hoja, avisar } from '../../../ui/piezas.js';
import { pesos, hoy, leerDinero, fecha as verFecha } from '../../../core/formato.js';
import { mensaje } from '../../../core/base.js';
import { almacen } from '../../../core/almacen.js';
import { obraAbierta } from '../../../core/empresa.js';
import { refrescar } from '../../../ui/carga.js';
import { registrarGasto } from '../esquema/captura.js';
import { ponerAsistencia } from '../../raya/esquema/raya.js';
import { guardarAvance } from '../../tablero/esquema/tablero.js';
import { entender } from '../reglas/dictado.js';
import { opcionesPartida, sugerirPartida } from '../reglas/sugerencias.js';
import { elegirPartida } from './elegirPartida.js';
import { opciones, obrasDe } from './registrar.js';
const NOMBRES = { gasto: 'Gasto', raya: 'Raya', anticipo: 'Anticipo', abono: 'Abono', finiquito: 'Finiquito', asistencia: 'Asistencia', avance: 'Avance', duda: 'No entendí' };
const DINERO = ['gasto', 'raya', 'anticipo', 'abono', 'finiquito'], VALOR = [[1, 'Día completo'], [0.5, 'Medio día'], [0, 'Faltó']];
const Voz = window.SpeechRecognition || window.webkitSpeechRecognition;

export function contexto(todo, d) {
  return { hoy: hoy(), partidas: opcionesPartida(d).filter((x) => x.id).map((x) => ({ id: x.id, nombre: x.nombre })), personas: todo.personas.filter((p) => !p.archivada),
    tratos: todo.tratos.filter((t) => t.obraId === d.obra.id), proveedores: todo.proveedores, cajas: todo.cajas, sugerir: (t) => sugerirPartida(d.gastos, t) };
}

export function abrirDictado({ obraId, texto: inicial = '' } = {}) {
  const todo = almacen.ver();
  if (!todo || !todo.obras.length) return avisar('Abre la app una vez con señal para traer tus obras.');
  const obraDe = (id) => todo.obras.find((x) => x.obra.id === id);
  let d = obraDe(obraId) || obraDe(obraAbierta.leer()) || todo.obras[0], tarjetas = [], oyendo = null;
  const texto = h('textarea', { id: 'dictado', rows: 4, 'data-foco': true, placeholder: 'Ej.: cemento 1250 en estructura, Tomás 500 de raya, medio día de Quique, estructura al 40%' }, inicial);
  const zona = h('div', { class: 'entendi' }), error = h('p', { class: 'error', role: 'alert' }), guardarB = h('button', { class: 'btn', type: 'button', hidden: true, onclick: guardarTodo }, 'Guardar todo');
  const revisar = () => { error.textContent = ''; pintar(entender(texto.value, contexto(todo, d))); };
  const mic = Voz ? h('button', { class: 'btn claro', type: 'button', onclick: escuchar }, icono('micro'), 'Dictar') : null;
  const v = hoja('Dictar varias cosas', [todo.obras.length > 1 ? opciones(obrasDe(todo), d.obra.id, (id) => { d = obraDe(id); if (tarjetas.length) revisar(); }, 'Obra') : null,
    h('label', {}, 'Dime qué pasó', texto), h('div', { class: 'botones' }, mic, h('button', { class: 'btn', type: 'button', onclick: revisar }, 'Revisar')), zona, error, guardarB], { alCerrar: () => { if (oyendo) oyendo.abort(); } });
  if (inicial) revisar();

  function escuchar() {
    if (oyendo) { oyendo.stop(); return; }
    const r = oyendo = new Voz(); r.lang = 'es-MX'; r.continuous = true; r.interimResults = false;
    mic.classList.add('oyendo'); mic.lastChild.textContent = 'Escuchando… toca para terminar';
    r.onresult = (e) => { for (let i = e.resultIndex; i < e.results.length; i++) if (e.results[i].isFinal) texto.value = (texto.value.trim() + ', ' + e.results[i][0].transcript.trim()).replace(/^,\s*/, ''); };
    r.onerror = (e) => { if (e.error === 'not-allowed') error.textContent = 'El celular no dio permiso de usar el micrófono. Puedes escribirlo o usar el micrófono del teclado.'; };
    r.onend = () => { oyendo = null; mic.classList.remove('oyendo'); mic.lastChild.textContent = 'Dictar'; if (texto.value.trim()) revisar(); };
    try { r.start(); } catch (e) { r.onend(); }
  }

  function pintar(items) {
    tarjetas = items.map((it) => tarjeta({ ...it }));
    zona.replaceChildren(items.length ? h('h3', {}, 'Esto entendí') : h('p', { class: 'vacio' }, 'No encontré nada que guardar. Prueba: «cemento 1250 en estructura».'), ...tarjetas.map((t) => t.nodo));
    guardarB.hidden = !items.length; resumen();
  }
  const resumen = () => { const s = tarjetas.filter((t) => t.incluir.checked && t.dinero()).reduce((a, t) => a + (t.dinero() || 0), 0), n = tarjetas.filter((t) => t.incluir.checked).length; guardarB.textContent = n ? `Guardar ${n === 1 ? 'esto' : 'estas ' + n}${s ? ' · ' + pesos(s) : ''}` : 'Nada marcado'; guardarB.disabled = !n; };

  // Una tarjeta por cosa entendida; se puede corregir todo antes de guardar.
  function tarjeta(it) {
    const otra = it.tipo === 'asistencia' && it.persona && todo.asistencias.find((a) => a.personaId === it.persona.id && a.fecha === it.fecha && a.obraId !== d.obra.id);
    const incluir = h('input', { type: 'checkbox', checked: it.tipo !== 'duda' && !otra, onchange: () => resumen(), 'aria-label': 'Guardar esto' }), cuerpo = h('div', { class: 'item-c' }), aviso = h('p', { class: 'error' });
    const nodo = h('article', { class: 'item' }, h('label', { class: 'palomita' }, incluir, h('b', {}, NOMBRES[it.tipo])), cuerpo, aviso);
    let leer = () => null, dinero = () => null;
    const poner = (...xs) => cuerpo.replaceChildren(...xs.filter(Boolean));
    const fecha = h('input', { type: 'date', value: it.fecha, max: hoy(), 'aria-label': 'Fecha' });
    const armar = () => {
      if (DINERO.includes(it.tipo)) {
        const tipo = h('select', { 'aria-label': 'Tipo', onchange: () => { it.tipo = tipo.value; if (it.tipo !== 'gasto' && !it.persona) it.persona = { id: null, nombre: it.texto }; armar(); } }, DINERO.map((x) => h('option', { value: x, selected: x === it.tipo }, NOMBRES[x])));
        const monto = h('input', { inputmode: 'decimal', value: it.monto ?? '', placeholder: '$0.00', 'aria-label': 'Monto', oninput: () => { it.monto = leerDinero(monto.value); resumen(); } });
        const que = h('input', { value: it.texto, 'aria-label': it.tipo === 'gasto' ? 'Qué fue' : 'A quién', oninput: () => { it.texto = que.value; } });
        const quien = it.tipo === 'gasto' ? null : h('select', { 'aria-label': 'A quién', onchange: () => { const p = todo.personas.find((x) => x.id === quien.value); it.persona = p ? { id: p.id, nombre: p.nombre } : { id: null, nombre: it.texto }; armar(); } },
          it.persona && !it.persona.id ? h('option', { value: '' }, 'Nueva: ' + it.persona.nombre) : null, todo.personas.filter((p) => !p.archivada).map((p) => h('option', { value: p.id, selected: it.persona && p.id === it.persona.id }, p.nombre)));
        const partida = elegirPartida(d, { valor: it.conceptoId });
        poner(h('div', { class: 'dos-c' }, tipo, monto), it.tipo === 'gasto' ? que : quien, partida.nodo, fecha, it.proveedor ? h('small', { class: 'nota' }, it.proveedor) : null);
        dinero = () => it.monto;
        leer = () => {
          if (!(it.monto > 0)) return 'Falta el monto.';
          const base = { obraId: d.obra.id, tipo: it.tipo, monto: it.monto, fecha: fecha.value || hoy(), ...(partida.leer() || {}), cajaId: it.cajaId, notas: it.notas || null };
          if (it.tipo === 'gasto') { if (!it.texto.trim()) return 'Falta qué fue.'; return () => registrarGasto({ ...base, concepto: it.texto.trim(), proveedor: it.proveedor, pagado: it.pagado !== false, metodo: it.metodo }); }
          if (!it.persona || !it.persona.nombre) return 'Falta a quién.';
          return () => registrarGasto({ ...base, persona: it.persona });
        };
      } else if (it.tipo === 'asistencia') {
        const valor = h('select', { 'aria-label': 'Asistencia' }, VALOR.map(([x, t]) => h('option', { value: x, selected: x === it.valor }, t)));
        poner(h('b', {}, it.persona.nombre), valor, fecha, otra ? h('p', { class: 'motivo amarillo' }, 'Ese día ya está anotado en otra obra.') : null);
        leer = () => { const ya = todo.asistencias.find((a) => a.personaId === it.persona.id && a.fecha === fecha.value); return () => ponerAsistencia({ empresaId: d.obra.empresaId, obraId: d.obra.id, persona: it.persona, fecha: fecha.value, valor: Number(valor.value), extra: ya ? ya.extra : 0 }); };
      } else if (it.tipo === 'avance') {
        const partida = elegirPartida(d, { valor: it.conceptoId }), av = h('input', { inputmode: 'numeric', value: it.avance, 'aria-label': 'Avance en %' });
        poner(partida.nodo, h('label', { class: 'en-linea' }, av, '%'));
        leer = () => {
          const p = partida.leer(), n = Number(av.value); if (!p || !p.conceptoId) return 'Elige la partida.'; if (!(n >= 0 && n <= 100)) return 'El avance va de 0 a 100.';
          const c = d.conceptos.find((x) => x.id === p.conceptoId); return () => guardarAvance({ empresaId: d.obra.empresaId, obraId: d.obra.id, concepto: { id: c.id, nombre: c.nombre }, avance: n });
        };
      } else {
        poner(h('p', {}, '«' + it.texto + '»'), h('button', { class: 'btn claro chico', type: 'button', onclick: () => { it.tipo = 'gasto'; incluir.checked = true; nodo.querySelector('b').textContent = 'Gasto'; armar(); resumen(); } }, 'Es un gasto'));
        leer = () => 'Toca «Es un gasto» o quítale la palomita.';
      }
    };
    armar();
    return { nodo, incluir, aviso, dinero: () => dinero(), leer: () => leer() };
  }

  async function guardarTodo() {
    error.textContent = ''; let bien = 0, enCelular = false, mal = 0;
    const marcadas = tarjetas.filter((t) => t.incluir.checked), hacer = marcadas.map((t) => { t.aviso.textContent = ''; return t.leer(); });
    const falta = marcadas.filter((t, i) => typeof hacer[i] === 'string'); falta.forEach((t) => { t.aviso.textContent = hacer[marcadas.indexOf(t)]; });
    if (falta.length) { error.textContent = 'Revisa lo marcado en rojo.'; return; }
    guardarB.disabled = true;
    for (const [i, t] of marcadas.entries()) {
      try { const r = await hacer[i](); const listo = typeof r === 'object' && r ? r.listo : r; if (!listo) enCelular = true; bien++; t.nodo.remove(); tarjetas = tarjetas.filter((x) => x !== t); }
      catch (e) { mal++; t.aviso.textContent = mensaje(e); }
    }
    refrescar();
    if (!mal) { await v.cerrar(); avisar(enCelular ? `${bien} guardados en tu celular. Se suben solos con señal.` : bien === 1 ? 'Guardado' : `${bien} guardados`); return; }
    error.textContent = `Se guardaron ${bien}. ${mal === 1 ? 'Uno no se pudo' : mal + ' no se pudieron'}: revisa el aviso en rojo.`; resumen();
  }
}
