// Control de Obra v2 · pantallas. Los totales salen de la base (vistas), nunca se calculan dos veces aquí.
import { leerDictado } from './voz.js';

const sb = window.supabase.createClient('https://idqajsltwhhpfhfbvcfm.supabase.co', 'sb_publishable_5TKGusExaCXy3lBD4C-scg_rTn0rZhA', {
  auth: { experimental: { passkey: true }, persistSession: true, detectSessionInUrl: true },
});

// ───────── Ayudas ─────────
const $app = document.getElementById('app'), $nav = document.getElementById('nav');
function h(tag, attrs, ...hijos) {
  const e = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs || {})) {
    if (v == null || v === false) continue;
    if (k.startsWith('on')) e.addEventListener(k.slice(2), v);
    else if (k === 'value') e.value = v;
    else e.setAttribute(k, v === true ? '' : v);
  }
  for (const x of hijos.flat(Infinity)) if (x != null && x !== false) e.append(x instanceof Node ? x : String(x));
  return e;
}
const n = (x) => Number(x || 0);
const fmt = (x) => '$' + Math.abs(n(x)).toLocaleString('es-MX', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
// Negativo en rojo: pérdida, falta cobrar o lo que pusiste de tu bolsa.
const dinero = (x, cls = '') => h('span', { class: (cls + (n(x) < 0 ? ' neg' : '')).trim() }, (n(x) < 0 ? '−' : '') + fmt(x));
const cant = (x) => n(x).toLocaleString('es-MX', { maximumFractionDigits: 2 });
const hoy = () => new Date().toLocaleDateString('en-CA');
const uuid = () => crypto.randomUUID();
const guardado = {
  get(k) { try { return JSON.parse(localStorage.getItem('co2:' + k)); } catch (e) { return null; } },
  set(k, v) { try { localStorage.setItem('co2:' + k, JSON.stringify(v)); } catch (e) { /* sin almacenamiento */ } },
  quitar(k) { try { localStorage.removeItem('co2:' + k); } catch (e) { /* sin almacenamiento */ } },
};
function mensaje(e) {
  const m = (e && e.message) || String(e);
  if (/failed to fetch|networkerror|network|load failed/i.test(m) || navigator.onLine === false) return 'Sin conexión: no se guardó. Intenta otra vez con señal (no se duplica).';
  if (/row-level security|permission denied|JWT/i.test(m)) return 'No tienes permiso o se cerró tu sesión.';
  return m;
}
async function q(p) { const { data, error } = await p; if (error) throw error; return data; }
function avisar(txt) {
  const a = h('div', { class: 'aviso', style: 'position:fixed;left:16px;right:16px;bottom:80px;z-index:9' }, txt);
  document.body.append(a); setTimeout(() => a.remove(), 3500);
}
function pintar(titulo, sub, ...contenido) {
  document.getElementById('titulo').textContent = titulo;
  document.getElementById('sub').textContent = sub || '';
  $app.replaceChildren(...contenido.flat());
  window.scrollTo(0, 0);
}

// ───────── Estado ─────────
const est = { empresa: null, proyecto: null, proyectos: [], locales: [], cajas: [], vista: 'inicio' };
const nombreLocal = (id) => (est.locales.find((l) => l.id === id) || {}).nombre || 'General';

async function cargarContexto() {
  const empresas = await q(sb.from('empresas').select('id,nombre').is('archivado_en', null).order('creado_en'));
  if (!empresas.length) return false;
  est.empresa = empresas.find((e) => e.id === guardado.get('empresa')) || empresas[0];
  est.proyectos = await q(sb.from('proyectos').select('id,nombre').eq('empresa_id', est.empresa.id).is('archivado_en', null).order('creado_en'));
  if (!est.proyectos.length) return false;
  est.proyecto = est.proyectos.find((p) => p.id === guardado.get('proyecto')) || est.proyectos[0];
  [est.locales, est.cajas] = await Promise.all([
    q(sb.from('locales').select('id,nombre,tipo').eq('proyecto_id', est.proyecto.id).is('archivado_en', null).order('nombre')),
    q(sb.from('cajas').select('id,nombre,tipo').eq('empresa_id', est.empresa.id).is('archivado_en', null).order('creado_en')),
  ]);
  return true;
}

function menu() {
  const op = [['inicio', 'Inicio'], ['compra', 'Compra'], ['materiales', 'Materiales'], ['cajas', 'Cajas']];
  $nav.hidden = false;
  $nav.replaceChildren(...op.map(([v, t]) => h('button', { class: est.vista === v ? 'on' : '', onclick: () => ir(v) }, t)));
}
async function ir(vista) {
  est.vista = vista; menu();
  try { await PANTALLAS[vista](); } catch (e) { pintar('Control de Obra', '', h('p', { class: 'error' }, mensaje(e))); }
}

// ───────── Entrar ─────────
function pantallaEntrar() {
  $nav.hidden = true;
  const correo = h('input', { type: 'email', placeholder: 'tu correo', autocomplete: 'email' }), msg = h('p', { class: 'mu' });
  pintar('Control de Obra', 'Entrar',
    h('div', { class: 'c', style: 'display:grid;gap:10px' },
      sb.auth.signInWithPasskey ? h('button', { class: 'btn', onclick: async () => {
        try { const { error } = await sb.auth.signInWithPasskey(); if (error) throw error; arrancar(); } catch (e) { msg.textContent = mensaje(e); }
      } }, 'Entrar con huella / llave') : null,
      h('label', {}, 'O con un enlace a tu correo', correo),
      h('button', { class: 'btn o2', onclick: async () => {
        try {
          const { error } = await sb.auth.signInWithOtp({ email: correo.value.trim(), options: { shouldCreateUser: false, emailRedirectTo: location.href.split('#')[0] } });
          if (error) throw error; msg.textContent = 'Revisa tu correo y abre el enlace en este mismo celular.';
        } catch (e) { msg.textContent = mensaje(e); }
      } }, 'Mandar enlace'), msg));
}

// ───────── Primera vez: empresa, proyecto, locales ─────────
function pantallaArranque() {
  $nav.hidden = true;
  const emp = h('input', { placeholder: 'Ej. IVSa Proyecto y Construcción', value: est.empresa ? est.empresa.nombre : '' });
  const proy = h('input', { placeholder: 'Ej. Plaza Cerro del Tesoro' });
  const locs = h('input', { placeholder: 'Ej. Local 1, Local 2, Local 3' });
  const msg = h('p', { class: 'error' });
  pintar('Empezar', 'Una sola vez',
    h('div', { class: 'c', style: 'display:grid;gap:10px' },
      est.empresa ? null : h('label', {}, 'Tu empresa', emp),
      h('label', {}, 'Proyecto', proy),
      h('label', {}, 'Locales (separados por coma)', locs),
      h('p', { class: 'mu' }, 'También se crea una "Caja grande" para registrar de dónde sale el dinero.'),
      h('button', { class: 'btn', onclick: async (ev) => {
        ev.target.disabled = true; msg.textContent = '';
        try {
          if (!proy.value.trim()) throw new Error('Escribe el nombre del proyecto.');
          let empresaId = est.empresa && est.empresa.id;
          if (!empresaId) {
            if (!emp.value.trim()) throw new Error('Escribe el nombre de tu empresa.');
            empresaId = uuid(); await q(sb.from('empresas').insert({ id: empresaId, nombre: emp.value.trim() }));
          }
          const proyectoId = uuid();
          await q(sb.from('proyectos').insert({ id: proyectoId, empresa_id: empresaId, nombre: proy.value.trim() }));
          const nombres = locs.value.split(',').map((s) => s.trim()).filter(Boolean);
          if (nombres.length) await q(sb.from('locales').insert(nombres.map((nombre) => ({ empresa_id: empresaId, proyecto_id: proyectoId, nombre }))));
          const cajas = await q(sb.from('cajas').select('id').eq('empresa_id', empresaId).limit(1));
          if (!cajas.length) await q(sb.from('cajas').insert({ empresa_id: empresaId, nombre: 'Caja grande', tipo: 'grande' }));
          guardado.set('empresa', empresaId); guardado.set('proyecto', proyectoId);
          arrancar();
        } catch (e) { msg.textContent = mensaje(e); ev.target.disabled = false; }
      } }, 'Crear'), msg));
}

// ───────── Inicio ─────────
async function pantallaInicio() {
  const [fin, cajas] = await Promise.all([
    q(sb.from('v_proyecto_finanzas').select('*').eq('proyecto_id', est.proyecto.id).maybeSingle()),
    q(sb.from('v_cajas_saldo').select('*').eq('empresa_id', est.empresa.id)),
  ]);
  const f = fin || {};
  const cifra = (t, v, ayuda) => h('div', { class: 'c' }, h('div', { class: 'mu' }, t), h('div', { class: 'grande' }, dinero(v)), ayuda ? h('div', { class: 'mu' }, ayuda) : null);
  const selProy = h('select', { onchange: (e) => {
    if (e.target.value === '+') return pantallaArranque();
    guardado.set('proyecto', e.target.value); arrancar();
  } }, est.proyectos.map((p) => h('option', { value: p.id, selected: p.id === est.proyecto.id }, p.nombre)), h('option', { value: '+' }, '+ Nuevo proyecto'));
  pintar('Inicio', est.empresa.nombre,
    selProy,
    h('button', { class: 'btn', onclick: () => ir('compra') }, '+ Compra / ticket'),
    h('div', { class: 'grid2' },
      cifra('Pagado', f.pagado, 'Dinero que ya salió'),
      cifra('Por pagar', f.por_pagar, 'Negativo = pagaste de más'),
      cifra('Comprometido', f.comprometido, 'Compras y contratos'),
      cifra('Recibido', f.recibido, 'Material o trabajo que llegó')),
    h('div', { class: 'c' },
      h('div', { class: 'row' }, h('span', { class: 'mu' }, 'Presupuesto base'), dinero(f.presupuesto_base, 'b')),
      h('div', { class: 'row' }, h('span', { class: 'mu' }, 'Cambios aprobados'), dinero(f.cambios_aprobados)),
      h('div', { class: 'row' }, h('span', { class: 'mu' }, 'Cambios pendientes (no suman)'), dinero(f.cambios_pendientes)),
      h('div', { class: 'row' }, h('span', { class: 'b' }, 'Presupuesto vigente'), dinero(f.presupuesto_vigente, 'b'))),
    h('div', { class: 'c' }, h('div', { class: 'b' }, 'Cajas'),
      cajas.length ? cajas.map((c) => h('div', { class: 'row' }, h('span', {}, c.nombre), dinero(c.saldo, 'b'))) : h('p', { class: 'mu' }, 'Sin cajas.'),
      h('p', { class: 'mu' }, 'En rojo: lo que pusiste de tu bolsa o falta reponer.')));
}

// ───────── Compra rápida (con voz como borrador) ─────────
const compraNueva = () => ({ id: uuid(), fecha: hoy(), proveedor_nombre: '', precios_incluyen_iva: true, ya_llego: null, pago: null,
  pago_monto: '', pago_metodo: 'efectivo', caja_id: '', comprobante_tipo: '', folio: '',
  lineas: [{ descripcion: '', cantidad: '', unidad: '', precio_unitario: '', es_material: true, local_id: '' }] });

async function pantallaCompra() {
  const f = guardado.get('borrador_compra') || compraNueva();
  if (!f.caja_id && est.cajas[0]) f.caja_id = est.cajas[0].id;
  const proveedores = await q(sb.from('proveedores').select('nombre').eq('empresa_id', est.empresa.id).is('archivado_en', null).order('nombre'));
  const guardar = () => guardado.set('borrador_compra', f);
  const total = () => Math.round(f.lineas.reduce((s, l) => s + n(l.cantidad) * n(l.precio_unitario), 0) * (f.precios_incluyen_iva ? 1 : 1.16) * 100) / 100;
  const caja = h('div', { style: 'display:grid;gap:12px' }), msg = h('p', { class: 'error' }), voz = h('div');

  const opciones = (valor, lista, alElegir) => h('div', { class: 'opciones' }, lista.map(([v, t]) =>
    h('button', { type: 'button', class: valor === v ? 'on' : '', onclick: () => { alElegir(v); guardar(); dibujar(); } }, t)));
  const campo = (et, obj, k, extra = {}) => h('label', {}, et, h('input', Object.assign({ value: obj[k] ?? '', oninput: (e) => { obj[k] = e.target.value; guardar(); totalEl.replaceChildren(dinero(total())); } }, extra)));
  const totalEl = h('span', { class: 'grande' });

  function dibujar() {
    totalEl.replaceChildren(dinero(total()));
    caja.replaceChildren(...[
      voz,
      h('div', { class: 'c', style: 'display:grid;gap:10px' },
        h('div', { class: 'grid2' }, campo('Fecha', f, 'fecha', { type: 'date' }),
          h('label', {}, 'Proveedor', h('input', { list: 'provs', value: f.proveedor_nombre, oninput: (e) => { f.proveedor_nombre = e.target.value; guardar(); } }),
            h('datalist', { id: 'provs' }, proveedores.map((p) => h('option', { value: p.nombre })))))),
      f.lineas.map((l, i) => h('div', { class: 'c', style: 'display:grid;gap:10px' },
        h('div', { class: 'row' }, h('span', { class: 'b' }, `Renglón ${i + 1}`),
          f.lineas.length > 1 ? h('button', { type: 'button', class: 'btn o2 chico', onclick: () => { f.lineas.splice(i, 1); guardar(); dibujar(); } }, 'Quitar') : null),
        campo('Qué compraste', l, 'descripcion', { placeholder: 'Ej. Cemento gris' }),
        h('div', { class: 'grid2' }, campo('Cantidad', l, 'cantidad', { type: 'number', step: 'any', inputmode: 'decimal' }),
          campo('Unidad', l, 'unidad', { placeholder: 'bulto, m3, pza' })),
        h('div', { class: 'grid2' }, campo('Precio unitario (negativo = descuento)', l, 'precio_unitario', { type: 'number', step: 'any', inputmode: 'decimal' }),
          h('label', {}, 'Local', h('select', { onchange: (e) => { l.local_id = e.target.value; guardar(); } },
            h('option', { value: '' }, 'General del proyecto'), est.locales.map((x) => h('option', { value: x.id, selected: x.id === l.local_id }, x.nombre))))),
        h('label', { style: 'display:flex;gap:8px;align-items:center;color:var(--texto)' },
          h('input', { type: 'checkbox', style: 'width:auto', checked: l.es_material, onchange: (e) => { l.es_material = e.target.checked; guardar(); } }),
          'Es material (entra a inventario)'))),
      h('button', { type: 'button', class: 'btn o2', onclick: () => { f.lineas.push({ descripcion: '', cantidad: '', unidad: '', precio_unitario: '', es_material: true, local_id: '' }); guardar(); dibujar(); } }, '+ Otro renglón'),
      h('div', { class: 'c', style: 'display:grid;gap:10px' },
        h('div', { class: 'mu' }, 'Los precios…'), opciones(f.precios_incluyen_iva, [[true, 'Ya incluyen IVA'], [false, 'Son antes de IVA']], (v) => { f.precios_incluyen_iva = v; }),
        h('div', { class: 'row' }, h('span', { class: 'b' }, 'Total'), totalEl)),
      h('div', { class: 'c', style: 'display:grid;gap:10px' },
        h('div', { class: 'mu' }, '¿Ya llegó?'), opciones(f.ya_llego, [[true, 'Sí, completo'], [false, 'Todavía no']], (v) => { f.ya_llego = v; }),
        h('div', { class: 'mu' }, '¿Lo pagaste?'), opciones(f.pago, [['no', 'No'], ['todo', 'Todo'], ['parte', 'Una parte']], (v) => { f.pago = v; }),
        f.pago === 'parte' ? campo('¿Cuánto pagaste? (negativo = te regresaron)', f, 'pago_monto', { type: 'number', step: 'any', inputmode: 'decimal' }) : null,
        f.pago && f.pago !== 'no' ? h('div', { class: 'grid2' },
          h('label', {}, '¿De qué caja?', h('select', { onchange: (e) => { f.caja_id = e.target.value; guardar(); } },
            est.cajas.map((c) => h('option', { value: c.id, selected: c.id === f.caja_id }, c.nombre)))),
          h('label', {}, 'Forma', h('select', { onchange: (e) => { f.pago_metodo = e.target.value; guardar(); } },
            [['efectivo', 'Efectivo'], ['transferencia', 'Transferencia'], ['tarjeta', 'Tarjeta'], ['cheque', 'Cheque'], ['otro', 'Otro']]
              .map(([v, t]) => h('option', { value: v, selected: v === f.pago_metodo }, t))))) : null,
        h('div', { class: 'mu' }, 'Comprobante'), opciones(f.comprobante_tipo, [['', 'Ninguno'], ['ticket', 'Ticket'], ['factura_cfdi', 'Factura'], ['nota', 'Nota']], (v) => { f.comprobante_tipo = v; }),
        f.comprobante_tipo ? campo('Folio', f, 'folio') : null),
      msg,
      h('button', { class: 'btn', onclick: enviar }, 'Guardar compra'),
      h('button', { type: 'button', class: 'btn o2', onclick: () => { guardado.quitar('borrador_compra'); pantallaCompra(); } }, 'Empezar de nuevo')].flat());
  }

  async function enviar(ev) {
    msg.textContent = '';
    const faltas = [];
    f.lineas.forEach((l, i) => {
      if (!String(l.descripcion).trim()) faltas.push(`Renglón ${i + 1}: qué compraste`);
      if (!(n(l.cantidad) > 0)) faltas.push(`Renglón ${i + 1}: cantidad`);
      if (l.precio_unitario === '' || isNaN(Number(l.precio_unitario))) faltas.push(`Renglón ${i + 1}: precio`);
    });
    if (f.ya_llego === null) faltas.push('¿Ya llegó?');
    if (f.pago === null) faltas.push('¿Lo pagaste?');
    if (f.pago === 'parte' && !n(f.pago_monto)) faltas.push('¿Cuánto pagaste?');
    if (f.pago && f.pago !== 'no' && !f.caja_id) faltas.push('¿De qué caja?');
    if (faltas.length) { msg.textContent = 'Falta: ' + faltas.join(' · '); return; }
    ev.target.disabled = true;
    try {
      const t = total();
      await q(sb.rpc('registrar_compra_rapida', { p: {
        id: f.id, proyecto_id: est.proyecto.id, fecha: f.fecha, proveedor_nombre: f.proveedor_nombre.trim(),
        precios_incluyen_iva: f.precios_incluyen_iva, ya_llego: f.ya_llego, folio: f.folio || null,
        pago_monto: f.pago === 'todo' ? t : f.pago === 'parte' ? n(f.pago_monto) : 0,
        pago_metodo: f.pago_metodo, caja_id: f.pago !== 'no' ? f.caja_id : null,
        comprobante_tipo: f.comprobante_tipo || null, comprobante_total: f.comprobante_tipo ? t : null,
        lineas: f.lineas.map((l) => ({ descripcion: l.descripcion.trim(), cantidad: n(l.cantidad), unidad: l.unidad.trim() || null,
          precio_unitario: Number(l.precio_unitario), es_material: l.es_material, local_id: l.local_id || null })),
      } }));
      guardado.quitar('borrador_compra'); avisar('Compra guardada'); ir('inicio');
    } catch (e) { msg.textContent = mensaje(e); ev.target.disabled = false; }
  }

  // Voz: llena el borrador. Nunca guarda.
  const Rec = window.SpeechRecognition || window.webkitSpeechRecognition;
  if (Rec) {
    const boton = h('button', { type: 'button', class: 'mic', title: 'Dictar compra' }, '🎤'), ayuda = h('div', { class: 'mu' }, 'Dicta: “10 bultos de cemento a 250 en Ferretería Centro, pagué mil en efectivo, ya llegó”');
    boton.onclick = () => {
      const r = new Rec(); r.lang = 'es-MX'; r.interimResults = false; boton.classList.add('oyendo');
      r.onresult = (e) => {
        const texto = e.results[0][0].transcript, b = leerDictado(texto);
        if (b.lineas.length) f.lineas = b.lineas.map((l) => Object.assign({ local_id: '' }, l));
        if (b.proveedor_nombre) f.proveedor_nombre = b.proveedor_nombre;
        if (b.ya_llego !== null) f.ya_llego = b.ya_llego;
        if (b.pago) { f.pago = b.pago; if (b.pago_monto != null) f.pago_monto = b.pago_monto; }
        if (b.pago_metodo) f.pago_metodo = b.pago_metodo;
        if (b.comprobante_tipo) f.comprobante_tipo = b.comprobante_tipo;
        guardar();
        voz.replaceChildren(h('div', { class: 'aviso' }, h('div', { class: 'b' }, 'Borrador de voz: revisa antes de guardar.'), h('div', {}, '“' + texto + '”'),
          b.dudas.length ? h('div', {}, 'Por confirmar: ' + b.dudas.join(' · ')) : null));
        dibujar();
      };
      r.onerror = () => { ayuda.textContent = 'No te escuché. Intenta otra vez.'; };
      r.onend = () => boton.classList.remove('oyendo');
      r.start();
    };
    voz.replaceChildren(h('div', { class: 'row' }, ayuda, boton));
  }
  pintar('Compra / ticket', est.proyecto.nombre, caja);
  dibujar();
}

// ───────── Materiales ─────────
async function pantallaMateriales() {
  const [ex, mats] = await Promise.all([
    q(sb.from('v_existencias').select('*').eq('proyecto_id', est.proyecto.id)),
    q(sb.from('materiales').select('id,nombre,unidad').eq('empresa_id', est.empresa.id)),
  ]);
  const mat = Object.fromEntries(mats.map((m) => [m.id, m]));
  const filas = ex.filter((r) => n(r.comprado) || n(r.recibido_neto) || n(r.existencia)).sort((a, b) => (mat[a.material_id] || {}).nombre?.localeCompare((mat[b.material_id] || {}).nombre || '') || 0);
  const detalle = h('div');
  function acciones(r) {
    const m = mat[r.material_id] || {}, cantidad = h('input', { type: 'number', step: 'any', inputmode: 'decimal', placeholder: 'Cantidad' }), msg = h('p', { class: 'error' });
    const destino = h('select', {}, h('option', { value: '' }, 'General del proyecto'), est.locales.filter((l) => l.id !== r.local_id).map((l) => h('option', { value: l.id }, l.nombre)));
    if (!r.local_id) destino.querySelector('option[value=""]').remove();
    const hacer = (fn) => async (ev) => {
      msg.textContent = ''; if (!(n(cantidad.value) > 0)) { msg.textContent = 'Escribe la cantidad.'; return; }
      ev.target.disabled = true;
      try { await fn(n(cantidad.value)); avisar('Guardado'); pantallaMateriales(); } catch (e) { msg.textContent = mensaje(e); ev.target.disabled = false; }
    };
    detalle.replaceChildren(h('div', { class: 'c', style: 'display:grid;gap:10px' },
      h('div', { class: 'b' }, `${m.nombre} · ${nombreLocal(r.local_id)} · quedan ${cant(r.existencia)} ${m.unidad || ''}`),
      cantidad,
      h('button', { class: 'btn', onclick: hacer((c) => q(sb.from('movimientos_inventario').insert({ empresa_id: est.empresa.id, proyecto_id: est.proyecto.id,
        material_id: r.material_id, local_id: r.local_id, tipo: 'consumo', cantidad: c }))) }, 'Usar en obra'),
      h('label', {}, 'Pasar a', destino),
      h('button', { class: 'btn o2', onclick: hacer((c) => q(sb.rpc('registrar_traspaso', { p_proyecto: est.proyecto.id, p_material: r.material_id,
        p_de: r.local_id, p_a: destino.value || null, p_cantidad: c, p_motivo: null }))) }, 'Pasar a otro local'),
      msg));
    detalle.scrollIntoView({ behavior: 'smooth' });
  }
  pintar('Materiales', est.proyecto.nombre,
    filas.length ? h('div', { class: 'c', style: 'overflow-x:auto' }, h('table', {},
      h('thead', {}, h('tr', {}, h('th', {}, 'Material'), h('th', {}, 'Local'), h('th', { class: 'n' }, 'Comprado'), h('th', { class: 'n' }, 'Recibido'), h('th', { class: 'n' }, 'Usado'), h('th', { class: 'n' }, 'Queda'))),
      h('tbody', {}, filas.map((r) => { const m = mat[r.material_id] || {}; return h('tr', { onclick: () => acciones(r), style: 'cursor:pointer' },
        h('td', {}, m.nombre, h('div', { class: 'mu' }, m.unidad)), h('td', {}, nombreLocal(r.local_id)),
        h('td', { class: 'n' }, cant(r.comprado)), h('td', { class: 'n' }, cant(r.recibido_neto)), h('td', { class: 'n' }, cant(n(r.consumido) + n(r.merma))),
        h('td', { class: 'n b' + (n(r.existencia) < 0 ? ' neg' : '') }, cant(r.existencia))); })))) : h('p', { class: 'mu' }, 'Aún no hay materiales. Registra una compra marcada como material.'),
    filas.length ? h('p', { class: 'mu' }, 'Toca un material para usarlo o pasarlo a otro local.') : null,
    detalle);
}

// ───────── Cajas ─────────
async function pantallaCajas() {
  const saldos = await q(sb.from('v_cajas_saldo').select('*').eq('empresa_id', est.empresa.id));
  const msg = h('p', { class: 'error' });
  const selCaja = () => h('select', {}, est.cajas.map((c) => h('option', { value: c.id }, c.nombre)));
  const monto = h('input', { type: 'number', step: 'any', inputmode: 'decimal', placeholder: 'Monto' }), origen = h('input', { placeholder: 'Ej. Capital propio' }), cajaEntra = selCaja();
  const de = selCaja(), a = selCaja(), montoT = h('input', { type: 'number', step: 'any', inputmode: 'decimal', placeholder: 'Monto' });
  if (est.cajas[1]) a.value = est.cajas[1].id;
  const nombre = h('input', { placeholder: 'Ej. Caja chica Juan' }), resp = h('input', { placeholder: 'Quién la maneja' });
  const tipo = h('select', {}, h('option', { value: 'chica' }, 'Caja chica'), h('option', { value: 'grande' }, 'Caja grande'), h('option', { value: 'banco' }, 'Cuenta de banco'));
  const hacer = (fn) => async (ev) => {
    msg.textContent = ''; ev.target.disabled = true;
    try { await fn(); avisar('Guardado'); await cargarContexto(); pantallaCajas(); } catch (e) { msg.textContent = mensaje(e); ev.target.disabled = false; }
  };
  pintar('Cajas', est.empresa.nombre,
    h('div', { class: 'c' }, saldos.map((c) => h('div', { class: 'row', style: 'padding:6px 0' },
      h('span', {}, c.nombre, h('div', { class: 'mu' }, c.tipo === 'chica' ? 'Por comprobar' : c.tipo === 'banco' ? 'Banco' : 'Caja grande')), dinero(c.saldo, 'b'))),
      h('p', { class: 'mu' }, 'En rojo: pusiste de tu bolsa o falta reponer.')),
    h('div', { class: 'c', style: 'display:grid;gap:10px' }, h('div', { class: 'b' }, 'Meter dinero (capital o préstamo)'),
      h('label', {}, 'A qué caja', cajaEntra), monto, origen,
      h('button', { class: 'btn', onclick: hacer(async () => {
        if (!(n(monto.value) > 0)) throw new Error('Escribe el monto.');
        await q(sb.from('movimientos_caja').insert({ empresa_id: est.empresa.id, caja_id: cajaEntra.value, tipo: 'aportacion', monto: n(monto.value), origen: origen.value.trim() || null }));
      }) }, 'Meter dinero')),
    est.cajas.length > 1 ? h('div', { class: 'c', style: 'display:grid;gap:10px' }, h('div', { class: 'b' }, 'Pasar entre cajas (no es gasto)'),
      h('div', { class: 'grid2' }, h('label', {}, 'De', de), h('label', {}, 'A', a)), montoT,
      h('button', { class: 'btn o2', onclick: hacer(async () => {
        if (!(n(montoT.value) > 0)) throw new Error('Escribe el monto.');
        await q(sb.rpc('registrar_transferencia', { p_de: de.value, p_a: a.value, p_monto: n(montoT.value), p_notas: null, p_id: uuid() }));
      }) }, 'Pasar')) : null,
    h('div', { class: 'c', style: 'display:grid;gap:10px' }, h('div', { class: 'b' }, 'Nueva caja'), nombre, tipo, resp,
      h('button', { class: 'btn o2', onclick: hacer(async () => {
        if (!nombre.value.trim()) throw new Error('Escribe el nombre.');
        await q(sb.from('cajas').insert({ empresa_id: est.empresa.id, nombre: nombre.value.trim(), tipo: tipo.value, responsable: resp.value.trim() || null }));
      }) }, 'Crear caja')),
    msg);
}

const PANTALLAS = { inicio: pantallaInicio, compra: pantallaCompra, materiales: pantallaMateriales, cajas: pantallaCajas };

async function arrancar() {
  try {
    const { data } = await sb.auth.getSession();
    if (!data.session) return pantallaEntrar();
    if (!(await cargarContexto())) return pantallaArranque();
    ir(est.vista || 'inicio');
  } catch (e) { pintar('Control de Obra', '', h('p', { class: 'error' }, mensaje(e)), h('button', { class: 'btn o2', onclick: arrancar }, 'Reintentar')); }
}
sb.auth.onAuthStateChange((ev) => { if (ev === 'SIGNED_IN' && !est.empresa) arrancar(); if (ev === 'SIGNED_OUT') pantallaEntrar(); });
arrancar();
