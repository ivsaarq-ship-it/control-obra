// Raya de la semana de una obra: tocar un día cambia ✓ → ½ → ✗ → vacío; abajo, lo que se debe y pagar con un toque. Luego, los tratos a destajo.
import { h, icono, hoja, preguntar, avisar } from '../../../ui/piezas.js';
import { pesos, hoy, masDias, leerDinero, fecha as verFecha, sumar } from '../../../core/formato.js';
import { mensaje } from '../../../core/base.js';
import { almacen } from '../../../core/almacen.js';
import { refrescar, guardado } from '../../../ui/carga.js';
import { registrarGasto } from '../../gastos/esquema/captura.js';
import { abrirRegistrar } from '../../gastos/pantalla/registrar.js';
import { ponerAsistencia, crearPersona, cambiarTrato } from '../esquema/raya.js';
import { raya, semanaDe, diasDe, faltaTrato } from '../reglas/semana.js';
const LETRA = ['D', 'L', 'M', 'M', 'J', 'V', 'S'], MARCA = { 1: '✓', 0.5: '½', 0: '✗' }, SIGUE = { null: 1, 1: 0.5, 0.5: 0, 0: null };

export function abrirRaya(obraId) {
  let lunes = semanaDe(hoy()), ocupado = false;
  const datos = () => { const t = almacen.ver(); return { todo: t, d: t && t.obras.find((x) => x.obra.id === obraId) }; };
  const error = h('p', { class: 'error', role: 'alert' });
  const { d: d0 } = datos(); if (!d0) return avisar('Abre la app una vez con señal.');
  const v = hoja('Raya · ' + d0.obra.nombre, contenido(), { lateral: true, alCerrar: refrescar });
  const otraVez = () => { if (v.abierta()) v.cambiar(contenido()); };

  async function hacer(fn) {
    if (ocupado) return; ocupado = true; error.textContent = '';
    try { const r = await fn(); if (r !== undefined) guardado(r === true || (r && r.listo), 'Guardado'); } catch (e) { error.textContent = mensaje(e); } finally { ocupado = false; otraVez(); }
  }
  function contenido() {
    const { todo, d } = datos(), filas = raya({ ...todo, gastos: d.gastos, obraId, lunes }), dias = diasDe(lunes), esta = lunes === semanaDe(hoy());
    const debe = sumar(filas.filter((f) => f.debe > 0), 'debe'), fechaPago = esta ? hoy() : masDias(lunes, 5);
    const marcar = (f, dia) => () => { // en segundo plano: se ve al instante y se sube solo
      const a = f.dia[dia], valor = SIGUE[a ? a.valor : null];
      ponerAsistencia({ empresaId: d.obra.empresaId, obraId, persona: f.persona, fecha: dia, valor, extra: a ? a.extra : 0 }, { segundoPlano: true }).then(otraVez, (e) => { error.textContent = mensaje(e); });
      setTimeout(otraVez);
    };
    const pagar = (f) => hacer(async () => {
      if (!(await preguntar('Pagar raya', `${f.persona.nombre}: ${pesos(f.debe)} de la semana del ${verFecha(lunes)}.`, 'Sí, ya le pagué'))) return;
      return (await registrarGasto({ obraId, tipo: 'raya', monto: f.debe, fecha: fechaPago, persona: { id: f.persona.id, nombre: f.persona.nombre }, notas: esta ? null : 'Raya de la semana del ' + verFecha(lunes) })).listo;
    });
    const pagarTodo = () => hacer(async () => {
      const deben = filas.filter((f) => f.debe > 0);
      if (!(await preguntar('Pagar toda la raya', deben.map((f) => `${f.persona.nombre} ${pesos(f.debe)}`).join(' · ') + ` = ${pesos(debe)}`, 'Sí, ya les pagué'))) return;
      let listo = true; for (const f of deben) listo = (await registrarGasto({ obraId, tipo: 'raya', monto: f.debe, fecha: fechaPago, persona: { id: f.persona.id, nombre: f.persona.nombre } })).listo && listo;
      return listo;
    });
    const extra = (f) => hacer(async () => {
      const r = await preguntar('Extra de ' + f.persona.nombre, 'Pesos de más (horas extra, comida…) para hoy. Se suman a lo que se le debe.', 'Agregar', { campo: '$0.00' });
      const m = r && leerDinero(r.texto); if (!r) return; if (!(m > 0)) throw new Error('Escribe cuánto.');
      const dia = esta ? hoy() : masDias(lunes, 5), a = f.dia[dia];
      return ponerAsistencia({ empresaId: d.obra.empresaId, obraId, persona: f.persona, fecha: dia, valor: a ? a.valor : 1, extra: (a ? a.extra : 0) + m });
    });
    const tratos = todo.tratos.filter((t) => t.obraId === obraId && t.destajo);
    return [
      h('div', { class: 'semana-n' }, h('button', { class: 'redondo', type: 'button', 'aria-label': 'Semana anterior', onclick: () => { lunes = masDias(lunes, -7); otraVez(); } }, '‹'),
        h('b', {}, `${esta ? 'Esta semana' : 'Semana'} · ${verFecha(lunes)} al ${verFecha(masDias(lunes, 5))}`),
        h('button', { class: 'redondo', type: 'button', 'aria-label': 'Semana siguiente', disabled: esta, onclick: () => { lunes = masDias(lunes, 7); otraVez(); } }, '›')),
      error,
      filas.length ? h('div', { class: 'raya' }, filas.map((f) => h('article', { class: 'raya-f' },
        h('div', { class: 'raya-n' }, h('b', {}, f.persona.nombre), h('small', {}, f.persona.sueldo != null ? pesos(f.persona.sueldo) + ' por día' : 'Sin sueldo por día')),
        h('div', { class: 'dias' }, dias.map((dia) => {
          const a = f.dia[dia], otra = f.otra[dia], futuro = dia > hoy();
          return h('button', { type: 'button', class: 'dia-b' + (a ? ' v' + String(a.valor).replace('.', '') : ''), disabled: !!otra || futuro, onclick: marcar(f, dia),
            'aria-label': `${f.persona.nombre}, ${verFecha(dia)}: ${otra ? 'en otra obra' : a ? { 1: 'día completo', 0.5: 'medio día', 0: 'faltó' }[a.valor] : 'sin marcar'}` },
            h('small', {}, LETRA[new Date(dia + 'T12:00:00').getDay()] + ' ' + Number(dia.slice(8))), h('b', {}, otra ? 'otra' : a ? MARCA[a.valor] : ''), a && a.extra ? h('i', {}, '+$') : null);
        })),
        h('div', { class: 'raya-s' }, h('span', {}, `${f.jornadas} días · ganó ${pesos(f.ganado)} · le diste ${pesos(f.pagado)}`),
          h('div', { class: 'botones' }, h('button', { class: 'btn claro chico', type: 'button', onclick: () => extra(f) }, '+ Extra'),
            f.debe > 0 ? h('button', { class: 'btn chico', type: 'button', onclick: () => pagar(f) }, 'Pagar ' + pesos(f.debe)) : h('span', { class: f.debe < 0 ? 'motivo amarillo' : 'bien' }, f.debe < 0 ? 'Adelantado ' + pesos(-f.debe) : f.ganado ? 'Pagado' : ''))))))
        : h('p', { class: 'vacio' }, 'Nadie cobra por día todavía. Agrega a alguien.'),
      debe > 0 ? h('button', { class: 'btn', type: 'button', onclick: pagarTodo }, 'Pagar toda la raya · ' + pesos(debe)) : null,
      h('button', { class: 'btn claro', type: 'button', onclick: () => nuevaPersona(d.obra.empresaId, otraVez) }, icono('persona'), 'Agregar persona'),
      h('section', {}, h('h3', {}, 'Tratos a destajo'),
        tratos.length ? tratos.map((t) => h('article', { class: 'tarjeta trato' },
          h('div', { class: 'obra-n' }, h('b', {}, t.nombre), h('span', { class: 'pastilla ' + (t.cerrado ? 'verde' : 'amarillo') }, t.cerrado ? 'Finiquitado' : 'Abierto')),
          h('div', { class: 'tres' }, h('div', { class: 'dato' }, h('span', {}, 'Trato'), h('b', {}, t.monto ? pesos(t.monto) : '—')), h('div', { class: 'dato' }, h('span', {}, 'Le has dado'), h('b', {}, pesos(t.pagado))), h('div', { class: 'dato' }, h('span', {}, 'Queda'), h('b', { class: faltaTrato(t) < 0 ? 'rojo' : null }, t.monto ? pesos(faltaTrato(t)) : '—'))),
          t.cerrado ? null : h('div', { class: 'botones' },
            h('button', { class: 'btn chico', type: 'button', onclick: () => abrirRegistrar({ obraId, tipo: 'anticipo', personaId: t.personaId }) }, 'Abonar'),
            h('button', { class: 'btn claro chico', type: 'button', onclick: () => abrirRegistrar({ obraId, tipo: 'finiquito', personaId: t.personaId }) }, 'Finiquitar'),
            String(t.id).startsWith('nuevo:') ? null : h('button', { class: 'btn claro chico', type: 'button', onclick: () => hacer(async () => {
              const r = await preguntar('Trato de ' + t.nombre, 'Monto total acordado por el trabajo.', 'Guardar', { campo: t.monto ? String(t.monto) : '$0.00' });
              if (!r) return; const m = leerDinero(r.texto); if (!(m >= 0)) throw new Error('Escribe el monto.'); return cambiarTrato(t, m);
            }) }, 'Cambiar trato')))) : h('p', { class: 'vacio' }, 'Sin tratos en esta obra.'),
        h('button', { class: 'btn claro', type: 'button', onclick: () => abrirRegistrar({ obraId, tipo: 'anticipo' }) }, 'Trato nuevo con anticipo')),
    ];
  }
}

function nuevaPersona(empresaId, alTerminar) {
  const nombre = h('input', { placeholder: 'Nombre', autocomplete: 'off' }), sueldo = h('input', { inputmode: 'decimal', placeholder: 'Sueldo por día', autocomplete: 'off' }), oficio = h('input', { placeholder: 'Oficio (opcional)', autocomplete: 'off' });
  const error = h('p', { class: 'error', role: 'alert' }), b = h('button', { class: 'btn', type: 'submit' }, 'Agregar');
  const v = hoja('Persona nueva', h('form', { class: 'formulario', novalidate: true, onsubmit: async (e) => {
    e.preventDefault(); error.textContent = '';
    const s = leerDinero(sueldo.value); if (!nombre.value.trim()) { error.textContent = 'Escribe el nombre.'; return; } if (!(s > 0)) { error.textContent = 'Escribe cuánto gana por día.'; return; }
    b.disabled = true;
    try { const listo = await crearPersona(empresaId, { nombre: nombre.value.trim(), sueldo: s, oficio: oficio.value.trim() }); await v.cerrar(); guardado(listo, 'Persona agregada'); alTerminar(); }
    catch (x) { error.textContent = mensaje(x); b.disabled = false; }
  } }, h('label', {}, 'Nombre', nombre), h('label', {}, 'Sueldo por día', sueldo), h('label', {}, 'Oficio', oficio), error, b));
}
