// Control de Obra v2 · pantallas. Los totales salen de la base (vistas), nunca se calculan dos veces aquí.
import { leerDictado } from './voz.js';
import { descargarExcel } from './excel.js';

const sb = window.supabase.createClient('https://idqajsltwhhpfhfbvcfm.supabase.co', 'sb_publishable_5TKGusExaCXy3lBD4C-scg_rTn0rZhA', {
  auth: { experimental: { passkey: true }, persistSession: true, detectSessionInUrl: true },
});

const VERSION = 'v97'; // súbela junto con CACHE en sw.js
// ───────── Ayudas ─────────
// Nombre de cada sección: el que la empresa haya puesto en el menú ☰, o el de fábrica.
const et = (txt) => (est.empresa && est.empresa.etiquetas && est.empresa.etiquetas[txt]) || txt;
const ETIQUETAS = ['Calendario de obra', 'Pagos', 'Generadores', 'Avance de obra', 'Proveedores', 'Personal de obra', 'Control', 'Planeación', 'Documentación', 'Comunicación'];
// Campo que se vacía al tocarlo (para escribir de nuevo sin borrar); si se deja vacío, regresa lo que tenía.
function vaciarAlTocar(inp) {
  let antes = '';
  inp.addEventListener('focus', () => { antes = inp.value; inp.value = ''; });
  inp.addEventListener('blur', () => { if (!inp.value.trim()) inp.value = antes; });
  return inp;
}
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
const dinero = (x, cls = '') => h('span', { style: 'white-space:nowrap', class: (cls + (n(x) < 0 ? ' neg' : '')).trim() }, (n(x) < 0 ? '−' : '') + fmt(x));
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
// Cuadro de confirmación: muestra los datos de la operación y, si se pide, obliga a elegir la caja. Devuelve la caja elegida (o true) o null si cancelan.
function dialogoOperacion(titulo, lineas, { conCaja = true } = {}) {
  return new Promise((ok) => {
    if (conCaja && !est.cajas.length) { avisar('Primero crea una caja.'); return ok(null); }
    const sel = conCaja ? h('select', {}, est.cajas.length > 1 ? h('option', { value: '' }, '— Elige la caja —') : null, est.cajas.map((c) => h('option', { value: c.id }, c.nombre))) : null;
    const msg = h('p', { class: 'error' }), velo = h('div', { class: 'velo', style: 'z-index:60' });
    const cerrar = (v) => { panel.remove(); velo.remove(); ok(v); };
    const panel = h('div', { class: 'mapa-panel', role: 'dialog', 'aria-label': titulo, style: 'grid-template-rows:auto;align-content:start;overflow:auto;bottom:auto;z-index:61' },
      h('b', {}, titulo), lineas.map((x) => h('div', { class: 'mov' }, h('span', { class: 'mu' }, x[0]), h('b', {}, x[1]))),
      conCaja ? h('label', {}, '¿De qué caja sale?', sel) : null, msg,
      h('div', { class: 'grid2' }, h('button', { class: 'btn o2', onclick: () => cerrar(null) }, 'Cancelar'),
        h('button', { class: 'btn', onclick: () => { if (conCaja && !sel.value) { msg.textContent = 'Elige la caja.'; return; } cerrar(conCaja ? sel.value : true); } }, 'Confirmar')));
    document.body.append(velo, panel);
  });
}
function avisar(txt) {
  const a = h('div', { class: 'aviso', style: 'position:fixed;left:16px;right:16px;bottom:80px;z-index:9' }, txt);
  document.body.append(a); setTimeout(() => a.remove(), 3500);
}
function pintarSi(v, ...args) { if (est.vista === v) pintar(...args); }
function pintar(titulo, sub, ...contenido) {
  const t = document.getElementById('titulo');
  if (titulo instanceof Node) t.replaceChildren(titulo); else t.textContent = titulo;
  const tira = document.getElementById('utilidad-tira'); if (tira) tira.remove(); document.getElementById('enc').classList.remove('con-ut');
  const elSub = document.getElementById('sub'); elSub.textContent = sub || ''; elSub.onclick = null; elSub.classList.remove('editable');
  $app.replaceChildren(...contenido.flat(Infinity).filter((x) => x != null && x !== false));
  window.scrollTo(0, 0);
}
const SVGNS = 'http://www.w3.org/2000/svg';
function ic(id) { const s = document.createElementNS(SVGNS, 'svg'); s.setAttribute('class', 'i'); const u = document.createElementNS(SVGNS, 'use'); u.setAttribute('href', '#i-' + id); s.append(u); return s; }

// ───────── Estado ─────────
const est = { empresa: null, proyecto: null, proyectos: [], locales: [], cajas: [], vista: 'inicio' };
const ETAPAS = { obra_negra: 'Obra negra', obra_gris: 'Obra gris', obra_blanca: 'Obra blanca', terminado: 'Terminado', otros: 'Otros', sin_etapa: 'Sin concepto' };
const nombreLocal = (id) => (est.locales.find((l) => l.id === id) || {}).nombre || 'General';

async function cargarContexto() {
  Object.keys(pantallasGuardadas).forEach((k) => delete pantallasGuardadas[k]); // al cambiar de proyecto o empresa no se reciclan pantallas del anterior
  const empresas = await q(sb.from('empresas').select('id,nombre,etiquetas').is('archivado_en', null).order('creado_en')).catch(() => q(sb.from('empresas').select('id,nombre').is('archivado_en', null).order('creado_en')));
  if (!empresas.length) return false;
  est.empresa = empresas.find((e) => e.id === guardado.get('empresa')) || empresas[0];
  est.proyectos = await q(sb.from('proyectos').select('*').eq('empresa_id', est.empresa.id).is('archivado_en', null).order('creado_en'));
  if (!est.proyectos.length) return false;
  est.proyecto = est.proyectos.find((p) => p.id === guardado.get('proyecto')) || est.proyectos[0];
  [est.locales, est.cajas] = await Promise.all([
    q(sb.from('locales').select('id,nombre,tipo').eq('proyecto_id', est.proyecto.id).is('archivado_en', null).order('nombre')),
    q(sb.from('cajas').select('id,nombre,tipo').eq('empresa_id', est.empresa.id).is('archivado_en', null).order('creado_en')),
  ]);
  const leerConceptos = () => q(sb.from('conceptos_obra').select('id,nombre,etapa,orden').eq('proyecto_id', est.proyecto.id).is('archivado_en', null).order('orden'));
  est.conceptos = await leerConceptos();
  if (!est.conceptos.length) { await q(sb.rpc('sembrar_conceptos', { p_proyecto: est.proyecto.id })); est.conceptos = await leerConceptos(); }
  return true;
}

// ───────── Asistente de voz: entiende órdenes ("cámbiate a Kalli", "enséñame las fotos del 28") o dicta una compra ─────────
const sinAcentos = (t) => String(t).toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '');
// Parecido por sonido: Kalli = Cali, Vaca = Baca, Zona = Sona...
const sonido = (t) => sinAcentos(t).replace(/ll/g, 'l').replace(/qu/g, 'c').replace(/k/g, 'c').replace(/z/g, 's').replace(/v/g, 'b').replace(/h/g, '').replace(/y/g, 'i').replace(/(.)\1+/g, '$1');
const GENERICAS = new Set(['locales', 'local', 'obra', 'obras', 'casa', 'proyecto', 'proyectos', 'de', 'del', 'la', 'el', 'los', 'las', 'y']);
const VISTAS_VOZ = [['foto', 'calendario'], ['calendario', 'calendario'], ['dia', 'calendario'], ['pago', 'pagos'], ['raya', 'inicio'], ['personal', 'inicio'], ['generador', 'generadores'],
  ['presupuesto', 'generadores'], ['avance', 'avance'], ['corte', 'corte'], ['proveedor', 'inicio'], ['tarea', 'tareas'], ['incidencia', 'tareas'], ['plano', 'planos'],
  ['documento', 'planos'], ['permiso', 'tramites'], ['licencia', 'tramites'], ['reporte', 'reporte'], ['material', 'materiales'], ['caja', 'cajas'], ['utilidad', 'utilidad'], ['ganancia', 'utilidad'], ['dinero', 'pagos'], ['persona', 'pagos'], ['trabajador', 'pagos'], ['gente', 'pagos'], ['raya', 'inicio'], ['compras', 'materiales'], ['ticket', 'compra'], ['bitacora', 'pagos'], ['juntas', 'tareas'], ['pendiente', 'tareas'], ['calendario', 'calendario'], ['inicio', 'inicio']];
const MESES_VOZ = ['enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio', 'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre'];
function hablar(txt) { try { const u = new SpeechSynthesisUtterance(txt); u.lang = 'es-MX'; speechSynthesis.cancel(); speechSynthesis.speak(u); } catch (e) { /* sin voz */ } }
function escucharComando() {
  const Rec = window.SpeechRecognition || window.webkitSpeechRecognition;
  if (!Rec) return avisar('Este navegador no permite dictar. Usa Chrome.');
  const r = new Rec(), mic = document.querySelector('nav .mic-flota'); r.lang = 'es-MX'; r.interimResults = false;
  if (mic) mic.classList.add('oyendo'); avisar('Te escucho…');
  r.onresult = (e) => ejecutarVoz(e.results[0][0].transcript);
  r.onerror = () => avisar('No te escuché. Intenta otra vez.');
  r.onend = () => { if (mic) mic.classList.remove('oyendo'); };
  r.start();
}
function interpretarVoz(texto) {
  const t = sinAcentos(texto), ts = ' ' + sonido(texto) + ' ';
  const proyecto = est.proyectos.find((p) => {
    const ws = sinAcentos(p.nombre).split(/\s+/).filter((w) => w.length >= 3 && !GENERICAS.has(w));
    return ws.length ? ws.some((w) => ts.includes(' ' + sonido(w))) : ts.includes(' ' + sonido(p.nombre) + ' ');
  });
  let fecha = null;
  if (/\bhoy\b/.test(t)) fecha = hoy();
  else if (/\bayer\b/.test(t)) { const d = new Date(); d.setDate(d.getDate() - 1); fecha = d.toLocaleDateString('en-CA'); }
  else if (/\b(lunes|martes|miercoles|jueves|viernes|sabado|domingo)\b/.test(t)) {
    const dias = ['domingo', 'lunes', 'martes', 'miercoles', 'jueves', 'viernes', 'sabado'], objetivo = dias.indexOf(t.match(/\b(lunes|martes|miercoles|jueves|viernes|sabado|domingo)\b/)[1]);
    const d = new Date(); d.setDate(d.getDate() - ((d.getDay() - objetivo + 7) % 7)); fecha = d.toLocaleDateString('en-CA'); // el más reciente (hoy si coincide)
  } else {
    const m = t.match(/\b(?:dia|el)\s+(\d{1,2})\b/) || t.match(/\b(\d{1,2})\s+de\s+(enero|febrero|marzo|abril|mayo|junio|julio|agosto|septiembre|octubre|noviembre|diciembre)\b/);
    if (m) {
      const dia = Number(m[1]), mesTxt = m[2] || (t.match(/\b(enero|febrero|marzo|abril|mayo|junio|julio|agosto|septiembre|octubre|noviembre|diciembre)\b/) || [])[1];
      const h0 = new Date(); let d = new Date(h0.getFullYear(), mesTxt ? MESES_VOZ.indexOf(mesTxt) : h0.getMonth(), dia, 12);
      if (d > h0) d = new Date(d.getFullYear() - (mesTxt ? 1 : 0), d.getMonth() - (mesTxt ? 0 : 1), dia, 12);
      if (dia >= 1 && dia <= 31) fecha = d.toLocaleDateString('en-CA');
    }
  }
  const vista = (VISTAS_VOZ.find(([k]) => new RegExp('\\b' + k).test(t)) || [])[1] || null;
  const ordena = /\b(ve|vete|ir|abre|abreme|ensename|muestrame|muestra|dirigete|cambia|cambiate|pasate|llevame|ver|quiero|enseña|abrir|cambiar|regresa|entra|entrar|ponme|vamos|dame|vuelve|volver|regresame|abrime|mostrar|llevarme)\b/.test(t);
  const compra = /\b(compre|compra|pague|bulto|bultos|precio|cubeta|cubetas|kilo|kilos|metro|metros|pieza|piezas|llego)\b/.test(t) && !ordena;
  return { proyecto, fecha, vista, compra, esOrden: !compra && (ordena || !!proyecto || !!vista || !!fecha) };
}
// "ciento cincuenta" → 150 · "dos mil quinientos" → 2500 · "veinte por ciento" → 20 por ciento
const N_UNI = { cero: 0, uno: 1, una: 1, un: 1, dos: 2, tres: 3, cuatro: 4, cinco: 5, seis: 6, siete: 7, ocho: 8, nueve: 9, diez: 10, once: 11, doce: 12, trece: 13, catorce: 14, quince: 15,
  dieciseis: 16, diecisiete: 17, dieciocho: 18, diecinueve: 19, veinte: 20, veintiun: 21, veintiuno: 21, veintidos: 22, veintitres: 23, veinticuatro: 24, veinticinco: 25, veintiseis: 26, veintisiete: 27, veintiocho: 28, veintinueve: 29,
  treinta: 30, cuarenta: 40, cincuenta: 50, sesenta: 60, setenta: 70, ochenta: 80, noventa: 90, cien: 100, ciento: 100, doscientos: 200, trescientos: 300, cuatrocientos: 400, quinientos: 500, seiscientos: 600, setecientos: 700, ochocientos: 800, novecientos: 900 };
function numerosEnPalabras(texto) {
  const orig = String(texto).split(/\s+/).filter(Boolean), ps = orig.map((w) => sinAcentos(w).replace(/[,;.:!?]+$/, '')), salida = [];
  let total = 0, cur = 0, activo = false, ultimoNum = false, punt = '';
  const esN = (w) => w !== undefined && (w in N_UNI || w === 'mil' || w === 'millon' || w === 'millones');
  const vaciar = () => { if (activo) salida.push(String(total + cur) + punt); total = 0; cur = 0; activo = false; ultimoNum = false; punt = ''; };
  const pu = (i) => (orig[i].match(/[,;.:!?]+$/) || [''])[0];
  for (let i = 0; i < ps.length; i++) {
    const w = ps[i];
    if (w === 'mil') { total += (cur || 1) * 1000; cur = 0; activo = true; ultimoNum = true; punt = pu(i); continue; }
    if (w === 'millon' || w === 'millones') { total += (cur || 1) * 1e6; cur = 0; activo = true; ultimoNum = true; punt = pu(i); continue; }
    if (w in N_UNI) {
      if (w === 'ciento' && ps[i - 1] === 'por') { vaciar(); salida.push(orig[i]); continue; } // "por ciento"
      if ((w === 'un' || w === 'una' || w === 'uno') && !ultimoNum && ps[i + 1] !== 'mil' && ps[i + 1] !== 'millon') { vaciar(); salida.push(orig[i]); continue; } // "un gasto"
      cur += N_UNI[w]; activo = true; ultimoNum = true; punt = pu(i); continue;
    }
    if (w === 'y' && activo && esN(ps[i + 1])) continue;
    vaciar(); salida.push(orig[i]);
  }
  vaciar();
  return salida.join(' ');
}
// Preguntas: "cuánto llevo gastado", "cuánto debo", "cuánto hay en caja", "cuánto avance llevamos".
async function responderPregunta(t) {
  if (!/\b(cuanto|cuantos|que tanto|como vamos|como va|dime|dame)\b/.test(t)) return false;
  const pid = est.proyecto.id, fin = await q(sb.from('v_proyecto_finanzas').select('presupuesto_vigente,comprometido,pagado,por_pagar').eq('proyecto_id', pid).maybeSingle()).catch(() => null);
  let r = null;
  if (/\b(caja|cajas|saldo|dinero tengo|dinero hay|hay en)\b/.test(t)) {
    const cs = await q(sb.from('v_cajas_saldo').select('nombre,saldo').eq('empresa_id', est.empresa.id)).catch(() => []);
    r = cs.length ? cs.map((c) => `${c.nombre}: ${fmt(c.saldo)}`).join(' · ') : 'No hay cajas.';
  } else if (/\b(debo|debemos|adeudo|por pagar|pendiente de pago|falta por pagar|falta pagar)\b/.test(t)) r = `Por pagar: ${fmt(n(fin && fin.por_pagar))}`;
  else if (/\b(gast|invert|comprometid|llevo en compras|costado)/.test(t)) r = `Llevas gastado ${fmt(n(fin && fin.comprometido))} y pagado ${fmt(n(fin && fin.pagado))}`;
  else if (/\bpresupuesto\b/.test(t)) r = `Presupuesto: ${fmt(n(fin && fin.presupuesto_vigente))}`;
  else if (/\b(avance|avanzado|avanzamos|vamos|llevamos de obra)\b/.test(t)) {
    const a = await q(sb.from('v_avance_proyecto').select('avance_real').eq('proyecto_id', pid).maybeSingle()).catch(() => null);
    r = `Avance de obra: ${n(a && a.avance_real)}%`;
  }
  if (!r) return false;
  hablar(r); avisar('🎤 ' + r); return true;
}
async function ejecutarVoz(texto) {
  texto = numerosEnPalabras(texto);
  const t = sinAcentos(texto), ts = ' ' + sonido(texto) + ' ';
  // PDF / imprimir el reporte de avance
  if (/\b(pdf|imprime|imprimeme|imprimir|mandame|manda|enviame)\b/.test(t) && /\b(reporte|avance|pdf)\b/.test(t)) {
    est.imprimir = true; est.repDesde = null; est.repHasta = null; hablar('Listo, te preparo el reporte de avance al día de hoy en PDF.'); return ir('reporte');
  }
  if (await responderPregunta(t)) return;
  // Proveedores por nombre: "reporte de Ruvalcaba", "súmale 5000 a Ruvalcaba"
  const provs = await q(sb.from('proveedores').select('id,nombre,giro').eq('empresa_id', est.empresa.id).is('archivado_en', null)).catch(() => []);
  const prov = provs.find((p) => sinAcentos(p.nombre).split(/\s+/).filter((w) => w.length >= 4 && !GENERICAS.has(w)).some((w) => ts.includes(' ' + sonido(w))));
  if (prov) {
    const mm = t.replace(/(\d)[,.](\d{3})/g, '$1$2').match(/(\d+(?:\.\d+)?)\s*(mil)?/);
    if (/\b(sumale|suma|abona|abonale|pagale|paga|registra|agregale|dale|dale)\b/.test(t) && mm) {
      const monto = Number(mm[1]) * (mm[2] ? 1000 : 1);
      const llaveVoz = `abono|${est.proyecto.id}|${prov.id}|${monto}`;
      if (est.ultimaVoz === llaveVoz && Date.now() - est.ultimaVozT < 20000) return avisar('Ese abono ya se registró hace un momento.');
      const cajaVoz = await dialogoOperacion('Confirmar abono por voz', [['Proyecto', est.proyecto.nombre], ['Proveedor', prov.nombre], ['Concepto', 'Abono'], ['Importe', fmt(monto)]]);
      if (!cajaVoz) return avisar('No se registró nada.');
      const ks = await q(sb.from('contratos_proveedor').select('id').eq('proyecto_id', est.proyecto.id).eq('proveedor_id', prov.id).is('archivado_en', null)).catch(() => []);
      let kid = ks[0] && ks[0].id;
      if (!kid) { kid = uuid(); await q(sb.from('contratos_proveedor').insert({ id: kid, empresa_id: est.empresa.id, proyecto_id: est.proyecto.id, proveedor_id: prov.id })); }
      await q(sb.from('pagos').insert({ id: uuid(), empresa_id: est.empresa.id, proyecto_id: est.proyecto.id, monto, metodo: 'efectivo', caja_id: cajaVoz, contrato_proveedor_id: kid, referencia: 'abono' }));
      est.ultimaVoz = llaveVoz; est.ultimaVozT = Date.now();
      hablar(`Listo, abono de ${monto} pesos a ${prov.nombre}.`);
    } else hablar(`Listo, ${prov.nombre}.`);
    est.provAbierto = true; est.abrirProv = prov.id; return ir('inicio');
  }
  // Gasto sencillo: "gasto de jal de tierra negra 150" → abre la compra con ese renglón (no guarda hasta que tú confirmes).
  if (/\b(gasto|gaste|gastos|me costo|costo|me cobraron|salio en|invertimos|inverti)\b/.test(t)) {
    const limpio = t.replace(/(\d)[,](\d{3})/g, '$1$2'), mm = limpio.match(/(\d+(?:\.\d+)?)\s*(mil)?/);
    if (mm) {
      const monto = Number(mm[1]) * (mm[2] ? 1000 : 1);
      const desc = limpio.replace(/\$?\d+(?:\.\d+)?\s*(mil)?/g, ' ').replace(/\b(registra|registrame|anota|anotame|agrega|agregame|apunta|apuntame|pon|ponme|gasto|gastos|gaste|costo|me|cobraron|salio|invertimos|inverti|pesos|peso|mxn|son|fueron|fue|que|se|nos)\b/g, ' ').replace(/\s+/g, ' ').trim().replace(/^((un|el|los|las|de|en|por|del)\s+)+/, '').replace(/(\s+(de|en|por|a|son))+$/, '');
      if (desc) { est.dictadoPendiente = `compre 1 pieza de ${desc} por ${monto}`; hablar(`Listo, gasto de ${desc} por ${monto} pesos. Revísalo y guárdalo.`); return ir('compra'); }
    }
  }
  // Alta de persona: "agrega a Puppy 250 por día" (o "por semana").
  if (/\b(agrega|agregame|anade|anademe|da de alta|dame de alta|alta|contrata|nuevo trabajador|nueva persona)\b/.test(t) && /\b(trabajador|persona|peon|ayudante|albanil|a)\b/.test(t)) {
    const mn = texto.replace(/(\d)[,](\d{3})/g, '$1$2').match(/^\s*(?:agrega|agrégame|agregame|añade|añademe|da de alta|dame de alta|alta|contrata|nuevo trabajador|nueva persona)\s+(?:a\s+|al\s+|el\s+trabajador\s+|la\s+persona\s+)?([^\d]+?)\s+(?:con\s+(?:un\s+)?(?:sueldo|salario|pago)?\s*(?:de\s+)?)?\$?\s*(\d+(?:\.\d+)?)\s*(mil)?\s*(?:pesos)?\s*(?:por|x|al|a la|cada)?\s*(dia|día|semana)?/i);
    if (mn) {
      const nombre = mn[1].replace(/\s+(con|de|y)$/i, '').trim().replace(/(^|\s)\S/g, (c) => c.toUpperCase());
      let sueldo = Number(mn[2]) * (mn[3] ? 1000 : 1); if (sinAcentos(mn[4] || '') === 'semana') sueldo = Math.round(sueldo / 6 * 100) / 100;
      if (nombre && sueldo > 0) {
        const ok = await dialogoOperacion('Confirmar alta por voz', [['Proyecto', est.proyecto.nombre], ['Persona', nombre], ['Sueldo por día', fmt(sueldo)]], { conCaja: false });
        if (!ok) return avisar('No se registró nada.');
        await q(sb.from('trabajadores').insert({ id: uuid(), empresa_id: est.empresa.id, nombre, sueldo_diario: sueldo }));
        hablar(`Listo, ${nombre} agregado con ${sueldo} pesos por día.`); return ir('inicio');
      }
    }
  }
  // Horas extra: "extra de 100 a Puppy", "extra de 150 a Isaac y 100 a Puppy hoy".
  if (/\b(extra|extras|tiempo extra|horas extra)\b/.test(t)) {
    const todos = (await q(sb.from('trabajadores').select('id,nombre,sueldo_diario').eq('empresa_id', est.empresa.id).is('archivado_en', null)).catch(() => [])).filter((x) => x.sueldo_diario != null);
    const num = (p) => { const m = p.replace(/(\d)[,](\d{3})/g, '$1$2').match(/(\d+(?:\.\d+)?)\s*(mil)?/); return m ? Number(m[1]) * (m[2] ? 1000 : 1) : null; };
    const esDe = (x, p) => sinAcentos(x.nombre).split(/\s+/).filter((w) => w.length >= 3).some((w) => (' ' + p + ' ').includes(' ' + sonido(w)) || sinAcentos(p).includes(sinAcentos(w)));
    const global = num(t);
    const montos = new Map();
    for (const seg of t.split(/\s+y\s+|,/)) { const m = num(seg); for (const x of todos) if (esDe(x, seg)) montos.set(x.id, m != null ? m : global); }
    if (!montos.size) for (const x of todos) if (ts.includes(' ' + sonido(sinAcentos(x.nombre).split(/\s+/).find((w) => w.length >= 3) || ''))) montos.set(x.id, global);
    const trs = todos.filter((x) => montos.get(x.id) > 0);
    if (trs.length) {
      const f = interpretarVoz(texto).fecha || hoy();
      const ok = await dialogoOperacion('Confirmar horas extra', [['Proyecto', est.proyecto.nombre], ['Día', f], ...trs.map((x) => [x.nombre, fmt(montos.get(x.id))])], { conCaja: false });
      if (!ok) return avisar('No se registró nada.');
      for (const tr of trs) {
        const [a] = await q(sb.from('asistencias').select('valor').eq('trabajador_id', tr.id).eq('fecha', f)).catch(() => []);
        await q(sb.from('asistencias').upsert({ empresa_id: est.empresa.id, proyecto_id: est.proyecto.id, trabajador_id: tr.id, fecha: f, valor: a ? n(a.valor) : 0, extra: montos.get(tr.id) }, { onConflict: 'trabajador_id,fecha' }));
      }
      hablar(`Listo, horas extra: ${trs.map((x) => x.nombre + ' ' + montos.get(x.id)).join(' y ')} pesos.`); return ir('inicio');
    }
  }
  // Asistencia: "Isaac trabajó hoy", "Isaac medio día ayer", "Isaac faltó".
  if (/\b(trabajo|trabajaron|vino|vinieron|asistio|asistieron|llego|llegaron|estuvo|estuvieron|presente|medio dia|mediodia|media jornada|dia completo|dia entero|falto|faltaron|no vino|no llego|no fue|no asistio)\b/.test(t)) {
    const trs = (await q(sb.from('trabajadores').select('id,nombre,sueldo_diario').eq('empresa_id', est.empresa.id).is('archivado_en', null)).catch(() => []))
      .filter((x) => x.sueldo_diario != null)
      .filter((x) => sinAcentos(x.nombre).split(/\s+/).filter((w) => w.length >= 3).some((w) => ts.includes(' ' + sonido(w))));
    if (trs.length) {
      const valor = /\b(falto|faltaron|no vino|no llego|no fue|no asistio)\b/.test(t) ? 0 : /\b(medio dia|mediodia|media jornada)\b/.test(t) ? 0.5 : 1;
      const f = interpretarVoz(texto).fecha || hoy();
      const ok = await dialogoOperacion('Confirmar asistencia por voz', [['Proyecto', est.proyecto.nombre], ['Personas', trs.map((x) => x.nombre).join(', ')], ['Día', f], ['Asistencia', valor === 1 ? 'Día completo' : valor === 0.5 ? 'Medio día' : 'Faltó']], { conCaja: false });
      if (!ok) return avisar('No se registró nada.');
      for (const tr of trs) await q(sb.from('asistencias').upsert({ empresa_id: est.empresa.id, proyecto_id: est.proyecto.id, trabajador_id: tr.id, fecha: f, valor }, { onConflict: 'trabajador_id,fecha' }));
      hablar(`Listo, ${trs.map((x) => x.nombre).join(' y ')}: ${valor === 1 ? 'día completo' : valor === 0.5 ? 'medio día' : 'faltó'}.`); return ir('inicio');
    }
  }
  // Abono a una persona: "págale 150 a Isaac", "abónale 300 a Pedro".
  if (/\b(pagale|abonale|abona|abono|adelanto|dale|cuentale|anotale|entregale|le di|le pague|le entregue|le doy|le pago|le abono|le adelante)\b/.test(t)) {
    const mm = t.replace(/(\d)[,](\d{3})/g, '$1$2').match(/(\d+(?:\.\d+)?)\s*(mil)?/);
    const tr = mm && (await q(sb.from('trabajadores').select('id,nombre').eq('empresa_id', est.empresa.id).is('archivado_en', null)).catch(() => []))
      .find((x) => sinAcentos(x.nombre).split(/\s+/).filter((w) => w.length >= 3).some((w) => ts.includes(' ' + sonido(w))));
    if (tr) {
      const monto = Number(mm[1]) * (mm[2] ? 1000 : 1);
      const fechaPago = interpretarVoz(texto).fecha || hoy();
      const caja = await dialogoOperacion('Confirmar abono por voz', [['Proyecto', est.proyecto.nombre], ['Persona', tr.nombre], ['Concepto', 'Abono'], ['Fecha', fechaPago], ['Importe', fmt(monto)]]);
      if (!caja) return avisar('No se registró nada.');
      const ks = await q(sb.from('contratos_mano_obra').select('id').eq('proyecto_id', est.proyecto.id).eq('trabajador_id', tr.id).is('archivado_en', null)).catch(() => []);
      let kid = ks[0] && ks[0].id;
      if (!kid) { kid = uuid(); await q(sb.from('contratos_mano_obra').insert({ id: kid, empresa_id: est.empresa.id, proyecto_id: est.proyecto.id, trabajador_id: tr.id, forma_pago: 'dia', monto_contratado: 0 })); }
      await q(sb.from('pagos_mano_obra').insert({ id: uuid(), empresa_id: est.empresa.id, contrato_id: kid, caja_id: caja, tipo: 'abono', monto, fecha: fechaPago }));
      hablar(`Listo, abono de ${monto} pesos a ${tr.nombre}.`); est.tabPagos = 'personas'; return ir('pagos');
    }
  }
  // Avance: "avance de preliminares 20 por ciento".
  const pc = t.match(/(\d{1,3}(?:\.\d+)?)\s*(?:%|por ciento|porciento|porcentaje)/);
  if (pc && /(avance|avanz|llev|\bva\b|esta al|esta en|quedo|termin|vamos|ya esta)/.test(t)) {
    const palabras = (c) => sinAcentos(c.nombre).split(/\s+/).filter((w) => w.length >= 4 && !GENERICAS.has(w));
    const mejor = est.conceptos.map((c) => [c, palabras(c).filter((w) => ts.includes(' ' + sonido(w))).length]).filter(([, k]) => k > 0).sort((a, b) => b[1] - a[1])[0];
    if (mejor && Number(pc[1]) >= 0 && Number(pc[1]) <= 100) {
      const c = mejor[0], pct = Number(pc[1]);
      const ok = await dialogoOperacion('Confirmar avance por voz', [['Proyecto', est.proyecto.nombre], ['Concepto', c.nombre], ['Avance acumulado', pct + '%']], { conCaja: false });
      if (!ok) return avisar('No se registró nada.');
      await q(sb.from('avances_obra').insert({ id: uuid(), empresa_id: est.empresa.id, proyecto_id: est.proyecto.id, concepto_id: c.id, fecha: hoy(), avance: pct, hecho: 'Dictado por voz' }));
      hablar(`Listo, ${c.nombre} al ${pct} por ciento.`); return ir('avance');
    }
  }
  const v = interpretarVoz(texto);
  if (v.compra) { est.dictadoPendiente = texto; return ir('compra'); }   // solo si suena a compra
  if (!v.esOrden) { hablar('No te entendí. Dime, por ejemplo: llévame a pagos, o enséñame las fotos del día 28.'); return avisar(`🎤 No entendí: “${texto}”`); }
  const partes = [];
  if (v.proyecto && v.proyecto.id !== est.proyecto.id) { guardado.set('proyecto', v.proyecto.id); await cargarContexto(); }
  if (v.proyecto) partes.push(v.proyecto.nombre);
  let destino = v.vista || 'inicio';
  if (v.fecha && ['calendario', 'avance', 'inicio'].includes(destino)) destino = 'calendario';
  if (destino === 'calendario' && v.fecha) { est.calVista = 'dia'; est.calDia = v.fecha; est.calFecha = v.fecha; partes.push('día ' + Number(v.fecha.slice(8))); }
  const nombres = { calendario: 'calendario de obra', pagos: 'pagos', generadores: 'generadores', avance: 'avance de obra', corte: 'corte del día', tareas: 'tareas', planos: 'planos',
    tramites: 'permisos', reporte: 'reporte', materiales: 'materiales', cajas: 'cajas', utilidad: 'utilidad', inicio: 'inicio' };
  hablar(`Listo, ${nombres[destino] || destino}${partes.length ? ' de ' + partes.join(', ') : ''}.`);
  avisar(`🎤 “${texto}”`);
  ir(destino);
}

// ───────── Menú general ☰ (arriba a la derecha): ir a secciones y cambiar nombres ─────────
function botonMenuGeneral() {
  const enc = document.getElementById('enc');
  if (document.getElementById('menu-gral')) return;
  const svg = document.createElementNS(SVGNS, 'svg'); svg.setAttribute('viewBox', '0 0 24 24'); svg.setAttribute('class', 'i');
  const pth = document.createElementNS(SVGNS, 'path'); pth.setAttribute('d', 'M4 7h16M4 12h16M4 17h16'); svg.append(pth);
  enc.append(h('button', { id: 'menu-gral', 'aria-label': 'Menú', onclick: abrirMenuGeneral }, svg));
}
function abrirMenuGeneral() {
  document.querySelectorAll('.panel-menu, .velo').forEach((x) => x.remove());
  const cerrar = () => { panel.remove(); velo.remove(); document.body.classList.remove('sin-scroll'); };
  const velo = h('div', { class: 'velo', onclick: () => cerrar() });
  const ir2 = (v) => () => { cerrar(); ir(v); };
  const empresa = h('input', { value: est.empresa.nombre, 'aria-label': 'Nombre de la empresa' });
  const campos = ETIQUETAS.map((t) => [t, h('input', { value: et(t), placeholder: t, 'aria-label': 'Nombre para ' + t })]);
  const msg = h('p', { class: 'error' });
  const panel = h('aside', { class: 'panel-menu', role: 'dialog', 'aria-label': 'Menú general' },
    h('div', { class: 'row' }, h('b', {}, 'Menú'), h('button', { class: 'btn o2 chico', 'aria-label': 'Cerrar', onclick: () => cerrar() }, '✕')),
    h('div', { class: 'sec' }, 'Ir a'),
    h('div', { class: 'menu-lista' }, [['proyectos', 'Proyectos'], ['cajas', 'Cajas'], ['materiales', 'Materiales'], ['tareas', 'Tareas e incidencias'],
      ['planos', 'Planos y documentos'], ['tramites', 'Permisos y licencias'], ['reporte', 'Reporte en PDF'], ['corte', 'Corte del día']].map(([v, t]) => h('button', { onclick: ir2(v) }, t))),
    h('details', { class: 'per' }, h('summary', {}, h('b', {}, 'Editar nombres')),
      h('div', { class: 'det' }, h('label', {}, 'Empresa', empresa), campos.map(([t, inp]) => h('label', {}, t, inp)),
        h('button', { class: 'btn', onclick: async (ev) => {
          ev.target.disabled = true; msg.textContent = '';
          const etiquetas = {}; campos.forEach(([t, inp]) => { const v = inp.value.trim(); if (v && v !== t) etiquetas[t] = v; });
          try {
            await q(sb.from('empresas').update({ nombre: empresa.value.trim() || est.empresa.nombre, etiquetas }).eq('id', est.empresa.id));
            est.empresa.nombre = empresa.value.trim() || est.empresa.nombre; est.empresa.etiquetas = etiquetas;
            avisar('Nombres guardados'); cerrar(); ir(est.vista);
          } catch (e) { msg.textContent = mensaje(e); ev.target.disabled = false; }
        } }, 'Guardar nombres'), msg)),
    h('div', { class: 'menu-lista' }, h('button', { onclick: () => { cerrar(); actualizarApp(); } }, `Buscar actualización (versión ${VERSION})`),
      h('button', { onclick: async () => { cerrar(); await sb.auth.signOut(); } }, 'Salir')));
  document.body.append(velo, panel); document.body.classList.add('sin-scroll');
}

// Botón "+": todo lo que se captura sale de aquí.
function abrirHoja() {
  document.querySelectorAll('.hoja, .velo').forEach((x) => x.remove());
  const cerrar = () => { hoja.remove(); velo.remove(); };
  const velo = h('div', { class: 'velo', onclick: cerrar });
  const op = (color, simbolo, texto, fn) => h('button', { class: 'op', onclick: () => { cerrar(); fn(); } }, h('span', { class: 'ic2', style: 'background:' + color }, simbolo), texto);
  const hoja = h('div', { class: 'hoja', role: 'dialog', 'aria-label': 'Registrar' }, h('div', { class: 'mu' }, '¿Qué quieres registrar?'),
    op('#e8891d', '🧱', 'Compra de material', () => ir('compra')),
    op('#2e9d57', '$', 'Pago (persona o proveedor)', () => ir('pagos')),
    op('#0f5e9c', '%', 'Avance de obra', () => ir('avance')),
    op('#6b4fbb', '📷', 'Foto', () => ir('avance')));
  document.body.append(velo, hoja);
}
// Escribir una orden (igual que dictarla): "gasto de jal 150", "Isaac medio día hoy", "págale 150 a Isaac", "cuánto llevo gastado".
function abrirEscribir() {
  document.querySelectorAll('.hoja, .velo').forEach((x) => x.remove());
  const cerrar = () => { hoja.remove(); velo.remove(); };
  const velo = h('div', { class: 'velo', onclick: cerrar });
  const caja = h('input', { placeholder: 'Escribe lo que quieras registrar o preguntar', 'aria-label': 'Escribe una orden', enterkeyhint: 'send', autocomplete: 'off' });
  const enviar = () => { const t = caja.value.trim(); if (!t) return; cerrar(); ejecutarVoz(t).catch((e) => avisar(mensaje(e))); };
  caja.addEventListener('keydown', (e) => { if (e.key === 'Enter') enviar(); });
  const hoja = h('div', { class: 'hoja', role: 'dialog', 'aria-label': 'Escribir una orden' },
    h('div', { class: 'mu', style: 'margin-bottom:8px' }, 'Ej.: “gasto de jal 150”, “Isaac medio día hoy”, “págale 150 a Isaac”, “cuánto llevo gastado”'),
    h('div', { class: 'row' }, caja, h('button', { class: 'btn chico', onclick: enviar }, 'Enviar')));
  document.body.append(velo, hoja); caja.focus();
}
function menu() {
  botonMenuGeneral();
  // Barra de abajo: solo texto, igual en todas las pantallas.
  const boton = ([v, t]) => h('button', { class: est.vista === v ? 'on' : '', onclick: () => ir(v) }, t);
  $nav.hidden = false;
  $nav.replaceChildren(boton(['inicio', 'Inicio']), boton(['pagos', 'Dinero']),
    h('button', { class: 'mas', title: 'Registrar', 'aria-label': 'Registrar algo nuevo', onclick: abrirHoja }, '+'),
    boton(['avance', 'Obra']), h('button', { class: 'masmenu', onclick: abrirMenuGeneral }, 'Más'),
    h('button', { class: 'escribir-flota', title: 'Escribir una orden', 'aria-label': 'Escribir una orden', onclick: abrirEscribir }, '✎'),
    h('button', { class: 'mic-flota', title: 'Háblale a la app', 'aria-label': 'Háblale a la app', onclick: escucharComando }, ic('mic')));
  const lado = [['inicio', 'Tablero', 'casa'], ['compra', 'Compras', 'ticket'], ['materiales', 'Materiales', 'mat'], ['pagos', 'Pagos a personas', 'pasar'], ['cajas', 'Cajas', 'caja'],
    ['calendario', 'Calendario de obra', 'cal'], ['avance', 'Avance de obra', 'cal'], ['corte', 'Corte del día', 'tabla'], ['tareas', 'Tareas e incidencias', 'alerta'], ['planos', 'Planos y documentos', 'tabla'], ['tramites', 'Permisos y licencias', 'ok'], ['reporte', 'Reporte en PDF', 'tabla'], ['proyectos', 'Proyectos', 'casa']];
  document.getElementById('side').replaceChildren(h('div', { class: 'logo' }, 'Control de Obra'),
    ...lado.map(([v, t, i]) => h('button', { class: est.vista === v ? 'on' : '', onclick: () => ir(v) }, ic(i), t)));
}
document.addEventListener('click', (e) => { if (!e.target.closest || !e.target.closest('.proy-wrap, .menu-proy')) document.querySelectorAll('.menu-proy').forEach((m) => { m.hidden = true; }); });
// "Atrás" del celular regresa a la pantalla anterior en vez de salir de la app.
// Cada pantalla se guarda al salir; al regresar con "atrás" se muestra al instante (sin brinco) y luego se actualiza.
const pantallasGuardadas = {};
async function ir(vista, desdeAtras) {
  if (!PANTALLAS[vista]) vista = 'inicio';
  if (!desdeAtras && est.vista !== vista) history.pushState({ vista }, '');
  if (est.vista && $app.childNodes.length) pantallasGuardadas[est.vista] = { t: [...document.getElementById('titulo').childNodes], s: document.getElementById('sub').textContent, a: [...$app.childNodes], y: window.scrollY };
  const previa = desdeAtras && pantallasGuardadas[vista];
  if (vista === 'pagos' && !desdeAtras) est.tabPagos = 'personas';
  est.vista = vista; menu();
  document.getElementById('enc').classList.toggle('inicio', vista === 'inicio');
  if (previa) { document.getElementById('titulo').replaceChildren(...previa.t); document.getElementById('sub').textContent = previa.s; $app.replaceChildren(...previa.a); window.scrollTo(0, previa.y); }
  try { await PANTALLAS[vista](); if (previa) window.scrollTo(0, previa.y); } catch (e) { pintar('Control de Obra', '', h('p', { class: 'error' }, mensaje(e))); }
}
// Al abrir un desplegable, se recorre la pantalla para verlo completo (arriba de la barra de abajo).
function mostrarCompleto(d) {
  const r = d.getBoundingClientRect(), abajo = innerHeight - 84; // 84 = barra de abajo
  if (r.bottom > abajo) window.scrollBy(0, Math.min(r.bottom - abajo, r.top - 12));
}
document.addEventListener('toggle', (e) => { const d = e.target; if (d.open && d.matches && d.matches('.mod, .per')) setTimeout(() => mostrarCompleto(d), 30); }, true);
document.addEventListener('click', (e) => {
  const sm = e.target.closest && e.target.closest('.mod > summary, .per > summary');
  const d = sm && sm.parentElement;
  if (d) setTimeout(() => { if (d.isConnected && d.open) mostrarCompleto(d); }, 120);
});
window.addEventListener('popstate', (e) => { if (est.empresa) ir((e.state && e.state.vista) || 'inicio', true); });

// ───────── Entrar ─────────
function pantallaEntrar() {
  $nav.hidden = true; document.getElementById('side').replaceChildren();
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
  $nav.hidden = true; document.getElementById('side').replaceChildren();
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
      } }, 'Crear'),
      h('button', { class: 'btn o2', onclick: (ev) => {
        if (!est.empresa) emp.value = emp.value || 'Mi empresa';
        proy.value = 'Proyecto de prueba'; locs.value = 'Local 1, Local 2';
        ev.target.previousElementSibling.click();
      } }, 'Usar proyecto de prueba (sin datos reales)'), msg));
}

// ───────── Proveedores por oficio (acceso directo desde Inicio) ─────────
const GIROS = { concreto: 'Concreto', herreria: 'Herrería', carpinteria: 'Carpintería', fontaneria: 'Fontanería', electricidad: 'Electricidad', tablaroca: 'Tablaroca', materiales: 'Materiales', otro: 'Otros' };
function tarjetaProveedores(provs, contratos = []) {
  const msg = h('p', { class: 'error' });
  const guardar = (fn) => async (ev) => { ev.target.disabled = true; try { await fn(); avisar('Guardado'); ir('inicio'); } catch (e) { msg.textContent = mensaje(e); ev.target.disabled = false; } };
  const num = (ph, v) => h('input', { type: 'number', step: 'any', inputmode: 'decimal', placeholder: ph, value: v == null ? '' : v });
  const contratoDe = (pv) => contratos.find((k) => k.proveedor_id === pv.id);
  const asegurarContrato = async (pv) => {
    const k = contratoDe(pv); if (k) return k.contrato_id;
    const id = uuid(); await q(sb.from('contratos_proveedor').insert({ id, empresa_id: est.empresa.id, proyecto_id: est.proyecto.id, proveedor_id: pv.id }));
    return id;
  };
  // Un proveedor: presupuesto y anticipo a mano, saldo automático, abonos, archivo de su presupuesto y liga a Generadores.
  const verArchivoProv = (pv) => async () => {
    const fs = await q(sb.from('planos_obra').select('ruta,version,cancelado_en').eq('proyecto_id', est.proyecto.id).eq('nombre', 'Presupuesto ' + pv.nombre).order('version', { ascending: false })).catch(() => []);
    const f = fs.find((x) => !x.cancelado_en);
    if (!f) return avisar('Todavía no subes el presupuesto de este proveedor.');
    const { data } = await sb.storage.from('archivos').createSignedUrl(f.ruta, 600); if (data) window.open(data.signedUrl, '_blank', 'noopener');
  };
  const ficha = (pv) => {
    const k = contratoDe(pv), extras = (k && Array.isArray(k.extras)) ? k.extras : [];
    const pres = num('$0', k ? k.presupuesto : ''), antic = num('$0', k ? k.anticipo : ''), saldoEl = h('b', {});
    const otrosPagos = k ? n(k.pagado) - n(k.anticipo) : 0;
    const calc = () => { const sal = n(pres.value) - n(antic.value) - otrosPagos; saldoEl.textContent = fmt(sal); saldoEl.className = sal > 0 ? 'rojo' : 'verde'; };
    pres.oninput = calc; antic.oninput = calc; calc();
    const clave = h('input', { placeholder: 'Ej. 001', value: (k && k.clave) || '' });
    const exCampo = h('input', { placeholder: 'Dato (ej. Plazo de entrega)' }), exValor = h('input', { placeholder: 'Valor (ej. 3 semanas)' });
    const abono = num('Abono $'), caja = h('select', {}, est.cajas.map((c) => h('option', { value: c.id }, c.nombre)));
    const arch = selectorArchivo('.pdf,.xlsx,.xls,.csv,image/*', 'Elegir PDF o Excel');
    const guardarTodo = guardar(async () => {
      const ex = extras.slice(); if (exCampo.value.trim()) ex.push({ campo: exCampo.value.trim(), valor: exValor.value.trim() });
      const datos = { presupuesto: n(pres.value), clave: clave.value.trim() || null, extras: ex };
      const difA = n(antic.value) - (k ? n(k.anticipo) : 0);
      if (difA < 0) throw new Error('Para bajar el anticipo, cancela ese pago en Pagos → Proveedores.');
      let cajaAnt = null;
      if (difA > 0) {
        cajaAnt = await dialogoOperacion('Confirmar anticipo', [['Proyecto', est.proyecto.nombre], ['Proveedor', pv.nombre], ['Concepto', 'Anticipo'], ['Importe', fmt(difA)]]);
        if (!cajaAnt) throw new Error('No se guardó nada: elige la caja del anticipo.');
      }
      let kid = k && k.contrato_id;
      if (kid) await q(sb.from('contratos_proveedor').update(datos).eq('id', kid));
      else { kid = uuid(); await q(sb.from('contratos_proveedor').insert({ id: kid, empresa_id: est.empresa.id, proyecto_id: est.proyecto.id, proveedor_id: pv.id, ...datos })); }
      const dif = n(antic.value) - (k ? n(k.anticipo) : 0);
      if (dif < 0) throw new Error('Para bajar el anticipo, cancela ese pago en Pagos → Proveedores.');
      if (dif > 0) await q(sb.from('pagos').insert({ id: uuid(), empresa_id: est.empresa.id, proyecto_id: est.proyecto.id, monto: dif, metodo: 'efectivo',
        caja_id: cajaAnt, contrato_proveedor_id: kid, referencia: 'anticipo' }));
    });
    const subirArchivo = guardar(async () => {
      const f = arch.archivo(); if (!f) throw new Error('Elige el PDF o Excel de su presupuesto.');
      const id = uuid(), ruta = `${est.empresa.id}/${est.proyecto.id}/${id}-${f.name.replace(/[^\w.\-]+/g, '_')}`;
      const { error } = await sb.storage.from('archivos').upload(ruta, f, { contentType: f.type || 'application/octet-stream', upsert: false }); if (error) throw error;
      await q(sb.from('planos_obra').insert({ id, empresa_id: est.empresa.id, proyecto_id: est.proyecto.id, nombre: 'Presupuesto ' + pv.nombre, disciplina: 'presupuesto', ruta, archivo_nombre: f.name, proveedor_id: pv.id }));
    });
    const ficha = h('details', { class: 'per', 'data-prov': pv.id, open: est.abrirProv === pv.id },
      h('summary', {}, h('span', { style: 'flex:1;min-width:0' }, h('b', {}, pv.nombre), h('div', { class: 'mu' }, pv.telefono || 'Sin teléfono')),
        k ? h('span', { class: 'df' }, 'Saldo ', h('b', { class: n(k.saldo) > 0 ? 'rojo' : 'verde' }, fmt(Math.max(0, n(k.saldo))))) : h('span', { class: 'mu' }, 'Sin presupuesto')),
      h('div', { class: 'det' },
        h('div', { style: 'display:flex;gap:8px' }, pv.telefono ? h('a', { class: 'btn chico llamar', href: 'tel:' + pv.telefono.replace(/[^0-9+]/g, '') }, 'Llamar') : null,
          h('button', { class: 'btn o2 chico', onclick: () => { est.tabPagos = 'proveedores'; ir('pagos'); setTimeout(() => { est.tabPagos = 'proveedores'; pantallaPagos(); }, 0); } }, 'Cuentas')),
        h('div', { class: 'tres' }, h('label', {}, 'Presupuesto', pres), h('label', {}, 'Anticipo', antic), h('div', { class: 'saldo-caja' }, h('span', {}, 'Saldo'), saldoEl)),
        k && otrosPagos ? h('div', { class: 'mu' }, `El saldo ya descuenta ${fmt(otrosPagos)} de abonos.`) : null,
        h('button', { class: 'btn', onclick: guardarTodo }, 'Guardar'),
        h('div', { class: 'tres' }, h('label', { style: 'grid-column:span 2' }, 'Abono', abono), h('label', {}, 'Caja', caja)),
        h('button', { class: 'btn o2', onclick: guardar(async () => {
          if (!(n(abono.value) > 0)) throw new Error('Escribe el abono.');
          const kid = await asegurarContrato(pv);
          await q(sb.from('pagos').insert({ id: uuid(), empresa_id: est.empresa.id, proyecto_id: est.proyecto.id, monto: n(abono.value), metodo: 'efectivo',
            caja_id: caja.value || null, contrato_proveedor_id: kid, referencia: 'abono' }));
        }) }, 'Registrar abono'),
        h('div', { class: 'b' }, 'Su presupuesto detallado'),
        h('div', { class: 'tres' }, h('label', {}, 'Clave', clave),
          k && k.clave ? h('button', { class: 'btn o2 chico', style: 'grid-column:span 2;align-self:end', onclick: () => { est.filtroClave = k.clave; est.filtroProv = pv.nombre; ir('generadores'); } }, `Ver partidas ${k.clave} →`)
            : h('div', { class: 'mu', style: 'grid-column:span 2;align-self:end' }, 'Pon la clave (ej. 001) y guarda para ligar sus partidas.')),
        arch.nodo,
        h('div', { class: 'tres' },
          h('button', { class: 'btn o2 chico', onclick: subirArchivo }, 'Subir'),
          h('button', { class: 'btn o2 chico', onclick: verArchivoProv(pv) }, 'Ver archivo'),
          h('button', { class: 'btn o2 chico', onclick: async () => { const f = arch.archivo(); if (!f) return avisar('Elige primero el PDF o Excel.'); leerPresupuestoProveedor(f, pv, k, clave.value.trim()); } }, 'Leer y llenar')),
        h('details', { class: 'per' }, h('summary', {}, h('span', {}, h('b', {}, '+ Otros datos'), h('div', { class: 'mu' }, 'Plazo, garantía, condiciones…'))),
          h('div', { class: 'det' }, extras.map((x) => h('div', { class: 'mov' }, h('span', {}, x.campo), h('b', {}, x.valor))), h('div', { class: 'grid2' }, exCampo, exValor),
            h('button', { class: 'btn o2 chico', onclick: guardarTodo }, 'Guardar dato')))));
    if (est.abrirProv === pv.id) setTimeout(() => { ficha.scrollIntoView({ block: 'start' }); est.abrirProv = null; }, 80);
    return ficha;
  };
  const grupo = (g) => {
    const ps = provs.filter((p) => (p.giro || 'otro') === g);
    const nom = h('input', { placeholder: 'Nombre del proveedor' }), tel = h('input', { type: 'tel', placeholder: 'Teléfono (opcional)' });
    const pres = num('Presupuesto $ (opcional)'), clave = h('input', { placeholder: 'Clave en Generadores (opcional)' });
    return h('details', { class: 'per', open: !!est.abrirProv && ps.some((x) => x.id === est.abrirProv) }, h('summary', {}, h('b', {}, GIROS[g]), h('span', { class: 'mu', style: 'margin-left:auto' }, String(ps.length))),
      h('div', { class: 'det' }, ps.length ? h('div', { class: 'lista-prov' }, ps.map((x, i) => [i ? h('hr', { class: 'div-prov' }) : null, ficha(x)])) : null,
        h('div', { class: 'nuevo-bloque' }, h('div', { class: 'b' }, `+ Nuevo proveedor de ${GIROS[g]}`), h('div', { class: 'grid2' }, nom, tel), h('div', { class: 'grid2' }, pres, clave),
        h('button', { class: 'btn o2', onclick: guardar(async () => {
          if (!nom.value.trim()) throw new Error('Escribe el nombre.');
          const id = uuid();
          await q(sb.from('proveedores').insert({ id, empresa_id: est.empresa.id, nombre: nom.value.trim(), telefono: tel.value.trim() || null, giro: g }));
          if (n(pres.value) > 0 || clave.value.trim()) await q(sb.from('contratos_proveedor').insert({ id: uuid(), empresa_id: est.empresa.id, proyecto_id: est.proyecto.id, proveedor_id: id, presupuesto: n(pres.value), clave: clave.value.trim() || null }));
        }) }, `Agregar en ${GIROS[g]}`))));
  };
  const saldo = contratos.reduce((a, k) => a + Math.max(0, n(k.saldo)), 0);
  const caja = h('details', { class: 'per proveedores', open: est.provAbierto || !!est.abrirProv || false },
    h('summary', {}, h('span', { style: 'flex:1' }, h('b', {}, et('Proveedores')),
      h('div', { class: 'mu' }, `${provs.length} registrado(s) · ordenados por oficio`)), saldo > 0 ? h('b', { class: 'rojo' }, fmt(saldo)) : null),
    h('div', { class: 'det' }, h('div', { class: 'giros' }, Object.keys(GIROS).map(grupo)), msg));
  caja.addEventListener('toggle', () => { est.provAbierto = caja.open; });
  return caja;
}

// ───────── Personal: asistencia de la semana (lunes a sábado), raya, préstamos y lo que falta pagar ─────────
function semanaRaya() {
  const d = new Date(hoy() + 'T12:00:00');
  if (d.getDay() === 0) d.setDate(d.getDate() - 1);           // domingo: la semana que acaba de terminar
  d.setDate(d.getDate() - ((d.getDay() + 6) % 7));            // lunes
  return Array.from({ length: 6 }, (_, i) => { const x = new Date(d); x.setDate(d.getDate() + i); return x.toLocaleDateString('en-CA'); });
}
async function datosPersonal() {
  const pid = est.proyecto.id, dias = semanaRaya();
  const trab = (await q(sb.from('trabajadores').select('id,nombre,oficio,sueldo_diario').eq('empresa_id', est.empresa.id).is('archivado_en', null)))
    .filter((t) => t.sueldo_diario != null);
  const ids = trab.map((t) => t.id);
  const [asis, contratos, prest] = ids.length ? await Promise.all([
    q(sb.from('asistencias').select('trabajador_id,fecha,valor,extra').eq('proyecto_id', pid).in('fecha', dias)),
    q(sb.from('v_contratos_saldo').select('contrato_id,trabajador_id').eq('proyecto_id', pid)),
    q(sb.from('v_prestamos_saldo').select('trabajador_id,saldo').in('trabajador_id', ids)),
  ]) : [[], [], []];
  const cIds = contratos.map((c) => c.contrato_id);
  const pagos = cIds.length ? (await q(sb.from('pagos_mano_obra').select('contrato_id,tipo,monto,fecha,cancelado_en').in('contrato_id', cIds)))
    .filter((x) => !x.cancelado_en && x.tipo === 'raya' && dias.includes(x.fecha)) : [];
  const filas = trab.map((t) => {
    const mis = Object.fromEntries(asis.filter((a) => a.trabajador_id === t.id).map((a) => [a.fecha, n(a.valor)]));
    const misC = contratos.filter((c) => c.trabajador_id === t.id).map((c) => c.contrato_id);
    const extras = asis.filter((a) => a.trabajador_id === t.id).reduce((a, x) => a + n(x.extra), 0);
    const diasT = Object.values(mis).reduce((a, v) => a + v, 0), raya = diasT * n(t.sueldo_diario) + extras;
    const pagado = pagos.filter((x) => misC.includes(x.contrato_id)).reduce((a, x) => a + n(x.monto), 0);
    return { ...t, mis, extras, extraDe: Object.fromEntries(asis.filter((a) => a.trabajador_id === t.id).map((a) => [a.fecha, n(a.extra)])), contrato: misC[0] || null, dias: diasT, raya, pagado, falta: Math.max(0, raya - pagado),
      prestamo: prest.filter((x) => x.trabajador_id === t.id).reduce((a, x) => a + n(x.saldo), 0) };
  });
  return { dias, filas, falta: filas.reduce((a, f) => a + f.falta, 0), hoyTrabajan: filas.filter((f) => n(f.mis[hoy()]) > 0).length };
}
const MARCA = { 1: '✓', 0.5: '½', 0: '✗' };
function tarjetaPersonal(datos) {
  const caja = h('details', { class: 'per personal', open: est.personalAbierto || false });
  caja.addEventListener('toggle', () => { est.personalAbierto = caja.open; });
  const msg = h('p', { class: 'error' });
  const recargar = async () => { const d = await datosPersonal(); datos = d; dibujar(); };
  const hacer = (fn) => async (ev) => { msg.textContent = ''; if (ev && ev.target) ev.target.disabled = true;
    try { await fn(); await recargar(); } catch (e) { msg.textContent = mensaje(e); if (ev && ev.target) ev.target.disabled = false; } };
  const poner = (t, f, valor) => hacer(async () => {
    if (valor === null) await q(sb.from('asistencias').delete().eq('trabajador_id', t.id).eq('fecha', f));
    else await q(sb.from('asistencias').upsert({ empresa_id: est.empresa.id, proyecto_id: est.proyecto.id, trabajador_id: t.id, fecha: f, valor }, { onConflict: 'trabajador_id,fecha' }));
  })({ target: {} });
  const ponerExtra = (t, f, monto) => hacer(async () => {
    await q(sb.from('asistencias').upsert({ empresa_id: est.empresa.id, proyecto_id: est.proyecto.id, trabajador_id: t.id, fecha: f, valor: n(t.mis[f]), extra: monto }, { onConflict: 'trabajador_id,fecha' }));
  })({ target: {} });
  // Tocar un día abre las opciones: día completo, medio día, faltó o quitar.
  const marcar = (t, f) => () => {
    document.querySelectorAll('.hoja, .velo').forEach((x) => x.remove());
    const cerrar = () => { hoja.remove(); velo.remove(); };
    const velo = h('div', { class: 'velo', onclick: cerrar });
    const op = (simbolo, color, texto, valor) => h('button', { class: 'op', onclick: () => { cerrar(); poner(t, f, valor); } }, h('span', { class: 'ic2', style: 'background:' + color }, simbolo), texto);
    const hoja = h('div', { class: 'hoja', role: 'dialog', 'aria-label': 'Asistencia' }, h('div', { class: 'mu' }, `${t.nombre} · ${f}`),
      op('✓', '#2e9d57', 'Día completo', 1), op('½', '#e8891d', 'Medio día', 0.5), op('✗', '#c62828', 'Faltó', 0), op('·', '#6b7886', 'Quitar marca', null),
      h('button', { class: 'op', onclick: () => { cerrar(); const r = window.prompt(`Horas extra de ${t.nombre} el ${f} (en pesos)`, t.extraDe && t.extraDe[f] ? String(t.extraDe[f]) : ''); if (r === null) return; const m = Number(String(r).replace(/[$,\s]/g, '')); if (!(m >= 0)) return avisar('Escribe un monto en pesos.'); ponerExtra(t, f, m); } }, h('span', { class: 'ic2', style: 'background:#7b5ea7' }, '+'), 'Horas extra ($)'));
    document.body.append(velo, hoja);
  };
  const contratoDe = async (t) => {
    if (t.contrato) return t.contrato;
    const id = uuid();
    await q(sb.from('contratos_mano_obra').insert({ id, empresa_id: est.empresa.id, proyecto_id: est.proyecto.id, trabajador_id: t.id, forma_pago: 'dia', monto_contratado: 0 }));
    return id;
  };
  const pagar = (t) => hacer(async () => {
    const cajaR = await dialogoOperacion('Confirmar pago de raya', [['Proyecto', est.proyecto.nombre], ['Trabajador', t.nombre], ['Concepto', 'Raya de la semana'], ['Importe', fmt(t.falta)]]);
    if (!cajaR) throw new Error('No se registró nada.');
    await q(sb.from('pagos_mano_obra').insert({ id: uuid(), empresa_id: est.empresa.id, contrato_id: await contratoDe(t), caja_id: cajaR, tipo: 'raya', monto: t.falta, fecha: hoy() }));
  });
  const nom = h('input', { placeholder: 'Nombre' }), ofi = h('input', { placeholder: 'Oficio (peón, albañil…)' }), sueldo = h('input', { type: 'number', step: 'any', inputmode: 'decimal', placeholder: 'Sueldo por día $' });
  const diasEst = h('input', { type: 'number', step: 'any', inputmode: 'numeric', placeholder: 'Días que durará el trabajo', hidden: true });
  const base = h('select', { 'aria-label': 'Sueldo por', onchange: () => {
    sueldo.placeholder = { dia: 'Sueldo por día $', semana: 'Sueldo por semana $ (se divide entre 6 días)', proyecto: 'Total por el proyecto $' }[base.value]; diasEst.hidden = base.value !== 'proyecto';
  } }, h('option', { value: 'dia' }, 'Sueldo por día (jornada)'), h('option', { value: 'semana' }, 'Sueldo por semana'), h('option', { value: 'proyecto' }, 'Por proyecto'));
  const pQuien = h('select', {}), pMonto = h('input', { type: 'number', step: 'any', inputmode: 'decimal', placeholder: 'Monto' });
  function dibujar() {
    const { dias, filas } = datos;
    pQuien.replaceChildren(...filas.map((t) => h('option', { value: t.id }, t.nombre)));
    caja.replaceChildren(
      h('summary', {}, h('span', { style: 'flex:1' }, h('b', {}, et('Personal de obra')),
        h('div', { class: 'mu' }, `${datos.hoyTrabajan} trabajando hoy · raya de la semana ${fmt(filas.reduce((a, f) => a + f.raya, 0))}`)),
        datos.falta > 0 ? h('b', { class: 'rojo' }, fmt(datos.falta)) : h('span', { class: 'tag t1' }, 'Al corriente')),
      h('div', { class: 'det' },
        filas.length ? h('div', { style: 'overflow-x:auto' }, h('table', { class: 'raya' },
          h('thead', {}, h('tr', {}, h('th', {}, 'Nombre'), dias.map((f, i) => h('th', { class: 'c' + (f === hoy() ? ' hoy' : '') }, DIAS_SEM[i][0] + ' ' + f.slice(8))),
            ['Días', 'Extras', 'Raya', 'Préstamo', 'Pagado', 'Falta'].map((x) => h('th', { class: 'n' }, x)), h('th', {}))),
          h('tbody', {}, filas.map((t) => h('tr', {},
            h('td', {}, h('b', {}, t.nombre), h('div', { class: 'mu' }, `${t.oficio || ''} · ${fmt(t.sueldo_diario)}/día`),
              h('button', { class: 'btn-discreto', style: 'color:var(--rojo,#b3261e)', onclick: hacer(() => quitarPersona(t.id, t.nombre, t.falta)) }, 'Quitar')),
            dias.map((f) => { const v = t.mis[f]; return h('td', { class: 'c' }, h('button', { class: 'marca m' + (v === undefined ? '' : String(v).replace('.', '')), 'aria-label': `${t.nombre} ${f}`, onclick: marcar(t, f) }, v === undefined ? '·' : MARCA[v])); }),
            h('td', { class: 'n' }, cant(t.dias)), h('td', { class: 'n' }, t.extras ? fmt(t.extras) : '—'), h('td', { class: 'n' }, fmt(t.raya)), h('td', { class: 'n' }, t.prestamo ? dinero(t.prestamo) : '—'),
            h('td', { class: 'n verde' }, fmt(t.pagado)), h('td', { class: 'n' + (t.falta > 0 ? ' rojo' : '') }, fmt(t.falta)),
            h('td', {}, t.falta > 0 ? h('button', { class: 'btn chico', onclick: pagar(t) }, 'Pagar') : null)))),
          h('tfoot', {}, h('tr', { class: 'tot' }, h('td', { colspan: dias.length + 2 }, 'Total semana'), h('td', { class: 'n' }, fmt(filas.reduce((a, f) => a + f.extras, 0))), h('td', { class: 'n' }, fmt(filas.reduce((a, f) => a + f.raya, 0))),
            h('td', {}), h('td', { class: 'n' }, fmt(filas.reduce((a, f) => a + f.pagado, 0))), h('td', { class: 'n' }, fmt(datos.falta)), h('td', {}))))) 
          : h('p', { class: 'mu' }, 'Agrega a tu personal con su sueldo por día.'),
        h('p', { class: 'mu', style: 'margin:0' }, 'Toca un día y elige: completo, medio día o faltó.'),
        h('details', { class: 'per' }, h('summary', {}, h('b', { style: 'color:var(--nar)' }, '+ Agregar persona')),
          h('div', { class: 'det' }, nom, ofi, base, sueldo, diasEst, h('button', { class: 'btn', onclick: hacer(async () => {
            if (!nom.value.trim()) throw new Error('Escribe el nombre.');
            if (!(n(sueldo.value) > 0)) throw new Error('Escribe el sueldo.');
            if (base.value === 'proyecto' && !(n(diasEst.value) > 0)) throw new Error('Escribe cuántos días durará el trabajo.');
            const diario = base.value === 'semana' ? n(sueldo.value) / 6 : base.value === 'proyecto' ? n(sueldo.value) / n(diasEst.value) : n(sueldo.value); // se guarda siempre como sueldo por día
            await q(sb.from('trabajadores').insert({ id: uuid(), empresa_id: est.empresa.id, nombre: nom.value.trim(), oficio: ofi.value.trim() || null, sueldo_diario: Math.round(diario * 100) / 100 }));
            nom.value = ''; ofi.value = ''; sueldo.value = ''; diasEst.value = '';
          }) }, 'Agregar'))),
        filas.length ? h('details', { class: 'per' }, h('summary', {}, h('b', { style: 'color:var(--nar)' }, '+ Préstamo o adelanto')),
          h('div', { class: 'det' }, h('div', { class: 'grid2' }, pQuien, pMonto), h('button', { class: 'btn', onclick: hacer(async () => {
            if (!(n(pMonto.value) > 0)) throw new Error('Escribe el monto.');
            const cajaP = await dialogoOperacion('Confirmar préstamo', [['Proyecto', est.proyecto.nombre], ['Trabajador', (pQuien.selectedOptions[0] || {}).textContent || ''], ['Concepto', 'Préstamo o adelanto'], ['Importe', fmt(n(pMonto.value))]]);
            if (!cajaP) throw new Error('No se registró nada.');
            await q(sb.from('prestamos').insert({ empresa_id: est.empresa.id, trabajador_id: pQuien.value, proyecto_id: est.proyecto.id, caja_id: cajaP, tipo: 'prestamo', monto: n(pMonto.value) }));
            pMonto.value = '';
          }) }, 'Registrar préstamo'))) : null,
        msg));
  }
  dibujar();
  return caja;
}

// Selector de proyecto con menú propio de la app: primero "+ Nuevo proyecto", luego los proyectos. Elegir uno lo abre en la pantalla actual.
function selectorProyectos(texto) {
  const menuP = h('div', { class: 'menu-proy', hidden: true, role: 'menu' },
    h('button', { role: 'menuitem', class: 'nuevo', onclick: () => { menuP.hidden = true; ir('nuevoProyecto'); } }, '+ Nuevo proyecto'),
    est.proyectos.map((p) => h('button', { role: 'menuitem', class: p.id === est.proyecto.id ? 'on' : '', onclick: () => { menuP.hidden = true; if (p.id !== est.proyecto.id) { guardado.set('proyecto', p.id); arrancar(); } } },
      h('span', {}, p.nombre), p.id === est.proyecto.id ? h('span', {}, '✓') : null)));
  const btnP = h('button', { class: 'sel-proy', 'aria-haspopup': 'menu', onclick: (e) => {
    e.stopPropagation();
    document.querySelectorAll('.menu-proy').forEach((m) => { if (m !== menuP) m.remove(); });
    if (menuP.parentNode !== document.body) document.body.append(menuP);
    const r = btnP.getBoundingClientRect(); menuP.style.top = r.bottom + 6 + 'px'; menuP.style.left = Math.max(12, r.left) + 'px';
    menuP.hidden = !menuP.hidden;
  } }, texto, h('span', { class: 'flecha', 'aria-hidden': 'true' }, '⌄'));
  return h('div', { class: 'proy-wrap' }, btnP);
}

// ───────── Utilidad: precio de venta − lo gastado (compras + mano de obra + proveedores) ─────────
async function datosUtilidad() {
  const opc = (p) => q(p).catch(() => []), ids = est.proyectos.map((p) => p.id);
  const [fins, mo, prov] = await Promise.all([
    opc(sb.from('v_proyecto_finanzas').select('proyecto_id,comprometido').in('proyecto_id', ids)),
    opc(sb.from('v_contratos_saldo').select('proyecto_id,pagado').in('proyecto_id', ids)),
    opc(sb.from('v_contratos_proveedor').select('proyecto_id,pagado').in('proyecto_id', ids)),
  ]);
  const suma = (xs, pid, k) => xs.filter((x) => x.proyecto_id === pid).reduce((a, x) => a + n(x[k]), 0);
  const filas = est.proyectos.map((p) => {
    const costo = suma(fins, p.id, 'comprometido') + suma(mo, p.id, 'pagado') + suma(prov, p.id, 'pagado'), venta = n(p.precio_venta);
    return { id: p.id, nombre: p.nombre, venta, costo, utilidad: venta - costo, pct: venta > 0 ? (100 * (venta - costo)) / venta : null, meta: p.utilidad_meta == null ? null : n(p.utilidad_meta) };
  });
  const conVenta = filas.filter((f) => f.venta > 0), ventaT = conVenta.reduce((a, f) => a + f.venta, 0), utilT = conVenta.reduce((a, f) => a + f.utilidad, 0);
  const conMeta = conVenta.filter((f) => f.meta != null), metaT = conMeta.length ? conMeta.reduce((a, f) => a + f.meta, 0) + conVenta.filter((f) => f.meta == null).reduce((a, f) => a + Math.max(0, f.utilidad), 0) : null;
  return { costoT: filas.reduce((a, f) => a + f.costo, 0), ventaT, metaT, filas, obra: filas.find((f) => f.id === est.proyecto.id), pctTotal: ventaT > 0 ? (100 * utilT) / ventaT : null, utilTotal: utilT, hayVenta: conVenta.length > 0 };
}
const verUtilidad = () => guardado.get('verUtilidad') !== false;
// Tira chica al pie de la franja azul de Inicio: % total, % de esta obra, utilidad general y el ojito para ocultarla.
// Interruptor: línea vertical = cifras visibles, horizontal = ocultas.
const ojoSvg = (abierto) => { const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg'); svg.setAttribute('viewBox', '0 0 32 24'); svg.setAttribute('width', '28'); svg.setAttribute('height', '21');
  svg.innerHTML = abierto ? '<path d="M16 2v20" stroke="currentColor" stroke-width="2.6" stroke-linecap="round"/>' : '<path d="M4 12h24" stroke="currentColor" stroke-width="2.6" stroke-linecap="round"/>';
  return svg; };
const MONTOS_UT = { ninguno: 'Solo porcentaje', utilidad: 'Porcentaje + utilidad $', gasto: 'Porcentaje + gasto total $' };
const modoMonto = () => (MONTOS_UT[guardado.get('utilMonto')] ? guardado.get('utilMonto') : 'utilidad');
function tiraUtilidad(d) {
  const enc = document.getElementById('enc'); if (!enc || !d) return;
  const viejo = document.getElementById('utilidad-tira'); if (viejo) viejo.remove();
  const visible = verUtilidad(), oculto = ''; // ocultos: solo queda el recuadro, sin cifras ni barra (se guarda aunque cierres la app)
  // Barra: margen de utilidad (0–100 %). Verde si alcanza la utilidad planeada; roja si va por debajo.
  const tarjeta = (titulo, pct, pesos, metaPct, conBarra) => {
    const pv = h('b', {}, visible ? (pct == null ? '—' : '0%') : oculto), pz = pesos == null ? null : h('span', { class: 'ut-pesos' }, visible ? (pesos < 0 ? '−$' : '$') + Math.round(Math.abs(pesos)).toLocaleString('es-MX') : oculto);
    const barra = conBarra ? h('i', { style: 'width:0' }) : null;
    // Color dinámico: rojo oscuro al inicio, aclarándose hasta verde conforme se acerca a la utilidad planeada (o 30 % si no hay plan).
    const meta = metaPct > 0 ? metaPct : 30, colorBarra = (v) => { const t = Math.max(0, Math.min(1, v / meta)); return `hsl(${Math.round(130 * t)}, 70%, ${Math.round(24 + 31 * t)}%)`; };
    if (pct != null) { const t0 = performance.now(), sub = (tt) => { const k = Math.min(1, (tt - t0) / 900); if (visible) pv.textContent = Math.round(pct * k) + '%';
      if (barra) { barra.style.width = Math.max(0, Math.min(100, pct * k)) + '%'; barra.style.background = colorBarra(pct * k); } if (k < 1) requestAnimationFrame(sub); }; requestAnimationFrame(sub); }
    if (!visible) return h('div', { class: 'ut-c ut-mini' }, barra ? h('div', { class: 'ut-bar' }, barra) : null); // ojo cerrado: solo la barra
    return h('div', { class: 'ut-c' }, h('div', { class: 'ut-l' }, h('span', { class: 'ut-t' }, titulo), pv), h('div', { class: 'ut-l2' }, barra ? h('div', { class: 'ut-bar' }, barra) : null, pz));
  };
  const modo = modoMonto(), o = d.obra, metaO = o && o.meta != null && o.venta > 0 ? (100 * o.meta) / o.venta : null;
  const metaT = d.ventaT > 0 && d.metaT != null ? (100 * d.metaT) / d.ventaT : null;
  const tira = h('div', { id: 'utilidad-tira' },
    [
      tarjeta('Esta obra', o ? o.pct : null, modo === 'gasto' ? (o ? o.costo : null) : (modo === 'utilidad' && o && o.venta > 0 ? o.utilidad : null), metaO, true),
      tarjeta('General', d.pctTotal, modo === 'gasto' ? d.costoT : (modo === 'utilidad' && d.hayVenta ? d.utilTotal : null), metaT, true)],
    h('button', { class: 'ojo-ut', 'aria-label': visible ? 'Ocultar cifras de utilidad' : 'Mostrar cifras de utilidad', onclick: (e) => { e.stopPropagation(); guardado.set('verUtilidad', !visible); tiraUtilidad(d); } }, ojoSvg(visible)),
    h('button', { class: 'ojo-ut flecha-ut', 'aria-label': 'Elegir qué se muestra de la utilidad', onclick: () => ir('utilidad') }, '›'));
  enc.classList.add('con-ut');
  $app.prepend(tira);
}
// Una obra: venta, utilidad planeada ($ ↔ %) editables; gastado y utilidad real se calculan.
function filaUtilidad(f) {
  const venta = h('input', { type: 'number', step: 'any', inputmode: 'decimal', placeholder: '$0', value: f.venta || '' });
  const meta = h('input', { type: 'number', step: 'any', inputmode: 'decimal', placeholder: '$0', value: f.meta == null ? '' : f.meta });
  const pct = h('input', { type: 'number', step: 'any', inputmode: 'decimal', placeholder: '0%', value: f.meta != null && f.venta > 0 ? Math.round((1000 * f.meta) / f.venta) / 10 : '' });
  const real = h('b', {}), costoMax = h('span', { class: 'mu' });
  const calc = () => { const v = n(venta.value), r = v - f.costo; real.textContent = v ? fmt(r) + (v > 0 ? ` (${Math.round((100 * r) / v)}%)` : '') : '—'; real.className = r >= 0 ? 'verde' : 'rojo';
    costoMax.textContent = v && meta.value !== '' ? `Para lograrlo puedes gastar hasta ${fmt(v - n(meta.value))}` : ''; };
  venta.oninput = () => { if (pct.value !== '') meta.value = Math.round(n(venta.value) * n(pct.value)) / 100; calc(); };
  meta.oninput = () => { pct.value = n(venta.value) > 0 && meta.value !== '' ? Math.round((1000 * n(meta.value)) / n(venta.value)) / 10 : ''; calc(); };
  pct.oninput = () => { meta.value = pct.value === '' ? '' : Math.round(n(venta.value) * n(pct.value)) / 100; calc(); };
  calc();
  const msg = h('p', { class: 'error' });
  return h('div', { class: 'c ut-obra' }, h('b', {}, f.nombre),
    h('div', { class: 'tres' }, h('label', {}, 'Venta', venta), h('label', {}, 'Utilidad planeada', meta), h('label', {}, '%', pct)),
    h('div', { class: 'mov' }, h('span', {}, 'Gastado'), h('b', {}, fmt(f.costo))),
    h('div', { class: 'mov' }, h('span', {}, 'Utilidad real hoy'), real), costoMax, msg,
    h('button', { class: 'btn o2 chico', onclick: async (ev) => {
      msg.textContent = ''; ev.target.disabled = true;
      try {
        const cambios = { precio_venta: n(venta.value) > 0 ? n(venta.value) : null, utilidad_meta: meta.value === '' ? null : n(meta.value) };
        await q(sb.from('proyectos').update(cambios).eq('id', f.id));
        const pr = est.proyectos.find((x) => x.id === f.id); if (pr) Object.assign(pr, cambios);
        if (est.proyecto && est.proyecto.id === f.id) Object.assign(est.proyecto, cambios);
        avisar('Guardado'); pantallaUtilidad();
      } catch (e) { msg.textContent = mensaje(e); ev.target.disabled = false; }
    } }, 'Guardar'));
}
async function pantallaUtilidad() {
  const d = await datosUtilidad(), visible = verUtilidad();
  const oc = (x) => (visible ? x : '•••');
  pintar('Utilidad', est.empresa.nombre,
    h('div', { class: 'c row' }, h('span', {}, h('b', {}, 'Cifras de utilidad en Inicio'), h('div', { class: 'mu' }, visible ? 'Se ven arriba en Inicio' : 'Ocultas: solo se ve la barra')),
      h('button', { class: 'btn ' + (visible ? 'o2' : '') + ' chico', onclick: () => { guardado.set('verUtilidad', !visible); pantallaUtilidad(); } }, visible ? 'Desactivar' : 'Activar')),
    h('div', { class: 'c', style: 'display:grid;gap:8px' }, h('b', {}, 'Qué se ve en las tarjetas de Inicio'),
      h('div', { class: 'pestanas', style: 'flex-wrap:wrap' }, Object.keys(MONTOS_UT).map((k) => h('button', { class: modoMonto() === k ? 'on' : '', onclick: () => { guardado.set('utilMonto', k); pantallaUtilidad(); } }, MONTOS_UT[k]))),
      h('div', { class: 'mu' }, 'El porcentaje siempre aparece. El monto es opcional y se cambia al instante.')),
    h('div', { class: 'kpis' },
      h('div', { class: 'kpi' }, h('div', { class: 't' }, 'Utilidad total'), h('div', { class: 'v' }, oc(d.pctTotal == null ? '—' : Math.round(d.pctTotal) + '%'))),
      h('div', { class: 'kpi' }, h('div', { class: 't' }, 'Esta obra'), h('div', { class: 'v' }, oc(d.obra && d.obra.pct != null ? Math.round(d.obra.pct) + '%' : '—'))),
      h('div', { class: 'kpi' }, h('div', { class: 't' }, 'General'), h('div', { class: 'v' }, oc(fmt(d.utilTotal))))),
    d.filas.map(filaUtilidad),
    h('p', { class: 'mu' }, 'Escribe la venta y la utilidad que planeas ($ o %); se calculan entre sí. Gastado = compras + mano de obra pagada + pagos a proveedores.'));
}

// ───────── Leer el presupuesto de un proveedor (Excel o PDF) y proponerlo para aprobar ─────────
const cargarScript = (src) => new Promise((ok, mal) => { const sc = document.createElement('script'); sc.src = src; sc.onload = ok; sc.onerror = () => mal(new Error('No se pudo cargar el lector. Revisa tu señal.')); document.head.append(sc); });
const aNumero = (v) => { if (typeof v === 'number') return v; const t = String(v == null ? '' : v).replace(/[$\s,]/g, ''); return /^-?\d+(\.\d+)?$/.test(t) ? Number(t) : null; };
// Filas de una hoja (arreglos de celdas) → partidas, total y anticipo.
function analizarFilas(filas) {
  const txt = (c) => sinAcentos(String(c == null ? '' : c)).trim();
  let cab = -1, col = {};
  for (let r = 0; r < Math.min(filas.length, 40) && cab < 0; r++) {
    const fila = (filas[r] || []).map(txt), idx = (re) => fila.findIndex((c) => re.test(c));
    const d = idx(/concepto|descrip|partida/), imp = fila.map((c, i) => (/importe|total|monto|subtotal/.test(c) ? i : -1)).filter((i) => i >= 0).pop();
    if (d >= 0 && (imp != null || idx(/precio|p\.?\s*u|unitario/) >= 0)) {
      cab = r; col = { d, u: idx(/^unid|^u\.?$|unidad/), c: idx(/cant/), pu: idx(/precio|p\.?\s*u|unitario/), imp: imp == null ? -1 : imp };
    }
  }
  const partidas = []; let total = null, anticipo = null;
  filas.forEach((f, r) => {
    const t = (f || []).map(txt).join(' '), nums = (f || []).map(aNumero).filter((x) => x != null);
    if (/anticipo/.test(t) && nums.length) anticipo = nums[nums.length - 1];
    if (/\btotal\b/.test(t) && !/subtotal/.test(t) && nums.length) total = nums[nums.length - 1];
    if (cab < 0 || r <= cab) return;
    const desc = String((f || [])[col.d] == null ? '' : f[col.d]).trim();
    if (!desc || /^(sub)?total|^iva|anticipo/i.test(sinAcentos(desc))) return;
    const cant = col.c >= 0 ? aNumero(f[col.c]) : null, pu = col.pu >= 0 ? aNumero(f[col.pu]) : null, imp = col.imp >= 0 ? aNumero(f[col.imp]) : null;
    const importe = imp != null ? imp : (cant != null && pu != null ? cant * pu : null);
    if (importe == null || importe === 0) return;
    partidas.push({ descripcion: desc, unidad: col.u >= 0 && f[col.u] != null ? String(f[col.u]).trim() || null : null,
      cantidad: cant != null && cant > 0 ? cant : 1, precio_unitario: pu != null && cant != null && cant > 0 ? pu : importe, importe });
  });
  const suma = partidas.reduce((a, x) => a + x.importe, 0);
  return { partidas, total: total != null ? total : (suma || null), anticipo };
}
// Texto de un PDF → total y anticipo (las partidas de PDF varían mucho; se revisan a mano).
function analizarTexto(texto) {
  const lineas = texto.split(/\n/), monto = (l) => { const m = l.match(/\$?\s*\d{1,3}(?:,\d{3})*(?:\.\d+)?|\$?\s*\d+(?:\.\d+)?/g); return m ? aNumero(m[m.length - 1]) : null; };
  let total = null, anticipo = null;
  lineas.forEach((l) => { const t = sinAcentos(l); if (/\btotal\b/.test(t) && !/subtotal/.test(t) && monto(l) != null) total = monto(l); if (/anticipo/.test(t) && monto(l) != null) anticipo = monto(l); });
  return { partidas: [], total, anticipo };
}
async function leerArchivoPresupuesto(f) {
  const nombre = f.name.toLowerCase(), buf = await f.arrayBuffer();
  if (/\.(xlsx|xls|csv)$/.test(nombre)) {
    if (!window.XLSX) await cargarScript('https://cdnjs.cloudflare.com/ajax/libs/xlsx/0.18.5/xlsx.full.min.js');
    const lib = window.XLSX.read(buf, { type: 'array' }), hoja = lib.Sheets[lib.SheetNames[0]];
    return analizarFilas(window.XLSX.utils.sheet_to_json(hoja, { header: 1, raw: true }));
  }
  if (/\.pdf$/.test(nombre)) {
    if (!window.pdfjsLib) await cargarScript('https://cdnjs.cloudflare.com/ajax/libs/pdf.js/3.11.174/pdf.min.js');
    window.pdfjsLib.GlobalWorkerOptions.workerSrc = 'https://cdnjs.cloudflare.com/ajax/libs/pdf.js/3.11.174/pdf.worker.min.js';
    const doc = await window.pdfjsLib.getDocument({ data: buf }).promise; let texto = '';
    for (let i = 1; i <= doc.numPages; i++) {
      const c = await (await doc.getPage(i)).getTextContent(); let y = null;
      c.items.forEach((it) => { const yy = Math.round(it.transform[5]); texto += (y !== null && yy !== y ? '\n' : ' ') + it.str; y = yy; }); texto += '\n';
    }
    return analizarTexto(texto);
  }
  throw new Error('Para leerlo, sube un Excel (.xlsx, .xls, .csv) o un PDF.');
}
async function leerPresupuestoProveedor(f, pv, k, clave) {
  avisar('Leyendo el archivo…');
  let r; try { r = await leerArchivoPresupuesto(f); } catch (e) { return avisar(mensaje(e)); }
  const pres = h('input', { type: 'number', step: 'any', value: r.total != null ? r.total : (k ? k.presupuesto : '') });
  const ant = h('input', { type: 'number', step: 'any', value: r.anticipo != null ? r.anticipo : (k ? k.anticipo : '') });
  const cl = h('input', { value: clave || (k && k.clave) || '', placeholder: 'Clave para sus partidas (ej. 001)' });
  const crear = h('input', { type: 'checkbox', checked: r.partidas.length > 0 });
  const velo = h('div', { class: 'velo' }), msg = h('p', { class: 'error' });
  const cerrar = () => { panel.remove(); velo.remove(); };
  const panel = h('div', { class: 'mapa-panel', role: 'dialog', 'aria-label': 'Revisar presupuesto leído', style: 'grid-template-rows:auto;align-content:start;overflow:auto' },
    h('b', {}, `Esto leí del presupuesto de ${pv.nombre}. Revisa antes de aprobar:`),
    h('div', { class: 'grid2' }, h('label', {}, 'Presupuesto total', pres), h('label', {}, 'Anticipo', ant)),
    r.partidas.length ? [h('div', { class: 'mu' }, `${r.partidas.length} partida(s) encontradas:`),
      h('div', { style: 'max-height:200px;overflow:auto;border:1px solid var(--borde);border-radius:8px' }, r.partidas.slice(0, 50).map((x) => h('div', { class: 'mov', style: 'padding:6px 8px' }, h('span', {}, x.descripcion, h('div', { class: 'mu' }, `${cant(x.cantidad)} ${x.unidad || ''} × ${fmt(x.precio_unitario)}`)), dinero(x.importe)))),
      h('label', { style: 'display:flex;gap:8px;align-items:center' }, crear, 'Crear estas partidas en Generadores'), cl]
      : h('p', { class: 'mu' }, 'No encontré partidas (en PDF solo leo totales). Puedes capturarlas en Generadores.'),
    msg,
    h('div', { class: 'grid2' }, h('button', { class: 'btn o2', onclick: cerrar }, 'Cancelar'), h('button', { class: 'btn', onclick: async (ev) => {
      ev.target.disabled = true; msg.textContent = '';
      try {
        const clave2 = cl.value.trim() || null;
        const difL = n(ant.value) - (k ? n(k.anticipo) : 0);
        let cajaL = null;
        if (difL > 0) {
          cajaL = await dialogoOperacion('Confirmar anticipo', [['Proyecto', est.proyecto.nombre], ['Proveedor', pv.nombre], ['Concepto', 'Anticipo'], ['Importe', fmt(difL)]]);
          if (!cajaL) throw new Error('No se guardó nada: elige la caja del anticipo.');
        }
        let kid = k && k.contrato_id;
        if (kid) await q(sb.from('contratos_proveedor').update({ presupuesto: n(pres.value), clave: clave2 || (k && k.clave) || null }).eq('id', kid));
        else { kid = uuid(); await q(sb.from('contratos_proveedor').insert({ id: kid, empresa_id: est.empresa.id, proyecto_id: est.proyecto.id, proveedor_id: pv.id, presupuesto: n(pres.value), clave: clave2 })); }
        const dif = n(ant.value) - (k ? n(k.anticipo) : 0);
        if (dif > 0) await q(sb.from('pagos').insert({ id: uuid(), empresa_id: est.empresa.id, proyecto_id: est.proyecto.id, monto: dif, metodo: 'efectivo', caja_id: cajaL, contrato_proveedor_id: kid, referencia: 'anticipo' }));
        if (crear.checked && r.partidas.length) {
          if (!clave2) throw new Error('Pon una clave para sus partidas (ej. 001).');
          const ps = await q(sb.from('presupuestos').select('id,version,estado').eq('proyecto_id', est.proyecto.id).is('archivado_en', null).order('version', { ascending: false }));
          let presId = (ps.find((x) => x.estado === 'borrador') || {}).id;
          if (!presId) { presId = uuid(); await q(sb.from('presupuestos').insert({ id: presId, empresa_id: est.empresa.id, proyecto_id: est.proyecto.id, version: n(ps[0] && ps[0].version) + 1, nombre: 'Presupuesto' })); }
          await q(sb.from('partidas').insert(r.partidas.map((x, i) => ({ id: uuid(), empresa_id: est.empresa.id, presupuesto_id: presId, clave: `${clave2}.${i + 1}`,
            descripcion: x.descripcion, unidad: x.unidad, cantidad: x.cantidad, precio_unitario: Math.max(0, x.precio_unitario), orden: 1000 + i }))));
        }
        cerrar(); avisar('Presupuesto de ' + pv.nombre + ' guardado'); est.abrirProv = pv.id; ir('inicio');
      } catch (e) { msg.textContent = mensaje(e); ev.target.disabled = false; }
    } }, 'Aprobar y llenar')));
  document.body.append(velo, panel);
}
window.__pruebas = { analizarFilas, analizarTexto, interpretarVoz: (t) => interpretarVoz(t) };

// Un concepto con su costo; al abrirlo carga y muestra cada compra y pago de mano de obra que lo forman.
async function gastosDeConcepto(pid, conceptoId) {
  const delConcepto = (p) => conceptoId ? p.eq('concepto_id', conceptoId) : p.is('concepto_id', null);
  const [compras, contratos, provs, trabs] = await Promise.all([
    q(sb.from('compras').select('id,fecha,folio,notas,proveedor_id,precios_incluyen_iva,tasa_iva').eq('proyecto_id', pid).neq('estado', 'cancelada')),
    q(sb.from('contratos_mano_obra').select('id,trabajador_id').eq('proyecto_id', pid)),
    q(sb.from('proveedores').select('id,nombre').eq('empresa_id', est.empresa.id)),
    q(sb.from('trabajadores').select('id,nombre').eq('empresa_id', est.empresa.id)),
  ]);
  const compra = Object.fromEntries(compras.map((c) => [c.id, c])), prov = Object.fromEntries(provs.map((x) => [x.id, x.nombre]));
  const trab = Object.fromEntries(trabs.map((x) => [x.id, x.nombre])), quien = Object.fromEntries(contratos.map((k) => [k.id, trab[k.trabajador_id]]));
  const [lineas, pagos] = await Promise.all([
    compras.length ? q(delConcepto(sb.from('compra_lineas').select('compra_id,descripcion,cantidad,unidad,importe')).in('compra_id', Object.keys(compra)).is('cancelado_en', null)) : [],
    contratos.length ? q(delConcepto(sb.from('pagos_mano_obra').select('fecha,contrato_id,tipo,monto,notas')).in('contrato_id', Object.keys(quien)).is('cancelado_en', null)) : [],
  ]);
  return [
    ...lineas.map((l) => { const c = compra[l.compra_id]; return { fecha: c.fecha, tipo: 'Compra', que: l.descripcion || 'Compra',
      monto: Math.round(n(l.importe) * (c.precios_incluyen_iva ? 1 : 1 + n(c.tasa_iva)) * 100) / 100,
      datos: [prov[c.proveedor_id] || 'Sin proveedor', n(l.cantidad) !== 1 ? cant(l.cantidad) + ' ' + (l.unidad || '') : null, c.folio ? 'Folio ' + c.folio : null, c.notas] }; }),
    ...pagos.map((x) => ({ fecha: x.fecha, tipo: 'Mano de obra', que: quien[x.contrato_id] || 'Persona', monto: n(x.monto), datos: [x.tipo, x.notas] })),
  ].sort((a, b) => String(b.fecha).localeCompare(String(a.fecha)));
}
function conceptoDesplegable(c, pid) {
  const det = h('div', { class: 'det' });
  let cargado = false;
  const cargar = async () => {
    if (cargado) return; cargado = true;
    det.replaceChildren(h('p', { class: 'mu' }, 'Cargando gastos…'));
    try {
      const gastos = await gastosDeConcepto(pid, c.concepto_id);
      det.replaceChildren(...(gastos.length ? gastos.map((g) => h('div', { class: 'mov' },
        h('span', {}, h('b', {}, g.que), h('div', { class: 'mu' }, `${fechaCorta(g.fecha)} · ${g.tipo}`), h('div', { class: 'mu' }, g.datos.filter(Boolean).join(' · '))), dinero(g.monto)))
        : [h('p', { class: 'mu' }, 'Sin gastos todavía.')]),
      h('div', { class: 'row' }, h('b', {}, `Total · ${gastos.length} gasto(s)`), dinero(gastos.reduce((s, g) => s + g.monto, 0), 'b')));
    } catch (e) { cargado = false; det.replaceChildren(h('p', { class: 'error' }, mensaje(e)), h('button', { class: 'btn o2 chico', onclick: cargar }, 'Reintentar')); }
  };
  return h('details', { class: 'per', ontoggle: (ev) => { if (ev.target.open) cargar(); } },
    h('summary', {}, h('span', {}, h('b', {}, c.concepto), h('div', { class: 'mu' }, [ETAPAS[c.etapa], c.costo_m2 != null ? fmt(c.costo_m2) + ' / m²' : null].filter(Boolean).join(' · '))),
      h('span', { class: 'df' }, dinero(c.costo, 'b'), n(c.presupuesto) ? h('div', { class: 'mu' }, 'de ' + fmt(c.presupuesto)) : null)), det);
}

// ───────── Inicio ─────────
async function pantallaInicio() {
  const __v = est.vista; // si cambias de pantalla mientras carga, esta ya no se pinta
  const pid = est.proyecto.id;
  const [fin, cajas, cambios, compras, provs, etapas, conceptos, personas, avProy, tramites, contratosProv] = await Promise.all([
    q(sb.from('v_proyecto_finanzas').select('*').eq('proyecto_id', pid).maybeSingle()),
    q(sb.from('v_cajas_saldo').select('*').eq('empresa_id', est.empresa.id)),
    q(sb.from('cambios').select('id,descripcion,importe,estado').eq('proyecto_id', pid).is('archivado_en', null).order('creado_en', { ascending: false }).limit(6)),
    q(sb.from('v_compras_resumen').select('*').eq('proyecto_id', pid).order('fecha', { ascending: false }).limit(8)),
    q(sb.from('proveedores').select('id,nombre,giro,telefono').is('archivado_en', null).eq('empresa_id', est.empresa.id)).catch(() => q(sb.from('proveedores').select('id,nombre').eq('empresa_id', est.empresa.id))),
    q(sb.from('v_costo_etapa').select('*').eq('proyecto_id', pid)),
    q(sb.from('v_costo_concepto').select('*').eq('proyecto_id', pid)),
    q(sb.from('v_contratos_saldo').select('falta,finiquitado').eq('proyecto_id', pid)).catch(() => []), // sin la 004 aplicada no truena
    q(sb.from('v_avance_proyecto').select('avance_real').eq('proyecto_id', pid).maybeSingle()).catch(() => null), // sin la 005 tampoco
    q(sb.from('tramites_obra').select('tipo,nombre,estado,fecha_vencimiento').eq('proyecto_id', pid).is('archivado_en', null)).catch(() => []),
    q(sb.from('v_contratos_proveedor').select('*').eq('proyecto_id', pid)).catch(() => []),
  ]);
  const personal = await datosPersonal().catch(() => null);
  const faltaManoObra = personas.filter((p) => !p.finiquitado).reduce((s, p) => s + Math.max(0, n(p.falta)), 0)
    + contratosProv.reduce((s, k) => s + Math.max(0, n(k.saldo)), 0); // incluye saldo con proveedores por presupuesto
  const lineas = compras.length ? await q(sb.from('compra_lineas').select('compra_id,descripcion,local_id').in('compra_id', compras.map((c) => c.compra_id))) : [];
  const f = fin || {}, prov = Object.fromEntries(provs.map((p) => [p.id, p.nombre]));
  const linea1 = (id) => lineas.find((l) => l.compra_id === id) || {};
  const kpi = (t, v, ayuda, cls = '', barra = null) => h('div', { class: 'kpi ' + cls }, h('div', { class: 't' }, t), h('div', { class: 'v' }, dinero(v)),
    barra != null ? h('div', { class: 'barra' }, h('i', { style: `width:${Math.max(0, Math.min(100, barra))}%` })) : null, ayuda ? h('div', { class: 't' }, ayuda) : null);
  const vigente = n(f.presupuesto_vigente), disponible = vigente - n(f.comprometido);
  // Avance de obra: rojo → naranja → amarillo → verde. Sale del calendario de obra.
  const avance = Math.round(n(avProy && avProy.avance_real));
  const colorAvance = avance < 25 ? 'var(--rojo)' : avance < 50 ? 'var(--nar)' : avance < 75 ? '#d4a106' : 'var(--verde)';
  // Solo indicador (no abre nada): la barra se llena y el número sube al entrar.
  const numAv = h('div', { class: 'v', style: `color:${colorAvance}` }, '0%'), barraAv = h('i', { class: 'llenar', style: `width:0;background:${colorAvance}` });
  const kpiAvance = h('div', { class: 'kpi' }, h('div', { class: 't' }, et('Avance de obra')), numAv, h('div', { class: 'barra' }, barraAv),
    h('div', { class: 't' }, avProy ? 'promedio por concepto' : 'sin registros aún'));
  requestAnimationFrame(() => requestAnimationFrame(() => { barraAv.style.width = avance + '%'; }));
  const t0 = performance.now(), subir = (t) => { const k = Math.min(1, (t - t0) / 900); numAv.textContent = Math.round(avance * k) + '%'; if (k < 1) requestAnimationFrame(subir); };
  requestAnimationFrame(subir);

  // Lo que requiere atención (todo sale de datos reales).
  const alertas = [];
  cajas.filter((c) => n(c.saldo) < 0).forEach((c) => alertas.push(['', c.nombre, dinero(c.saldo), 'cajas']));
  const pend = cambios.filter((c) => c.estado === 'pendiente');
  if (pend.length) alertas.push(['am', `${pend.length} cambio(s) por aprobar`, dinero(f.cambios_pendientes), 'inicio']);
  const porPagar = compras.filter((c) => n(c.por_pagar) > 0);
  if (porPagar.length) alertas.push(['am', `${porPagar.length} compra(s) por pagar`, dinero(porPagar.reduce((s, c) => s + n(c.por_pagar), 0)), 'inicio']);
  const anticipos = compras.filter((c) => n(c.anticipo_sin_recibir) > 0);
  if (anticipos.length) alertas.push(['am', `${anticipos.length} anticipo(s) sin recibir`, dinero(anticipos.reduce((s, c) => s + n(c.anticipo_sin_recibir), 0)), 'inicio']);
  if (vigente > 0 && disponible < 0) alertas.push(['', 'Comprometido arriba del presupuesto', dinero(disponible), 'inicio']);
  if (personal && [4, 5, 6].includes(new Date().getDay()) && personal.falta > 0)
    alertas.push(['am', `Para el sábado necesitas ${fmt(personal.falta)} para las rayas`, dinero(personal.falta), 'inicio']);
  tramites.filter((t) => t.estado === 'aprobado' && t.fecha_vencimiento && t.fecha_vencimiento <= new Date(Date.now() + 30 * 864e5).toLocaleDateString('en-CA'))
    .forEach((t) => alertas.push([t.fecha_vencimiento < hoy() ? '' : 'am', `${t.tipo === 'otro' ? t.nombre : (TRAMITES[t.tipo] || [''])[0]} ${t.fecha_vencimiento < hoy() ? 'vencido' : 'por vencer'}`, fechaCorta(t.fecha_vencimiento), 'tramites']));

  // Costo por metro cuadrado de construcción.
  const m2 = n(est.proyecto.m2_construccion);
  const porM2 = (v) => m2 > 0 ? dinero(n(v) / m2, 'b') : h('span', { class: 'mu' }, '—');
  const porEtapa = Object.keys(ETAPAS).map((k) => etapas.find((e) => e.etapa === k)).filter((e) => e && (n(e.costo) || n(e.presupuesto)));
  const grafica = h('div', { class: 'c' }, h('h3', {}, 'Costo por m² de construcción'),
    m2 > 0 ? h('div', { class: 'mov' }, h('span', {}, 'Construcción'), h('b', {}, cant(m2) + ' m²'))
      : h('div', { class: 'al am', onclick: () => ir('proyectos') }, ic('alerta'), 'Captura los m² de construcción en Proyectos'),
    h('div', { class: 'mov' }, h('b', {}, 'Total gastado (comprometido)'), h('span', {}, dinero(f.comprometido, 'b'), m2 > 0 ? h('div', { class: 'mu' }, fmt(n(f.comprometido) / m2) + ' / m²') : null)),
    porEtapa.map((e) => h('div', { class: 'mov' }, h('span', {}, ETAPAS[e.etapa]),
      h('span', { style: 'text-align:right' }, dinero(e.costo), m2 > 0 ? h('div', { class: 'mu' }, fmt(e.costo_m2) + ' / m²') : null))),
    m2 > 0 ? h('div', { class: 'mov' }, h('span', { class: 'mu' }, 'Pagado por m²'), porM2(f.pagado)) : null);
  const conCosto = conceptos.filter((c) => n(c.costo) || n(c.presupuesto)).sort((a2, b2) => a2.orden - b2.orden);
  const tablaConceptos = conCosto.length ? h('div', { class: 'c', style: 'display:grid;gap:8px' }, h('h3', { style: 'margin:0' }, 'Costo por concepto'),
    h('p', { class: 'mu', style: 'margin:0' }, 'Toca un concepto para ver cada gasto.'), conCosto.map((c) => conceptoDesplegable(c, pid))) : null;

  const estadoCompra = (c) => n(c.anticipo_sin_recibir) > 0 ? ['Anticipo', 't3'] : n(c.por_pagar) <= 0 ? ['Pagada', 't1'] : n(c.pagado) !== 0 ? ['Pago parcial', 't2'] : ['Por pagar', 't4'];
  const suma = (k) => compras.reduce((s, c) => s + n(c[k]), 0);
  const tabla = compras.length ? h('div', { class: 'c solo-pc', style: 'overflow-x:auto' }, h('h3', {}, 'Compras recientes'), h('table', {},
    h('thead', {}, h('tr', {}, ['Fecha', 'Proveedor', 'Concepto', 'Local'].map((x) => h('th', {}, x)), ['Comprometido', 'Recibido', 'Pagado', 'Por pagar'].map((x) => h('th', { class: 'n' }, x)), h('th', {}, 'Estado'))),
    h('tbody', {}, compras.map((c) => { const l = linea1(c.compra_id), [et, cl] = estadoCompra(c); return h('tr', {},
      h('td', {}, String(c.fecha).slice(5).split('-').reverse().join('/')), h('td', {}, prov[c.proveedor_id] || '—'), h('td', {}, l.descripcion || '—'), h('td', {}, nombreLocal(l.local_id)),
      ['comprometido', 'recibido', 'pagado', 'por_pagar'].map((k) => h('td', { class: 'n' }, dinero(c[k]))), h('td', {}, h('span', { class: 'tag ' + cl }, et))); }),
      h('tr', { class: 'tot' }, h('td', { colspan: 4 }, 'Total'), ['comprometido', 'recibido', 'pagado', 'por_pagar'].map((k) => h('td', { class: 'n' }, dinero(suma(k)))), h('td', {}))))) : null;

  const selProy = selectorProyectos(est.proyecto.nombre);

  pintarSi(__v, selProy, est.empresa.nombre,
    h('div', { class: 'kpis' },
      kpi('Presupuesto vigente', vigente, `Base ${fmt(f.presupuesto_base)} + cambios ${fmt(f.cambios_aprobados)}`, 'solo-pc'),
      kpiAvance,
      h('div', { class: 'kpi' }, h('div', { class: 't' }, 'Costo por m²'), h('div', { class: 'v' }, m2 > 0 ? dinero(n(f.comprometido) / m2) : '—'),
        h('div', { class: 't' }, m2 > 0 ? 'se actualiza con cada compra' : 'captura m² en Proyectos')),
      kpi('Por pagar', n(f.por_pagar) + faltaManoObra, faltaManoObra > 0 ? 'compras + mano de obra' : n(f.por_pagar) < 0 ? 'Pagaste de más' : `${porPagar.length} compra(s)`,
        n(f.por_pagar) + faltaManoObra > 0 ? 'rojo' : ''),
      kpi('Disponible del presupuesto', disponible, disponible < 0 ? 'Te pasaste' : 'Presupuesto − comprometido', 'solo-pc')),
    h('button', { class: 'btn', onclick: () => ir('calendario') }, ic('cal'), et('Calendario de obra')),
    h('div', { class: 'rapidas' },
      h('div', { class: 'rap', onclick: () => ir('pagos') }, h('b', { class: 'signo' }, '$'), et('Pagos')),
      h('div', { class: 'rap', onclick: () => ir('generadores') }, ic('tabla'), et('Generadores')),
      h('div', { class: 'rap', onclick: () => ir('avance') }, ic('cal'), et('Avance de obra'))),
    h('div', { class: 'sec' }, 'Requiere tu atención'),
    alertas.length ? alertas.map(([cl, t, d, v]) => h('div', { class: 'al ' + cl, onclick: () => ir(v) }, ic('alerta'), t, h('span', { class: 'd' }, d)))
      : h('div', { class: 'al ok' }, ic('ok'), 'Todo en orden'),
    h('div', { class: 'dos' }, tarjetaProveedores(provs, contratosProv), tablaConceptos,
      cambios.length ? h('div', { class: 'c' }, h('h3', {}, 'Cambios a presupuesto'),
        cambios.map((c) => h('div', { class: 'mov' }, h('span', {}, c.descripcion), h('span', {}, dinero(c.importe), ' ',
          h('span', { class: 'tag ' + ({ aprobado: 't1', pendiente: 't2', rechazado: 't3' })[c.estado] }, c.estado)))),
        h('p', { class: 'mu' }, 'Los pendientes no suman al presupuesto.')) : null),
    tabla,
    compras.length ? h('div', { class: 'c solo-cel' }, h('h3', {}, 'Últimas compras'),
      compras.slice(0, 5).map((c) => h('div', { class: 'mov' }, h('span', {}, linea1(c.compra_id).descripcion || '—', h('div', { class: 'mu' }, prov[c.proveedor_id] || '')), dinero(c.comprometido)))) : null,
    personal ? tarjetaPersonal(personal) : null,
    h('div', { class: 'sec' }, 'Módulos'),
    h('div', { class: 'modulos' }, MODULOS.map(([t, items]) => h('details', { class: 'mod', open: guardado.get('modAbierto') === t, ontoggle: (ev) => { if (ev.target.open) guardado.set('modAbierto', t); else if (guardado.get('modAbierto') === t) guardado.quitar('modAbierto'); } }, h('summary', {}, et(t)),
      h('div', {}, items.filter(([, v]) => v).map(([nom, v]) => h('button', { onclick: () => ir(v), style: v === 'utilidad' ? 'font-weight:900' : null }, nom)))))),
    h('p', { class: 'mu', style: 'text-align:center;margin:8px 0 0' }, `Versión ${VERSION} · `, h('button', { class: 'btn-discreto', onclick: actualizarApp }, 'Buscar actualización')));
  if (est.vista === __v) tiraUtilidad(await datosUtilidad().catch(() => null));
}
// Nombre de la empresa (arriba en Inicio): se toca y se cambia, para quien use la app con su propia empresa.
function empresaEditable() {
  const el = document.getElementById('sub');
  el.classList.add('editable'); el.title = 'Toca para cambiar el nombre';
  el.replaceChildren(est.empresa.nombre, h('span', { class: 'lapiz', 'aria-hidden': 'true' }, ' ✎'));
  el.onclick = () => {
    const inp = h('input', { value: est.empresa.nombre, class: 'emp-edit', 'aria-label': 'Nombre de la empresa' });
    let hecho = false;
    const guardar = async () => {
      if (hecho) return; hecho = true;
      const nuevo = inp.value.trim();
      if (nuevo && nuevo !== est.empresa.nombre) {
        try { await q(sb.from('empresas').update({ nombre: nuevo }).eq('id', est.empresa.id)); est.empresa.nombre = nuevo; avisar('Nombre guardado'); }
        catch (e) { avisar(mensaje(e)); }
      }
      empresaEditable();
    };
    inp.onkeydown = (e) => { if (e.key === 'Enter') inp.blur(); if (e.key === 'Escape') { inp.value = est.empresa.nombre; inp.blur(); } };
    inp.onblur = guardar;
    el.onclick = null; el.replaceChildren(inp); inp.focus(); inp.select();
  };
}
// Borra lo guardado en el celular y vuelve a bajar la app (por si se quedó una versión vieja).
// Al actualizar, la app vuelve a la misma pantalla donde estabas (no a Inicio).
function recordarPantalla() { if (est.vista) guardado.set('volverA', { vista: est.vista, tab: est.tabPagos || null, t: Date.now() }); }
async function actualizarApp() {
  avisar('Actualizando…');
  try {
    if ('caches' in window) await Promise.all((await caches.keys()).map((k) => caches.delete(k)));
    if (navigator.serviceWorker) await Promise.all((await navigator.serviceWorker.getRegistrations()).map((r) => r.unregister()));
  } catch (e) { /* sigue */ }
  recordarPantalla();
  location.replace(location.pathname + '?v=' + Date.now());
}

// Módulos de Inicio: 4 rectángulos que se despliegan. Sin pantalla todavía = "pronto".
const MODULOS = [
  ['Control', [['Utilidad', 'utilidad'], ['Presupuesto vs. gasto real', 'generadores'], ['Materiales y compras', 'materiales'], ['Mano de obra y estimaciones', 'pagos']]],
  ['Planeación', [['Cronograma de obra', 'avance'], ['Asignación de tareas', 'tareas'], ['Bitácora e incidencias', 'tareas'], ['Evidencia fotográfica', 'avance']]],
  ['Documentación', [['Control de versiones', 'planos'], ['Permisos y licencias', 'tramites'], ['Anotaciones y visor', 'planos'], ['RFIs y cambios', null]]],
  ['Comunicación', [['Reporte en PDF', 'reporte'], ['Canal con cliente', null], ['Sin conexión y permisos', null]]],
];

// ───────── Corte del día ─────────
async function pantallaCorte() {
  const __v = est.vista; // si cambias de pantalla mientras carga, esta ya no se pinta
  const dia = hoy();
  const [compras, personas] = await Promise.all([
    q(sb.from('v_compras_resumen').select('*').eq('proyecto_id', est.proyecto.id).eq('fecha', dia)),
    q(sb.from('v_contratos_saldo').select('contrato_id,trabajador').eq('proyecto_id', est.proyecto.id)).catch(() => []),
  ]);
  const quien = Object.fromEntries(personas.map((p) => [p.contrato_id, p.trabajador]));
  const pagosMO = personas.length ? (await q(sb.from('pagos_mano_obra').select('contrato_id,tipo,monto,cancelado_en').eq('fecha', dia).in('contrato_id', Object.keys(quien)))).filter((p) => !p.cancelado_en) : [];
  const provs = compras.length ? await q(sb.from('proveedores').select('id,nombre').eq('empresa_id', est.empresa.id)) : [];
  const prov = Object.fromEntries(provs.map((p) => [p.id, p.nombre]));
  const suma = (k) => compras.reduce((s, c) => s + n(c[k]), 0), manoObra = pagosMO.reduce((s, p) => s + n(p.monto), 0);
  const caja = (t, v) => h('div', { class: 'kpi' }, h('div', { class: 't' }, t), h('div', { class: 'v' }, dinero(v)));
  pintarSi(__v, 'Corte del día', est.proyecto.nombre + ' · ' + dia.split('-').reverse().join('/'),
    h('div', { class: 'kpis' }, caja('Gastado hoy', suma('comprometido') + manoObra), caja('Pagado hoy', suma('pagado') + manoObra), caja('Quedó por pagar', suma('por_pagar'))),
    h('div', { class: 'c' }, h('h3', {}, 'Compras de hoy'),
      compras.length ? compras.map((c) => h('div', { class: 'mov' }, h('span', {}, prov[c.proveedor_id] || 'Sin proveedor', c.folio ? h('div', { class: 'mu' }, 'Folio ' + c.folio) : null), dinero(c.comprometido)))
        : h('p', { class: 'mu' }, 'Hoy no hay compras registradas.')),
    h('div', { class: 'c' }, h('h3', {}, 'Pagos a personas de hoy'),
      pagosMO.length ? pagosMO.map((p) => h('div', { class: 'mov' }, h('span', {}, quien[p.contrato_id], h('div', { class: 'mu' }, p.tipo)), dinero(p.monto)))
        : h('p', { class: 'mu' }, 'Hoy no hay pagos a personas.')));
}

// ───────── Pagos: personas (mano de obra) ─────────
const FORMAS = { destajo: 'Destajo', dia: 'Por día', semana: 'Por semana' };
// Pagos tiene pestañas: Personas, Proveedores, Bitácora (el calendario está en Avance).
function pestanasPagos(actual) {
  const t = (v, txt) => h('button', { class: actual === v ? 'on' : '', onclick: () => { est.tabPagos = v; pantallaPagos(); } }, txt);
  return h('div', { class: 'pestanas' }, t('personas', 'Personas'), t('proveedores', 'Proveedores'), t('bitacora', 'Bitácora'),
    h('button', { onclick: () => ir('avance') }, 'Calendario'));
}
// "Borrar" gente: no se destruye su historial (pagos), solo deja de aparecer en la app.
async function quitarPersona(trabajadorId, nombre, falta) {
  const aviso = falta > 0 ? `${nombre} aún tiene ${fmt(falta)} por pagar. ¿Quitarlo de todos modos?` : `¿Quitar a ${nombre}? Deja de aparecer; sus pagos pasados se conservan.`;
  if (!window.confirm(aviso)) throw new Error('No se quitó a nadie.');
  const ahora = new Date().toISOString();
  await q(sb.from('contratos_mano_obra').update({ archivado_en: ahora }).eq('trabajador_id', trabajadorId));
  await q(sb.from('trabajadores').update({ archivado_en: ahora }).eq('id', trabajadorId));
}
async function pantallaPagos() {
  const __v = est.vista; // si cambias de pantalla mientras carga, esta ya no se pinta
  if (est.tabPagos === 'proveedores') return pantallaProveedores();
  if (est.tabPagos === 'bitacora') return pantallaBitacora();
  const pid = est.proyecto.id;
  const personas = await q(sb.from('v_contratos_saldo').select('*').eq('proyecto_id', pid));
  const msg = h('p', { class: 'error' });
  const hacer = (fn) => async (ev) => {
    msg.textContent = ''; ev.target.disabled = true;
    try { await fn(); avisar('Guardado'); pantallaPagos(); } catch (e) { msg.textContent = mensaje(e); ev.target.disabled = false; }
  };
  const num = (ph) => h('input', { type: 'number', step: 'any', inputmode: 'decimal', placeholder: ph });
  const selCaja = () => h('select', {}, est.cajas.map((c) => h('option', { value: c.id }, c.nombre)));
  const suma = (k) => personas.reduce((s, p) => s + n(p[k]), 0);
  const faltaTotal = personas.filter((p) => !p.finiquitado).reduce((s, p) => s + Math.max(0, n(p.falta)), 0);

  const tarjeta = (p) => {
    const tipo = h('select', {}, h('option', { value: 'abono' }, 'Abono'), h('option', { value: 'anticipo' }, 'Anticipo'),
      h('option', { value: 'finiquito' }, 'Finiquito'), h('option', { value: 'prestamo' }, 'Préstamo'));
    const monto = num('Monto'), caja = selCaja(), real = h('input', { type: 'number', min: 0, max: 100, inputmode: 'numeric', value: n(p.avance_real) });
    const contr = h('input', { type: 'number', min: 0, step: 'any', inputmode: 'decimal', value: n(p.monto_contratado) });
    const ap = n(p.avance_pagado), ar = n(p.avance_real);
    // Comparativa: lo pagado contra lo que realmente lleva.
    const comparar = p.avance_pagado == null ? null
      : ap > ar + 5 ? h('div', { class: 'al am' }, ic('alerta'), `Le has dado más (${ap}%) de lo que ha avanzado (${ar}%)`)
      : ar > ap + 5 ? h('div', { class: 'al ok' }, ic('ok'), `Ha avanzado más (${ar}%) de lo que le has pagado (${ap}%)`) : null;
    return h('details', { class: 'per' },
      h('summary', {}, h('span', {}, h('b', {}, p.trabajador),
        h('div', { class: 'of' }, [p.oficio, FORMAS[p.forma_pago], p.finiquitado ? 'Finiquitado' : null].filter(Boolean).join(' · '))),
        h('span', { class: 'df' }, 'Dado ', h('b', { class: 'verde' }, fmt(p.pagado)), h('br'), 'Falta ', h('b', { class: 'rojo' }, fmt(Math.max(0, n(p.falta)))))),
      h('div', { class: 'det' },
        h('div', { class: 'mov' }, h('span', {}, 'Contratado'), dinero(p.monto_contratado, 'b')),
        h('label', {}, 'Cambiar monto contratado', h('div', { class: 'row' }, contr, h('button', { class: 'btn o2 chico', onclick: hacer(async () => {
          const v = n(contr.value); if (!(v >= 0)) throw new Error('Escribe un monto válido.');
          await q(sb.from('contratos_mano_obra').update({ monto_contratado: v }).eq('id', p.contrato_id));
        }) }, 'Guardar'))),
        h('div', { class: 'mov' }, h('span', {}, 'Préstamos por cobrar'), dinero(p.prestado)),
        h('div', { class: 'mov' }, h('span', {}, 'Avance por pagos (automático)'), h('b', {}, p.avance_pagado == null ? '—' : ap + '%')),
        h('label', {}, 'Avance real (lo pones tú, %)', h('div', { class: 'row' }, real, h('button', { class: 'btn o2 chico', onclick: hacer(async () => {
          const v = n(real.value); if (v < 0 || v > 100) throw new Error('El avance va de 0 a 100.');
          await q(sb.from('contratos_mano_obra').update({ avance_real: v }).eq('id', p.contrato_id));
        }) }, 'Guardar'))),
        comparar,
        h('div', { class: 'grid2' }, h('label', {}, 'Tipo', tipo), h('label', {}, 'De qué caja', caja)), monto,
        h('button', { class: 'btn', onclick: hacer(async () => {
          if (!(n(monto.value) > 0)) throw new Error('Escribe el monto.');
          if (!caja.value) throw new Error('Primero crea una caja.');
          if (tipo.value === 'prestamo') {
            await q(sb.from('prestamos').insert({ empresa_id: est.empresa.id, trabajador_id: p.trabajador_id, proyecto_id: pid, caja_id: caja.value, tipo: 'prestamo', monto: n(monto.value) }));
          } else {
            if (tipo.value === 'finiquito') {
              if (p.finiquitado) throw new Error('Este contrato ya está finiquitado.');
              const queda = Math.max(0, n(p.falta) - n(monto.value));
              const ok = await dialogoOperacion('Confirmar finiquito (cierra el contrato)', [['Proyecto', est.proyecto.nombre], ['Trabajador', p.trabajador], ['Importe del finiquito', fmt(n(monto.value))],
                ['Falta por pagar', fmt(n(p.falta))], ['Ya pagado', fmt(n(p.pagado))], ['Préstamos pendientes', fmt(n(p.prestado))], ['Quedaría pendiente', fmt(queda)]], { conCaja: false });
              if (!ok) throw new Error('No se registró nada.');
              if (queda > 0 && !window.confirm(`Después de este pago aún faltarían ${fmt(queda)}. ¿Cerrar el contrato de todos modos?`)) throw new Error('No se registró nada.');
            }
            if (tipo.value === 'finiquito') await q(sb.rpc('registrar_finiquito', { p_contrato: p.contrato_id, p_caja: caja.value, p_monto: n(monto.value), p_proyecto: pid, p_id: uuid() })); // pago + cierre en una sola operación
            else await q(sb.from('pagos_mano_obra').insert({ id: uuid(), empresa_id: est.empresa.id, contrato_id: p.contrato_id, caja_id: caja.value, tipo: tipo.value, monto: n(monto.value) }));
          }
        }) }, 'Registrar'),
        h('button', { class: 'btn-discreto', style: 'color:var(--rojo,#b3261e);justify-self:center', onclick: hacer(() => quitarPersona(p.trabajador_id, p.trabajador, n(p.falta))) }, 'Quitar a esta persona')));
  };

  const nom = h('input', { placeholder: 'Nombre' }), oficio = h('input', { placeholder: 'Oficio (maestro, herrero, carpintero…)' });
  const forma = h('select', {}, Object.entries(FORMAS).map(([v, t]) => h('option', { value: v }, t)));
  const contratado = num('Monto contratado (total)');
  pintarSi(__v, et('Pagos'), est.proyecto.nombre, pestanasPagos('personas'),
    h('div', { class: 'kpis' },
      h('div', { class: 'kpi' }, h('div', { class: 't' }, 'Dado'), h('div', { class: 'v verde' }, fmt(suma('pagado')))),
      h('div', { class: 'kpi' }, h('div', { class: 't' }, 'Falta'), h('div', { class: 'v rojo' }, fmt(faltaTotal))),
      h('div', { class: 'kpi' }, h('div', { class: 't' }, 'Préstamos'), h('div', { class: 'v' }, fmt(suma('prestado'))))),
    h('div', { class: 'sec' }, 'Personas'),
    personas.length ? personas.map(tarjeta) : h('div', { class: 'c mu' }, 'Todavía no hay personas. Agrega la primera abajo.'),
    h('details', { class: 'per' }, h('summary', {}, h('b', { style: 'color:var(--nar)' }, '+ Agregar persona')),
      h('div', { class: 'det' }, nom, oficio, h('label', {}, 'Cómo se le paga', forma), contratado,
        h('button', { class: 'btn', onclick: hacer(async () => {
          if (!nom.value.trim()) throw new Error('Escribe el nombre.');
          const tid = uuid();
          await q(sb.from('trabajadores').insert({ id: tid, empresa_id: est.empresa.id, nombre: nom.value.trim(), oficio: oficio.value.trim() || null }));
          await q(sb.from('contratos_mano_obra').insert({ id: uuid(), empresa_id: est.empresa.id, proyecto_id: pid, trabajador_id: tid, forma_pago: forma.value, monto_contratado: n(contratado.value) }));
        }) }, 'Agregar'))),
    msg,
    h('button', { class: 'btn o2', onclick: () => ir('cajas') }, ic('caja'), 'Ver cajas y meter dinero'));
}

// ───────── Proveedores: cuánto se le debe a cada uno y pagarle ─────────
async function pantallaProveedores() {
  const __v = est.vista; // si cambias de pantalla mientras carga, esta ya no se pinta
  const pid = est.proyecto.id;
  const [compras, provs] = await Promise.all([
    q(sb.from('v_compras_resumen').select('*').eq('proyecto_id', pid).neq('estado', 'cancelada').order('fecha', { ascending: false })),
    q(sb.from('proveedores').select('id,nombre').eq('empresa_id', est.empresa.id)),
  ]);
  const msg = h('p', { class: 'error' });
  const hacer = (fn) => async (ev) => {
    msg.textContent = ''; ev.target.disabled = true;
    try { await fn(); avisar('Pago guardado'); pantallaProveedores(); } catch (e) { msg.textContent = mensaje(e); ev.target.disabled = false; }
  };
  const grupos = {};
  compras.forEach((c) => { (grupos[c.proveedor_id || 'sin'] ||= []).push(c); });
  const nombre = Object.fromEntries(provs.map((p) => [p.id, p.nombre]));
  const suma = (cs, k) => cs.reduce((s, c) => s + n(c[k]), 0);
  const lista = Object.entries(grupos).map(([id, cs]) => ({ id, nombre: nombre[id] || 'Sin proveedor', cs, debe: suma(cs, 'por_pagar'), pagado: suma(cs, 'pagado') }))
    .sort((a, b) => b.debe - a.debe);
  const tarjeta = (pv) => h('details', { class: 'per' },
    h('summary', {}, h('span', {}, h('b', {}, pv.nombre), h('div', { class: 'mu' }, `${pv.cs.length} compra(s)`)),
      h('span', { class: 'df' }, 'Pagado ', h('b', { class: 'verde' }, fmt(pv.pagado)), h('br'), 'Debe ', h('b', { class: pv.debe > 0 ? 'rojo' : '' }, fmt(Math.max(0, pv.debe))))),
    h('div', { class: 'det' }, pv.cs.map((c) => {
      const debe = n(c.por_pagar);
      const monto = h('input', { type: 'number', step: 'any', inputmode: 'decimal', value: debe > 0 ? debe : '' });
      const caja = h('select', {}, est.cajas.map((k) => h('option', { value: k.id }, k.nombre)));
      const metodo = h('select', {}, ['efectivo', 'transferencia', 'tarjeta', 'cheque'].map((m) => h('option', { value: m }, m)));
      return h('div', { class: 'mov', style: 'display:grid;gap:8px' },
        h('div', { class: 'row' }, h('span', {}, fechaCorta(c.fecha) + (c.folio ? ' · ' + c.folio : ''), h('div', { class: 'mu' }, `Compra ${fmt(c.comprometido)} · pagado ${fmt(c.pagado)}`)),
          debe > 0 ? h('b', { class: 'rojo' }, fmt(debe)) : h('span', { class: 'tag t1' }, 'Pagada')),
        debe > 0 ? [h('div', { class: 'grid2' }, monto, caja), h('div', { class: 'grid2' }, metodo,
          h('button', { class: 'btn chico', onclick: hacer(async () => {
            if (!(n(monto.value) > 0)) throw new Error('Escribe el monto.');
            await q(sb.from('pagos').insert({ id: uuid(), empresa_id: est.empresa.id, proyecto_id: pid, compra_id: c.compra_id, monto: n(monto.value), metodo: metodo.value, caja_id: caja.value || null }));
          }) }, 'Pagar'))] : null);
    })));
  pintarSi(__v, et('Pagos'), est.proyecto.nombre, pestanasPagos('proveedores'),
    h('div', { class: 'kpis' },
      h('div', { class: 'kpi' }, h('div', { class: 't' }, 'Pagado'), h('div', { class: 'v verde' }, fmt(suma(compras, 'pagado')))),
      h('div', { class: 'kpi' }, h('div', { class: 't' }, 'Se debe'), h('div', { class: 'v rojo' }, fmt(Math.max(0, suma(compras, 'por_pagar'))))),
      h('div', { class: 'kpi' }, h('div', { class: 't' }, 'Proveedores'), h('div', { class: 'v' }, String(lista.length)))),
    lista.length ? lista.map(tarjeta) : h('div', { class: 'c mu' }, 'Todavía no hay compras. Regístralas con Ticket.'),
    msg);
}

// ───────── Bitácora: todo lo que pasó en la obra, por día ─────────
async function pantallaBitacora() {
  const __v = est.vista; // si cambias de pantalla mientras carga, esta ya no se pinta
  const pid = est.proyecto.id;
  const opc = (p) => q(p).catch(() => []); // si falta una migración, esa parte sale vacía
  const [compras, pagos, personas, prestamos, avances, provs] = await Promise.all([
    opc(sb.from('v_compras_resumen').select('compra_id,fecha,proveedor_id,comprometido,folio').eq('proyecto_id', pid).order('fecha', { ascending: false }).limit(40)),
    opc(sb.from('pagos').select('fecha,monto,compra_id,metodo,cancelado_en').eq('proyecto_id', pid).order('fecha', { ascending: false }).limit(40)),
    opc(sb.from('v_contratos_saldo').select('contrato_id,trabajador').eq('proyecto_id', pid)),
    opc(sb.from('v_prestamos_saldo').select('fecha,trabajador,monto,tipo').eq('proyecto_id', pid).order('fecha', { ascending: false }).limit(40)),
    opc(sb.from('avances_obra').select('fecha,concepto_id,avance,hecho,cancelado_en').eq('proyecto_id', pid).order('fecha', { ascending: false }).limit(40)),
    opc(sb.from('proveedores').select('id,nombre').eq('empresa_id', est.empresa.id)),
  ]);
  const quien = Object.fromEntries(personas.map((p) => [p.contrato_id, p.trabajador]));
  const pagosMO = personas.length ? await opc(sb.from('pagos_mano_obra').select('fecha,contrato_id,tipo,monto,cancelado_en').in('contrato_id', Object.keys(quien)).order('fecha', { ascending: false }).limit(40)) : [];
  const prov = Object.fromEntries(provs.map((p) => [p.id, p.nombre])), concepto = Object.fromEntries(est.conceptos.map((c) => [c.id, c.nombre]));
  const provDeCompra = Object.fromEntries(compras.map((c) => [c.compra_id, prov[c.proveedor_id]]));
  const items = [
    ...compras.map((c) => ({ f: c.fecha, t: 'Compra', d: (prov[c.proveedor_id] || 'Sin proveedor') + (c.folio ? ' · ' + c.folio : ''), v: dinero(c.comprometido), cl: 't4' })),
    ...pagos.filter((p) => !p.cancelado_en).map((p) => ({ f: p.fecha, t: 'Pago proveedor', d: (provDeCompra[p.compra_id] || 'Proveedor') + ' · ' + (p.metodo || ''), v: dinero(p.monto), cl: 't1' })),
    ...pagosMO.filter((p) => !p.cancelado_en).map((p) => ({ f: p.fecha, t: 'Pago persona', d: quien[p.contrato_id] + ' · ' + p.tipo, v: dinero(p.monto), cl: 't1' })),
    ...prestamos.map((p) => ({ f: p.fecha, t: p.tipo === 'anticipo' ? 'Anticipo' : 'Préstamo', d: p.trabajador, v: dinero(p.monto), cl: 't2' })),
    ...avances.filter((a) => !a.cancelado_en).map((a) => ({ f: a.fecha, t: 'Avance', d: (concepto[a.concepto_id] || 'Concepto') + (a.hecho ? ' · ' + a.hecho : ''), v: h('b', {}, n(a.avance) + '%'), cl: 't3' })),
  ].filter((i) => i.f).sort((a, b) => String(b.f).localeCompare(String(a.f)));
  const dias = [...new Set(items.map((i) => i.f))];
  pintarSi(__v, et('Pagos'), est.proyecto.nombre, pestanasPagos('bitacora'),
    items.length ? dias.map((d) => h('div', { class: 'c' }, h('h3', {}, fechaCorta(d)),
      items.filter((i) => i.f === d).map((i) => h('div', { class: 'mov' }, h('span', {}, h('span', { class: 'tag ' + i.cl }, i.t), ' ', i.d), i.v))))
      : h('div', { class: 'c mu' }, 'Todavía no hay movimientos.'));
}

// Archivo: botón en español con el nombre del elegido (el control del navegador sale en inglés).
function selectorArchivo(accept, texto) {
  const inp = h('input', { type: 'file', accept, hidden: true, 'data-archivo': '1' }), nombre = h('span', { class: 'mu' }, 'Ningún archivo');
  inp.onchange = () => { nombre.textContent = inp.files[0] ? inp.files[0].name : 'Ningún archivo'; if (inp.alCambiar) inp.alCambiar(); };
  const nodo = h('div', { class: 'row', style: 'justify-content:flex-start' }, h('button', { type: 'button', class: 'btn o2 chico', onclick: () => inp.click() }, texto), nombre, inp);
  return { nodo, inp, archivo: () => inp.files[0] || null };
}
// Foto: tomarla con la cámara o elegirla de la galería del celular.
function selectorFoto(titulo, varias = false) {
  const cam = h('input', { type: 'file', accept: 'image/*', capture: 'environment', hidden: true, 'data-foto': 'camara' });
  const gal = h('input', { type: 'file', accept: 'image/*', hidden: true, 'data-foto': 'galeria', ...(varias ? { multiple: true } : {}) });
  const vista = h('div', { class: 'mu' }, 'Sin foto');
  let archivos = [];
  const pintar = () => {
    if (!archivos.length) return vista.replaceChildren('Sin foto');
    vista.replaceChildren(h('div', { style: 'display:flex;gap:6px;flex-wrap:wrap' }, archivos.slice(0, 12).map((a) => h('img', { src: URL.createObjectURL(a), alt: 'Foto elegida', class: 'previa', style: archivos.length > 1 ? 'width:64px;height:64px;object-fit:cover' : '' }))),
      h('div', {}, archivos.length > 1 ? archivos.length + ' fotos ' : '', h('button', { type: 'button', class: 'btn o2 chico', onclick: () => { archivos = []; pintar(); } }, 'Quitar')));
  };
  const tomar = (inp) => () => {
    if (!inp.files[0]) return;
    archivos = varias && inp === gal ? [...archivos, ...inp.files] : [inp.files[0]];
    inp.value = ''; pintar();
  };
  cam.onchange = tomar(cam); gal.onchange = tomar(gal);
  return { archivo: () => archivos[0] || null, archivos: () => archivos, nodo: h('div', { style: 'display:grid;gap:8px' }, h('div', { class: 'b' }, titulo),
    h('div', { class: 'grid2' }, h('button', { type: 'button', class: 'btn o2', onclick: () => cam.click() }, 'Tomar foto'),
      h('button', { type: 'button', class: 'btn o2', onclick: () => gal.click() }, varias ? 'De la galería (varias)' : 'De la galería')), vista, cam, gal) };
}

// ───────── Fotos: se reducen en el celular y se suben a Storage (bucket privado "fotos") ─────────
async function reducirImagen(archivo, max = 1600) {
  const img = await createImageBitmap(archivo).catch(() => null);
  if (!img) return archivo;
  const k = Math.min(1, max / Math.max(img.width, img.height)), c = document.createElement('canvas');
  c.width = Math.round(img.width * k); c.height = Math.round(img.height * k);
  c.getContext('2d').drawImage(img, 0, 0, c.width, c.height);
  return new Promise((ok) => c.toBlob((b) => ok(b || archivo), 'image/jpeg', 0.8));
}
async function subirFoto(archivo, tipo, conceptoId, nota, compraId) {
  const id = uuid(), ruta = `${est.empresa.id}/${est.proyecto.id}/${id}.jpg`;
  const { error } = await sb.storage.from('fotos').upload(ruta, await reducirImagen(archivo), { contentType: 'image/jpeg', upsert: false });
  if (error) throw error;
  await q(sb.from('fotos_obra').insert({ id, empresa_id: est.empresa.id, proyecto_id: est.proyecto.id, tipo, concepto_id: conceptoId || null, compra_id: compraId || null, ruta, nota: nota || null, fecha: hoy() }));
}
async function conUrls(filas) {
  if (!filas.length) return [];
  const { data } = await sb.storage.from('fotos').createSignedUrls(filas.map((f) => f.ruta), 3600);
  return filas.map((f, i) => ({ ...f, url: data && data[i] && data[i].signedUrl }));
}

// ───────── Avance de obra: calendario (plan vs real por concepto) ─────────
const fechaCorta = (d) => d ? String(d).slice(5).split('-').reverse().join('/') : '—';
async function pantallaAvance() {
  const __v = est.vista; // si cambias de pantalla mientras carga, esta ya no se pinta
  const pid = est.proyecto.id;
  const [conceptos, total, registros, costos] = await Promise.all([
    q(sb.from('v_avance_concepto').select('*').eq('proyecto_id', pid).order('orden')),
    q(sb.from('v_avance_proyecto').select('*').eq('proyecto_id', pid).maybeSingle()),
    q(sb.from('avances_obra').select('id,concepto_id,fecha,avance,hecho,cancelado_en').eq('proyecto_id', pid).order('fecha', { ascending: false }).limit(15)),
    q(sb.from('v_costo_concepto').select('concepto_id,presupuesto,costo').eq('proyecto_id', pid)).catch(() => []),
  ]);
  // Estimado por la app: lo gastado en el concepto contra su presupuesto (tope 100 %). El total pesa cada concepto por su presupuesto.
  const estim = {}; let pres = 0, avz = 0;
  for (const k of costos) { const p = n(k.presupuesto); if (k.concepto_id && p > 0) { estim[k.concepto_id] = Math.min(100, Math.round(n(k.costo) / p * 1000) / 10); pres += p; avz += Math.min(n(k.costo), p); } }
  const estTotal = pres > 0 ? Math.round(avz / pres * 1000) / 10 : null;
  const fotos = await conUrls((await q(sb.from('fotos_obra').select('id,ruta,nota,fecha,concepto_id,cancelado_en').eq('proyecto_id', pid).eq('tipo', 'avance')
    .order('creado_en', { ascending: false }).limit(12)).catch(() => [])).filter((f) => !f.cancelado_en)).catch(() => []);
  const t = total || {}, msg = h('p', { class: 'error' });
  const nombre = Object.fromEntries(conceptos.map((c) => [c.concepto_id, c.nombre]));
  const hacer = (fn) => async (ev) => {
    msg.textContent = ''; ev.target.disabled = true;
    try { await fn(); avisar('Guardado'); pantallaAvance(); } catch (e) { msg.textContent = mensaje(e); ev.target.disabled = false; }
  };
  const real = n(t.avance_real), plan = t.avance_plan == null ? null : n(t.avance_plan), desvio = plan == null ? null : Math.round((real - plan) * 10) / 10;
  const kpiTxt = (titulo, valor, cls = '') => h('div', { class: 'kpi ' + cls }, h('div', { class: 't' }, titulo), h('div', { class: 'v' }, valor));
  const selC = h('select', { onchange: () => { nuevoC.hidden = selC.value !== '__nuevo'; if (!nuevoC.hidden) nuevoC.focus(); } }, conceptos.map((c) => h('option', { value: c.concepto_id }, c.nombre)), h('option', { value: '__nuevo' }, '+ Escribir un concepto nuevo…'));
  const nuevoC = h('input', { placeholder: 'Nombre del concepto nuevo', hidden: true });
  const pct = h('input', { type: 'number', min: 0, max: 100, inputmode: 'numeric', placeholder: '% acumulado (vacío = lo calcula la app)' });
  const hecho = h('input', { placeholder: 'Qué se hizo (ej. 2 m³, 1 muro)' });
  const fila = (c) => {
    const ini = h('input', { type: 'date', value: c.inicio_plan || '' }), fin = h('input', { type: 'date', value: c.fin_plan || '' });
    const ar = n(c.avance_real), apl = c.avance_plan == null ? null : n(c.avance_plan);
    const estado = ar >= 100 ? h('span', { class: 'tag t1' }, 'Terminado ' + fechaCorta(c.fin_real))
      : apl != null && ar + 5 < apl ? h('span', { class: 'tag t3' }, 'Atrasado')
      : ar > 0 ? h('span', { class: 'tag t4' }, 'En curso') : h('span', { class: 'tag t2' }, 'Pendiente');
    return h('details', { class: 'per' },
      h('summary', {}, h('span', { style: 'flex:1;min-width:0' }, h('b', {}, c.nombre),
        h('div', { class: 'mu' }, c.inicio_plan ? fechaCorta(c.inicio_plan) + ' → ' + fechaCorta(c.fin_plan) : 'Sin fechas'),
        h('div', { class: 'gantt' }, apl != null ? h('i', { class: 'plan', style: `width:${apl}%` }) : null, h('i', { class: 'real', style: `width:${ar}%` }))),
        h('span', { class: 'df' }, h('b', {}, ar + '%'), h('br'), estado)),
      h('div', { class: 'det' },
        h('div', { class: 'mov' }, h('span', {}, 'Plan a hoy'), h('b', {}, apl == null ? '—' : apl + '%')),
        estim[c.concepto_id] == null ? null : h('div', { class: 'mov' }, h('span', {}, 'Estimado por la app (gasto vs presupuesto)'), h('b', {}, estim[c.concepto_id] + '%')),
        estim[c.concepto_id] == null ? null : h('div', { class: 'mov' }, h('span', {}, 'Real − estimado'), h('b', { class: ar - estim[c.concepto_id] < -5 ? 'rojo' : '' }, (ar - estim[c.concepto_id] > 0 ? '+' : '') + Math.round((ar - estim[c.concepto_id]) * 10) / 10 + ' pts')),
        h('div', { class: 'mov' }, h('span', {}, 'Inicio real'), h('b', {}, fechaCorta(c.inicio_real))),
        h('div', { class: 'grid2' }, h('label', {}, 'Inicio plan', ini), h('label', {}, 'Fin plan', fin)),
        h('button', { class: 'btn o2', onclick: hacer(async () => {
          if (ini.value && fin.value && fin.value < ini.value) throw new Error('El fin no puede ser antes del inicio.');
          await q(sb.from('conceptos_obra').update({ inicio_plan: ini.value || null, fin_plan: fin.value || null }).eq('id', c.concepto_id));
        }) }, 'Guardar fechas')));
  };
  const vivos = registros.filter((r) => !r.cancelado_en);
  const foto = selectorFoto('Fotos de avance', true), fotoNota = h('input', { placeholder: 'Nota de la foto (opcional)' });
  const fotoCon = h('select', {}, h('option', { value: '' }, 'Concepto (opcional)'), conceptos.map((c) => h('option', { value: c.concepto_id }, c.nombre)));
  pintarSi(__v, et('Avance de obra'), est.proyecto.nombre,
    h('div', { class: 'c', style: 'display:grid;gap:10px' }, foto.nodo, fotoCon, fotoNota,
      h('button', { class: 'btn o2', onclick: hacer(async () => {
        if (!foto.archivos().length) throw new Error('Toma o elige una foto.');
        for (const a of foto.archivos()) await subirFoto(a, 'avance', fotoCon.value, fotoNota.value.trim());
      }) }, 'Subir foto'),
      fotos.length ? h('div', { class: 'fotos' }, fotos.map((f) => h('figure', {}, f.url ? h('img', { src: f.url, alt: f.nota || 'Foto de avance', loading: 'lazy' }) : null,
        h('figcaption', {}, fechaCorta(f.fecha) + (f.nota ? ' · ' + f.nota : ''))))) : null),
    h('div', { class: 'kpis' }, kpiTxt('Avance real', real + '%'), kpiTxt('Plan a hoy', plan == null ? '—' : plan + '%'),
      kpiTxt('Desvío', desvio == null ? '—' : (desvio > 0 ? '+' : '') + desvio + '%', desvio != null && desvio < 0 ? 'rojo' : '')),
    estTotal == null ? null : h('div', { class: 'c' }, h('div', { class: 'mov' }, h('span', {}, 'Estimado por la app (gasto vs presupuesto)'), h('b', {}, estTotal + '%')),
      h('div', { class: 'mov' }, h('span', {}, 'Real registrado (promedio)'), h('b', {}, real + '%')),
      h('p', { class: 'mu', style: 'margin:6px 0 0' }, 'Al terminar la obra pon el avance real de cada concepto: aquí verás cuánto se desvió la estimación.')),
    h('div', { class: 'c', style: 'display:grid;gap:10px' }, h('div', { class: 'b' }, 'Registrar avance de hoy'),
      h('label', {}, 'Concepto', selC), nuevoC, pct, hecho,
      h('button', { class: 'btn', onclick: hacer(async () => {
        const e = estim[selC.value];
        if (pct.value === '' && e == null) throw new Error('Este concepto no tiene presupuesto para calcular: escribe el % (0 a 100).');
        const v = pct.value === '' ? e : n(pct.value);
        if (v < 0 || v > 100) throw new Error('El % va de 0 a 100.');
        let cid = selC.value;
        if (cid === '__nuevo') {
          const nom = nuevoC.value.trim(); if (!nom) throw new Error('Escribe el nombre del concepto nuevo.');
          const ya = conceptos.find((c) => c.nombre.trim().toLowerCase() === nom.toLowerCase());
          if (ya) cid = ya.concepto_id;
          else { cid = uuid(); await q(sb.from('conceptos_obra').insert({ id: cid, empresa_id: est.empresa.id, proyecto_id: pid, nombre: nom, etapa: 'otros', orden: 50 })); }
        }
        await q(sb.from('avances_obra').insert({ id: uuid(), empresa_id: est.empresa.id, proyecto_id: pid, concepto_id: cid, fecha: hoy(), avance: v, hecho: hecho.value.trim() || null, notas: e == null ? null : (pct.value === '' ? 'Calculado por la app: ' : 'Estimado por la app: ') + e + '%' }));
      }) }, 'Guardar avance'), msg),
    h('div', { class: 'leyenda' }, h('span', {}, h('i', { style: 'background:var(--borde)' }), 'Plan'), h('span', {}, h('i', { style: 'background:var(--verde)' }), 'Real')),
    Object.keys(ETAPAS).map((et) => { const cs = conceptos.filter((c) => c.etapa === et); return cs.length ? [h('div', { class: 'sec' }, ETAPAS[et]), cs.map(fila)] : null; }),
    h('div', { class: 'c' }, h('h3', {}, 'Registros recientes'),
      vivos.length ? vivos.map((r) => h('div', { class: 'mov' }, h('span', {}, nombre[r.concepto_id] || '—', h('div', { class: 'mu' }, fechaCorta(r.fecha) + (r.hecho ? ' · ' + r.hecho : ''))), h('b', {}, n(r.avance) + '%')))
        : h('p', { class: 'mu' }, 'Todavía no hay registros.')),
    null);
}

// ───────── Generadores y presupuesto (con precios unitarios) ─────────
const TIPOS_APU = { material: 'Material', mano_obra: 'Mano de obra', equipo: 'Equipo' };
// Presupuesto en Excel (formato IVSa): capítulos = campo "capitulo" de cada concepto, o su etapa si no tiene.
async function exportarPresupuesto(pres, partidas) {
  const caps = await q(sb.from('partidas').select('id,capitulo').eq('presupuesto_id', pres.id));
  const capDe = Object.fromEntries(caps.map((c) => [c.id, c.capitulo]));
  const grupos = new Map();
  for (const p of partidas) {
    const nom = capDe[p.partida_id] || ETAPAS[p.etapa || 'sin_etapa'];
    if (!grupos.has(nom)) grupos.set(nom, []);
    grupos.get(nom).push(p);
  }
  const f = new Date(), dias = ['Domingo', 'Lunes', 'Martes', 'Miercoles', 'Jueves', 'Viernes', 'Sabado'], meses = ['enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio', 'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre'];
  const datos = { titulo: est.proyecto.nombre, proyecto: pres.nombre && pres.nombre !== 'Presupuesto' ? pres.nombre : est.proyecto.nombre, iva: 0.16,
    fecha: `${dias[f.getDay()]} ${String(f.getDate()).padStart(2, '0')} ${meses[f.getMonth()]} ${f.getFullYear()}`,
    capitulos: [...grupos].map(([nombre, ps]) => ({ nombre, partidas: ps })) };
  await descargarExcel(datos, 'Presupuesto ' + datos.proyecto + '.xlsx', '../iconos/icono-512.png');
}

async function pantallaGeneradores(yaSincronizado = false) {
  const __v = est.vista; // si cambias de pantalla mientras carga, esta ya no se pinta
  const pid = est.proyecto.id;
  const presupuestos = await q(sb.from('presupuestos').select('id,version,nombre,estado').eq('proyecto_id', pid).is('archivado_en', null).order('version', { ascending: false }));
  const pres = presupuestos.find((p) => p.estado === 'borrador') || presupuestos.find((p) => p.estado === 'base') || null;
  const editable = !pres || pres.estado === 'borrador';
  const [partidas, fin] = await Promise.all([
    pres ? q(sb.from('v_partidas_detalle').select('*').eq('presupuesto_id', pres.id).order('orden')) : [],
    q(sb.from('v_proyecto_finanzas').select('comprometido').eq('proyecto_id', pid).maybeSingle()),
  ]);
  // La cantidad y el precio de cada concepto se toman solos de sus medidas y de su análisis de precio.
  if (editable && !yaSincronizado) {
    const cambios = partidas.map((p) => {
      const c = {};
      if (n(p.cantidad_generada) > 0 && n(p.cantidad_generada) !== n(p.cantidad)) c.cantidad = n(p.cantidad_generada);
      if (n(p.pu_apu) > 0 && n(p.pu_apu) !== n(p.precio_unitario)) c.precio_unitario = n(p.pu_apu);
      return Object.keys(c).length ? [p.partida_id, c] : null;
    }).filter(Boolean);
    if (cambios.length) { for (const [id, c] of cambios) await q(sb.from('partidas').update(c).eq('id', id)); return pantallaGeneradores(true); }
  }
  const filtro = est.filtroClave;
  if (filtro) partidas.splice(0, partidas.length, ...partidas.filter((p) => String(p.clave || '').startsWith(filtro)));
  const ids = partidas.map((p) => p.partida_id);
  const [gens, insumos] = ids.length ? await Promise.all([
    q(sb.from('generadores').select('*').in('partida_id', ids).order('orden')),
    q(sb.from('insumos_apu').select('*').in('partida_id', ids).order('orden')),
  ]) : [[], []];
  const msg = h('p', { class: 'error' });
  const hacer = (fn) => async (ev) => {
    msg.textContent = ''; ev.target.disabled = true;
    try { const y = window.scrollY; await fn(); avisar('Guardado'); await pantallaGeneradores(); window.scrollTo(0, y); } catch (e) { msg.textContent = mensaje(e); ev.target.disabled = false; } // se queda donde estaba
  };
  const num = (ph, v) => h('input', { type: 'number', step: 'any', inputmode: 'decimal', placeholder: ph, value: v == null ? '' : v });
  const valor = (inp) => (inp.value === '' ? null : n(inp.value));
  const total = partidas.reduce((s, p) => s + n(p.importe), 0), gastado = n(fin && fin.comprometido);
  const borrador = async () => {
    if (pres && pres.estado === 'borrador') return pres.id;
    const id = uuid();
    await q(sb.from('presupuestos').insert({ id, empresa_id: est.empresa.id, proyecto_id: pid, version: n(presupuestos[0] && presupuestos[0].version) + 1, nombre: 'Presupuesto' }));
    return id;
  };

  const tarjeta = (p) => {
    const g = gens.filter((x) => x.partida_id === p.partida_id), a = insumos.filter((x) => x.partida_id === p.partida_id);
    const gDesc = h('input', { placeholder: 'Eje o tramo (ej. Eje A, 1-3)' }), gPz = num('Pzas', 1), gL = num('Largo'), gA = num('Ancho'), gH = num('Alto');
    const iTipo = h('select', {}, Object.entries(TIPOS_APU).map(([v, t]) => h('option', { value: v }, t)));
    const iDesc = h('input', { placeholder: 'Insumo (ej. Block 15 cm)' }), iU = h('input', { placeholder: 'Unidad' }), iC = num('Cuánto lleva (por cada unidad)'), iP = num('Lo que te costó (precio)');
    const cant = num('Cantidad', p.cantidad), pu = num('Precio unitario', p.precio_unitario);
    const upd = (cambio) => hacer(async () => { await q(sb.from('partidas').update(typeof cambio === 'function' ? cambio() : cambio).eq('id', p.partida_id)); });
    est.genAbiertas = est.genAbiertas || new Set();
    return h('details', { class: 'per', open: est.genAbiertas.has(p.partida_id), ontoggle: (ev) => { if (ev.target.open) est.genAbiertas.add(p.partida_id); else est.genAbiertas.delete(p.partida_id); } },
      h('summary', {}, h('span', { style: 'flex:1;min-width:0' }, h('b', {}, (p.clave ? p.clave + ' · ' : '') + p.descripcion), h('div', { class: 'mu' }, `${cant_(p.cantidad)} ${p.unidad || ''} × ${fmt(p.precio_unitario)}`)),
        h('span', { class: 'df' }, h('b', {}, fmt(p.importe)))),
      h('div', { class: 'det' },
        h('div', { class: 'b' }, 'Generador (medidas)'),
        h('div', { style: 'overflow-x:auto' }, h('table', {}, h('thead', {}, h('tr', {}, ['Eje / tramo', 'Pzas', 'Largo', 'Ancho', 'Alto', 'Cantidad'].map((t, i) => h('th', { class: i ? 'n' : '' }, t)), editable ? h('th', {}) : null)),
          h('tbody', {}, g.map((r) => h('tr', {}, h('td', {}, r.descripcion || '—'), [r.piezas, r.largo, r.ancho, r.alto].map((v) => h('td', { class: 'n' }, v == null ? '—' : cant_(v))),
            h('td', { class: 'n b' }, cant_(r.cantidad)),
            editable ? h('td', {}, h('button', { class: 'btn o2 chico', 'aria-label': 'Quitar medida', onclick: hacer(async () => { await q(sb.from('generadores').delete().eq('id', r.id)); }) }, '×')) : null)),
            h('tr', { class: 'tot' }, h('td', { colspan: 5 }, 'Total generado'), h('td', { class: 'n' }, cant_(p.cantidad_generada)), editable ? h('td', {}) : null)))),
        editable ? [h('div', { class: 'medidas' }, gDesc, gPz, gL, gA, gH),
          h('button', { class: 'btn o2', onclick: hacer(async () => {
            if (valor(gL) == null && valor(gA) == null && valor(gH) == null) throw new Error('Escribe al menos una medida.');
            if ([gL, gA, gH].some((x) => valor(x) === 0)) throw new Error('Una medida en 0 deja la cantidad en 0. Déjala vacía si no aplica.');
            await q(sb.from('generadores').insert({ id: uuid(), empresa_id: est.empresa.id, partida_id: p.partida_id, descripcion: gDesc.value.trim() || null,
              piezas: valor(gPz) ?? 1, largo: valor(gL), ancho: valor(gA), alto: valor(gH), orden: g.length }));
          }) }, '+ Agregar medida'),
          n(p.cantidad_generada) > 0 && n(p.cantidad_generada) !== n(p.cantidad)
            ? h('button', { class: 'btn', onclick: upd({ cantidad: n(p.cantidad_generada) }) }, `Usar ${cant_(p.cantidad_generada)} ${p.unidad || ''} como cantidad`) : null] : null,
        h('div', { class: 'b' }, 'Precio unitario (análisis)'),
        a.length ? a.map((r) => h('div', { class: 'mov' }, h('span', {}, r.descripcion, h('div', { class: 'mu' }, `${TIPOS_APU[r.tipo]} · ${cant_(r.cantidad)} ${r.unidad || ''} × ${fmt(r.precio)}`)),
          h('span', {}, fmt(r.importe), editable ? h('button', { class: 'btn o2 chico', style: 'margin-left:6px', 'aria-label': 'Quitar insumo', onclick: hacer(async () => { await q(sb.from('insumos_apu').delete().eq('id', r.id)); }) }, '×') : null)))
          : h('p', { class: 'mu' }, 'Sin insumos todavía.'),
        h('div', { class: 'mov' }, h('b', {}, `Precio por ${p.unidad || 'unidad'}`), h('b', {}, fmt(p.pu_apu),
          p.mano_obra ? h('div', { class: 'mu' }, `material ${fmt(p.materiales)} · mano de obra ${fmt(p.mano_obra)}`) : null)),
        n(p.cantidad_generada) > 0 || n(p.pu_apu) > 0 ? h('div', { class: 'mov', style: 'background:var(--amarillo,#fbe04a);padding:8px;border-radius:8px' }, h('b', {}, `${cant_(p.cantidad_generada)} ${p.unidad || ''} × ${fmt(p.pu_apu)}`), h('b', {}, fmt(n(p.cantidad_generada) * n(p.pu_apu)))) : null,
        editable ? [h('div', { class: 'grid2' }, h('label', {}, 'Tipo', iTipo), h('label', {}, 'Unidad', iU)), iDesc, h('div', { class: 'grid2' }, h('label', {}, 'Cuánto lleva por ' + (p.unidad || 'unidad'), iC), h('label', {}, 'Precio de ese insumo', iP)),
          h('button', { class: 'btn o2', onclick: hacer(async () => {
            if (!iDesc.value.trim()) throw new Error('Escribe el insumo.');
            await q(sb.from('insumos_apu').insert({ id: uuid(), empresa_id: est.empresa.id, partida_id: p.partida_id, tipo: iTipo.value, descripcion: iDesc.value.trim(),
              unidad: iU.value.trim() || null, cantidad: n(iC.value), precio: n(iP.value), orden: a.length }));
          }) }, '+ Agregar insumo'),
          n(p.pu_apu) > 0 && n(p.pu_apu) !== n(p.precio_unitario)
            ? h('button', { class: 'btn', onclick: upd({ precio_unitario: n(p.pu_apu) }) }, `Usar ${fmt(p.pu_apu)} como precio unitario`) : null,
          h('div', { class: 'grid2' }, h('label', {}, 'Cantidad', cant), h('label', {}, 'Precio unitario', pu)),
          h('button', { class: 'btn o2', onclick: upd(() => ({ cantidad: n(cant.value), precio_unitario: n(pu.value) })) }, 'Guardar a mano')] : null));
  };

  const nDesc = h('input', { placeholder: 'Ej. Muro de block 15 cm' }), nU = h('input', { placeholder: 'Unidad (m², ml, m³, pza)' }), nClave = h('input', { placeholder: 'Clave (ej. 001.1)', value: filtro || '' });
  const nCon = h('select', {}, est.conceptos.map((c) => h('option', { value: c.id }, c.nombre)));
  pintarSi(__v, 'Generadores y presupuesto', est.proyecto.nombre + (pres ? ` · versión ${pres.version} (${pres.estado === 'base' ? 'base, congelado' : 'borrador'})` : ''),
    h('div', { class: 'kpis' },
      h('div', { class: 'kpi' }, h('div', { class: 't' }, 'Presupuesto'), h('div', { class: 'v' }, fmt(total))),
      h('div', { class: 'kpi' }, h('div', { class: 't' }, 'Gastado'), h('div', { class: 'v' }, fmt(gastado))),
      h('div', { class: 'kpi ' + (total - gastado < 0 ? 'rojo' : '') }, h('div', { class: 't' }, 'Diferencia'), h('div', { class: 'v' }, dinero(total - gastado)))),
    partidas.length ? h('button', { class: 'btn o2', onclick: async (ev) => {
      ev.target.disabled = true; msg.textContent = '';
      try { await exportarPresupuesto(pres, partidas); } catch (e) { msg.textContent = mensaje(e); }
      ev.target.disabled = false;
    } }, 'Descargar presupuesto en Excel') : null,
    filtro ? h('div', { class: 'al am' }, ic('alerta'), `Solo partidas del presupuesto ${filtro}${est.filtroProv ? ' · ' + est.filtroProv : ''}`, h('button', { class: 'btn o2 chico', style: 'margin-left:auto', onclick: () => { est.filtroClave = null; est.filtroProv = null; pantallaGeneradores(); } }, 'Ver todas')) : null,
    filtro && est.filtroProv ? h('button', { class: 'btn o2', onclick: async () => {
      const fs = (await q(sb.from('planos_obra').select('ruta,version,cancelado_en').eq('proyecto_id', pid).eq('nombre', 'Presupuesto ' + est.filtroProv).order('version', { ascending: false })).catch(() => [])).filter((x) => !x.cancelado_en);
      if (!fs[0]) return avisar('Todavía no subes el presupuesto de este proveedor.');
      const { data } = await sb.storage.from('archivos').createSignedUrl(fs[0].ruta, 600); if (data) window.open(data.signedUrl, '_blank', 'noopener');
    } }, `Ver archivo del presupuesto de ${est.filtroProv}`) : null,
    !editable ? h('div', { class: 'al am' }, ic('alerta'), 'Presupuesto base congelado.',
      h('button', { class: 'btn o2 chico', style: 'margin-left:auto', onclick: hacer(async () => { await q(sb.rpc('nueva_version_presupuesto', { p_origen: pres.id })); }) }, 'Nueva versión')) : null,
    partidas.length ? Object.keys(ETAPAS).map((et) => {
      const ps = partidas.filter((p) => (p.etapa || 'sin_etapa') === et);
      return ps.length ? [h('div', { class: 'sec' }, `${ETAPAS[et]} · ${fmt(ps.reduce((s, p) => s + n(p.importe), 0))}`), ps.map(tarjeta)] : null;
    }) : h('div', { class: 'c mu' }, 'Todavía no hay conceptos. Agrega el primero abajo.'),
    editable ? h('details', { class: 'per' }, h('summary', {}, h('b', { style: 'color:var(--nar)' }, '+ Agregar concepto')),
      h('div', { class: 'det' }, nDesc, h('label', {}, 'Va en', nCon), h('div', { class: 'grid2' }, nU, nClave),
        h('button', { class: 'btn', onclick: hacer(async () => {
          if (!nDesc.value.trim()) throw new Error('Escribe el concepto.');
          const presId = await borrador();
          await q(sb.from('partidas').insert({ id: uuid(), empresa_id: est.empresa.id, presupuesto_id: presId, descripcion: nDesc.value.trim(), unidad: nU.value.trim() || null, clave: nClave.value.trim() || null,
            concepto_id: nCon.value || null, orden: partidas.length }));
        }) }, 'Agregar'))) : null,
    msg,
    editable && partidas.length ? h('button', { class: 'btn o2', onclick: hacer(async () => {
      if (!window.confirm('¿Aprobar como presupuesto base? Ya no se podrá editar; los cambios irán en una nueva versión.')) throw new Error('No se aprobó.');
      await q(sb.rpc('aprobar_presupuesto', { p_presupuesto: pres.id }));
    }) }, 'Aprobar como presupuesto base') : null);
}
const cant_ = (x) => cant(x);

// ───────── Tareas e incidencias (punch list) ─────────
const ESTADOS_TAREA = { pendiente: 'Pendiente', en_curso: 'En curso', hecha: 'Hecha' };
async function pantallaTareas() {
  const __v = est.vista; // si cambias de pantalla mientras carga, esta ya no se pinta
  const pid = est.proyecto.id, verHechas = est.tabTareas === 'hechas';
  const tareas = await q(sb.from('tareas_obra').select('*').eq('proyecto_id', pid).is('archivado_en', null).order('creado_en', { ascending: false }));
  const msg = h('p', { class: 'error' });
  const hacer = (fn) => async (ev) => {
    msg.textContent = ''; ev.target.disabled = true;
    try { await fn(); avisar('Guardado'); pantallaTareas(); } catch (e) { msg.textContent = mensaje(e); ev.target.disabled = false; }
  };
  const abiertas = tareas.filter((t) => t.estado !== 'hecha'), hoyS = hoy();
  const vencida = (t) => t.estado !== 'hecha' && t.fecha_limite && t.fecha_limite < hoyS;
  const orden = { alta: 0, media: 1, baja: 2 };
  const lista = (verHechas ? tareas.filter((t) => t.estado === 'hecha') : abiertas.sort((a, b) => orden[a.prioridad] - orden[b.prioridad]));
  const tarjeta = (t) => h('details', { class: 'per' },
    h('summary', {}, h('span', { style: 'flex:1;min-width:0' }, h('span', { class: 'tag ' + (t.tipo === 'incidencia' ? 't3' : 't4') }, t.tipo === 'incidencia' ? 'Incidencia' : 'Tarea'), ' ', h('b', {}, t.titulo),
      h('div', { class: 'mu' }, [t.responsable, t.fecha_limite ? 'para el ' + fechaCorta(t.fecha_limite) : null, vencida(t) ? 'VENCIDA' : null].filter(Boolean).join(' · '))),
      h('span', { class: 'tag ' + ({ alta: 't3', media: 't2', baja: 't1' })[t.prioridad] }, t.prioridad)),
    h('div', { class: 'det' }, t.notas ? h('p', { class: 'mu' }, t.notas) : null,
      h('div', { class: 'opciones' }, Object.entries(ESTADOS_TAREA).map(([v, txt]) => h('button', { class: t.estado === v ? 'on' : '',
        onclick: hacer(async () => { await q(sb.from('tareas_obra').update({ estado: v }).eq('id', t.id)); }) }, txt)))));
  const tipo = h('select', {}, h('option', { value: 'tarea' }, 'Tarea'), h('option', { value: 'incidencia' }, 'Incidencia o pendiente'));
  const titulo = h('input', { placeholder: 'Qué hay que hacer o qué pasó' }), resp = h('input', { placeholder: 'Responsable (opcional)' });
  const prio = h('select', {}, h('option', { value: 'alta' }, 'Alta'), h('option', { value: 'media', selected: true }, 'Media'), h('option', { value: 'baja' }, 'Baja'));
  const limite = h('input', { type: 'date' }), notas = h('input', { placeholder: 'Notas (opcional)' });
  const t = (v, txt) => h('button', { class: (est.tabTareas || 'abiertas') === v ? 'on' : '', onclick: () => { est.tabTareas = v; pantallaTareas(); } }, txt);
  pintarSi(__v, 'Tareas e incidencias', est.proyecto.nombre,
    h('div', { class: 'kpis' },
      h('div', { class: 'kpi' }, h('div', { class: 't' }, 'Pendientes'), h('div', { class: 'v' }, String(abiertas.length))),
      h('div', { class: 'kpi rojo' }, h('div', { class: 't' }, 'Alta prioridad'), h('div', { class: 'v' }, String(abiertas.filter((x) => x.prioridad === 'alta').length))),
      h('div', { class: 'kpi rojo' }, h('div', { class: 't' }, 'Vencidas'), h('div', { class: 'v' }, String(tareas.filter(vencida).length)))),
    h('details', { class: 'per' }, h('summary', {}, h('b', { style: 'color:var(--nar)' }, '+ Nueva tarea o incidencia')),
      h('div', { class: 'det' }, h('label', {}, 'Tipo', tipo), titulo, resp, h('div', { class: 'grid2' }, h('label', {}, 'Prioridad', prio), h('label', {}, 'Para cuándo', limite)), notas,
        h('button', { class: 'btn', onclick: hacer(async () => {
          if (!titulo.value.trim()) throw new Error('Escribe qué hay que hacer.');
          await q(sb.from('tareas_obra').insert({ id: uuid(), empresa_id: est.empresa.id, proyecto_id: pid, tipo: tipo.value, titulo: titulo.value.trim(),
            responsable: resp.value.trim() || null, prioridad: prio.value, fecha_limite: limite.value || null, notas: notas.value.trim() || null }));
        }) }, 'Guardar'))),
    msg,
    h('div', { class: 'pestanas' }, t('abiertas', 'Abiertas'), t('hechas', 'Hechas')),
    lista.length ? lista.map(tarjeta) : h('div', { class: 'c mu' }, verHechas ? 'Nada terminado todavía.' : 'Sin pendientes.'));
}

// ───────── Documentación: planos y archivos con versiones ─────────
const DISCIPLINAS = { arquitectonico: 'Arquitectónico', estructural: 'Estructural', instalaciones: 'Instalaciones', presupuesto: 'Presupuesto / generadores', contrato: 'Contratos', permiso: 'Permisos y licencias', otro: 'Otros' };
async function pantallaPlanos() {
  const __v = est.vista; // si cambias de pantalla mientras carga, esta ya no se pinta
  const pid = est.proyecto.id;
  const [todosR, provsP, trabsP] = await Promise.all([
    q(sb.from('planos_obra').select('*').eq('proyecto_id', pid).order('version', { ascending: false })),
    q(sb.from('proveedores').select('id,nombre,giro').eq('empresa_id', est.empresa.id).is('archivado_en', null)).catch(() => []),
    q(sb.from('trabajadores').select('id,nombre,oficio').eq('empresa_id', est.empresa.id).is('archivado_en', null)).catch(() => []),
  ]);
  const todosVivos = todosR.filter((x) => !x.cancelado_en), todos = todosVivos.filter((x) => !x.proveedor_id && !x.trabajador_id);
  const msg = h('p', { class: 'error' });
  const hacer = (fn) => async (ev) => {
    msg.textContent = ''; ev.target.disabled = true;
    try { await fn(); avisar('Guardado'); pantallaPlanos(); } catch (e) { msg.textContent = mensaje(e); ev.target.disabled = false; }
  };
  // Carpeta de cada proveedor y persona: se crea sola al darlos de alta.
  const carpeta = (quien, campo, etiqueta) => {
    const docs = todosVivos.filter((x) => x[campo] === quien.id), foto = selectorFoto('Foto'), arch = selectorArchivo('.pdf,.xlsx,.xls,.csv,.doc,.docx,.dwg,image/*', 'Elegir archivo');
    return h('details', { class: 'per' }, h('summary', {}, h('span', { style: 'flex:1' }, h('b', {}, quien.nombre), h('div', { class: 'mu' }, etiqueta)), h('span', { class: 'mu' }, `${docs.length} archivo(s)`)),
      h('div', { class: 'det' },
        docs.length ? docs.map((d) => h('div', { class: 'mov' }, h('span', {}, d.archivo_nombre || d.nombre, h('div', { class: 'mu' }, fechaCorta(d.fecha))),
          h('button', { class: 'btn o2 chico', onclick: async () => { const { data } = await sb.storage.from('archivos').createSignedUrl(d.ruta, 600); if (data) window.open(data.signedUrl, '_blank', 'noopener'); } }, 'Ver')))
          : h('p', { class: 'mu', style: 'margin:0' }, 'Sin archivos todavía.'),
        foto.nodo, arch.nodo,
        h('button', { class: 'btn o2', onclick: hacer(async () => {
          const f = foto.archivo() || arch.archivo(); if (!f) throw new Error('Toma una foto o elige un archivo.');
          const id = uuid(), ruta = `${est.empresa.id}/${pid}/${id}-${(f.name || 'foto.jpg').replace(/[^\w.\-]+/g, '_')}`;
          const cuerpo = f.type && f.type.startsWith('image/') ? await reducirImagen(f) : f;
          const { error } = await sb.storage.from('archivos').upload(ruta, cuerpo, { contentType: f.type || 'application/octet-stream', upsert: false }); if (error) throw error;
          await q(sb.from('planos_obra').insert({ id, empresa_id: est.empresa.id, proyecto_id: pid, nombre: 'Documentos ' + quien.nombre, disciplina: 'otro', ruta, archivo_nombre: f.name || 'foto.jpg', [campo]: quien.id }));
        }) }, 'Subir a su carpeta')));
  };
  const clave = (x) => x.nombre.trim().toLowerCase();
  const vigentes = Object.values(todos.reduce((m, x) => { if (!m[clave(x)]) m[clave(x)] = x; return m; }, {}));
  const abrir = (ruta) => async () => {
    const { data, error } = await sb.storage.from('archivos').createSignedUrl(ruta, 600);
    if (error || !data) return avisar('No se pudo abrir el archivo.');
    window.open(data.signedUrl, '_blank', 'noopener');
  };
  const selArch = selectorArchivo('.pdf,.dwg,.dxf,.xlsx,.xls,.csv,.doc,.docx,image/*', 'Elegir archivo'), archivo = selArch.inp;
  const nombres = h('datalist', { id: 'planos-nombres' }, vigentes.map((x) => h('option', { value: x.nombre })));
  const nombre = h('input', { placeholder: 'Nombre (ej. Planta arquitectónica)', list: 'planos-nombres' });
  archivo.alCambiar = () => { if (!nombre.value && archivo.files[0]) nombre.value = archivo.files[0].name.replace(/\.[^.]+$/, ''); };
  const disc = h('select', {}, Object.entries(DISCIPLINAS).map(([v, t]) => h('option', { value: v, selected: v === est.discInicial }, t)));
  est.discInicial = null;
  const notas = h('input', { placeholder: 'Qué cambió (opcional)' });
  const tarjeta = (x) => {
    const historial = todos.filter((y) => clave(y) === clave(x));
    return h('details', { class: 'per' },
      h('summary', {}, h('span', { style: 'flex:1;min-width:0' }, h('b', {}, x.nombre), h('div', { class: 'mu' }, `v${x.version} · ${fechaCorta(x.fecha)}` + (x.notas ? ' · ' + x.notas : ''))),
        h('button', { class: 'btn o2 chico', onclick: (e) => { e.preventDefault(); abrir(x.ruta)(); } }, 'Ver')),
      h('div', { class: 'det' }, historial.map((y) => h('div', { class: 'mov' }, h('span', {}, `Versión ${y.version}`, h('div', { class: 'mu' }, fechaCorta(y.fecha) + (y.notas ? ' · ' + y.notas : '') + (y.archivo_nombre ? ' · ' + y.archivo_nombre : ''))),
        h('button', { class: 'btn o2 chico', onclick: abrir(y.ruta) }, 'Ver')))));
  };
  pintarSi(__v, 'Documentación y planos', est.proyecto.nombre,
    h('div', { class: 'c', style: 'display:grid;gap:10px' }, h('div', { class: 'b' }, 'Subir plano o documento'),
      h('p', { class: 'mu', style: 'margin:0' }, 'PDF, DWG, Excel o imagen. Si el nombre ya existe, se guarda como versión nueva.'),
      selArch.nodo, nombre, nombres, h('label', {}, 'Tipo', disc), notas,
      h('button', { class: 'btn', onclick: hacer(async () => {
        const f = archivo.files[0];
        if (!f) throw new Error('Elige el archivo.');
        if (!nombre.value.trim()) throw new Error('Escribe el nombre.');
        const id = uuid(), ruta = `${est.empresa.id}/${pid}/${id}-${f.name.replace(/[^\w.\-]+/g, '_')}`;
        const { error } = await sb.storage.from('archivos').upload(ruta, f, { contentType: f.type || 'application/octet-stream', upsert: false });
        if (error) throw error;
        await q(sb.from('planos_obra').insert({ id, empresa_id: est.empresa.id, proyecto_id: pid, nombre: nombre.value.trim(), disciplina: disc.value, ruta,
          archivo_nombre: f.name, notas: notas.value.trim() || null }));
      }) }, 'Subir'), msg),
    vigentes.length ? Object.keys(DISCIPLINAS).map((d) => { const xs = vigentes.filter((x) => x.disciplina === d); return xs.length ? [h('div', { class: 'sec' }, DISCIPLINAS[d]), xs.map(tarjeta)] : null; })
      : h('div', { class: 'c mu' }, 'Todavía no hay planos ni documentos.'),
    provsP.length ? [h('div', { class: 'sec' }, 'Carpetas de proveedores'), provsP.map((x) => carpeta(x, 'proveedor_id', GIROS[x.giro || 'otro'] || 'Proveedor'))] : null,
    trabsP.length ? [h('div', { class: 'sec' }, 'Carpetas del personal'), trabsP.map((x) => carpeta(x, 'trabajador_id', x.oficio || 'Personal'))] : null);
}

// ───────── Reporte de obra (se guarda como PDF desde el celular) ─────────
async function pantallaReporte() {
  const __v = est.vista; // si cambias de pantalla mientras carga, esta ya no se pinta
  const pid = est.proyecto.id, opc = (p) => q(p).catch(() => []);
  const inicioMes = hoy().slice(0, 8) + '01';
  est.repDesde = est.repDesde || inicioMes; est.repHasta = est.repHasta || hoy();
  const enRango = (f) => f && f >= est.repDesde && f <= est.repHasta;
  const [fin, etapas, avProy, avCon, compras, provs, personas, tareas, fotosR] = await Promise.all([
    q(sb.from('v_proyecto_finanzas').select('*').eq('proyecto_id', pid).maybeSingle()),
    opc(sb.from('v_costo_etapa').select('*').eq('proyecto_id', pid)),
    q(sb.from('v_avance_proyecto').select('*').eq('proyecto_id', pid).maybeSingle()).catch(() => null),
    opc(sb.from('v_avance_concepto').select('nombre,avance_real,avance_plan,inicio_plan,orden').eq('proyecto_id', pid).order('orden')),
    opc(sb.from('v_compras_resumen').select('compra_id,fecha,proveedor_id,comprometido,pagado,por_pagar').eq('proyecto_id', pid)),
    opc(sb.from('proveedores').select('id,nombre').eq('empresa_id', est.empresa.id)),
    opc(sb.from('v_contratos_saldo').select('contrato_id,trabajador,oficio,pagado,falta,finiquitado').eq('proyecto_id', pid)),
    opc(sb.from('tareas_obra').select('titulo,tipo,prioridad,estado,fecha_limite,archivado_en').eq('proyecto_id', pid)),
    opc(sb.from('fotos_obra').select('ruta,nota,fecha,tipo,cancelado_en').eq('proyecto_id', pid).eq('tipo', 'avance')),
  ]);
  const quien = Object.fromEntries(personas.map((x) => [x.contrato_id, x.trabajador]));
  const pagosMO = personas.length ? await opc(sb.from('pagos_mano_obra').select('fecha,contrato_id,tipo,monto,cancelado_en').in('contrato_id', Object.keys(quien))) : [];
  const fotos = await conUrls(fotosR.filter((x) => !x.cancelado_en && enRango(x.fecha)).slice(0, 9)).catch(() => []);
  const f = fin || {}, m2 = n(est.proyecto.m2_construccion), prov = Object.fromEntries(provs.map((x) => [x.id, x.nombre]));
  const comprasP = compras.filter((c) => enRango(c.fecha)).sort((a, b) => String(a.fecha).localeCompare(String(b.fecha)));
  const pagosP = pagosMO.filter((x) => !x.cancelado_en && enRango(x.fecha));
  const gastoP = comprasP.reduce((a, c) => a + n(c.comprometido), 0) + pagosP.reduce((a, x) => a + n(x.monto), 0);
  const abiertas = tareas.filter((t) => !t.archivado_en && t.estado !== 'hecha');
  const fila = (a, b) => h('div', { class: 'mov' }, h('span', {}, a), b);
  const desde = h('input', { type: 'date', value: est.repDesde }), hasta = h('input', { type: 'date', value: est.repHasta });
  const enConcepto = avCon.filter((c) => c.inicio_plan || n(c.avance_real) > 0);
  pintarSi(__v, 'Reporte de obra', est.proyecto.nombre,
    h('div', { class: 'c no-imprimir', style: 'display:grid;gap:10px' },
      h('div', { class: 'grid2' }, h('label', {}, 'Desde', desde), h('label', {}, 'Hasta', hasta)),
      h('button', { class: 'btn o2', onclick: () => { est.repDesde = desde.value || inicioMes; est.repHasta = hasta.value || hoy(); pantallaReporte(); } }, 'Actualizar periodo'),
      h('button', { class: 'btn', onclick: () => window.print() }, 'Guardar PDF / imprimir'),
      h('p', { class: 'mu', style: 'margin:0' }, 'En la ventana que se abre elige "Guardar como PDF". Luego lo compartes por WhatsApp o correo.')),
    h('div', { class: 'reporte' },
      h('div', { class: 'c' }, h('h3', {}, `${est.empresa.nombre} · ${est.proyecto.nombre}`),
        h('div', { class: 'mu' }, `Periodo ${fechaCorta(est.repDesde)}/${est.repDesde.slice(0, 4)} al ${fechaCorta(est.repHasta)}/${est.repHasta.slice(0, 4)} · generado ${new Date().toLocaleString('es-MX')}`)),
      h('div', { class: 'c' }, h('h3', {}, 'Resumen'),
        fila('Avance real', h('b', {}, avProy ? n(avProy.avance_real) + '%' : '—')),
        fila('Avance planeado a hoy', h('b', {}, avProy && avProy.avance_plan != null ? n(avProy.avance_plan) + '%' : '—')),
        fila('Gastado en el periodo', dinero(gastoP, 'b')),
        fila('Total comprometido de la obra', dinero(f.comprometido)),
        fila('Pagado (compras)', dinero(f.pagado)),
        fila('Por pagar (compras)', dinero(f.por_pagar)),
        fila('Por pagar (mano de obra)', dinero(personas.filter((x) => !x.finiquitado).reduce((a, x) => a + Math.max(0, n(x.falta)), 0))),
        n(f.presupuesto_vigente) ? fila('Presupuesto vigente', dinero(f.presupuesto_vigente)) : null,
        m2 > 0 ? fila(`Costo por m² (${cant(m2)} m²)`, dinero(n(f.comprometido) / m2, 'b')) : null),
      etapas.some((e) => n(e.costo)) ? h('div', { class: 'c' }, h('h3', {}, 'Costo por etapa'),
        Object.keys(ETAPAS).map((k) => etapas.find((e) => e.etapa === k)).filter((e) => e && n(e.costo))
          .map((e) => fila(ETAPAS[e.etapa], h('span', {}, dinero(e.costo), m2 > 0 ? h('span', { class: 'mu' }, ' · ' + fmt(e.costo_m2) + '/m²') : null)))) : null,
      enConcepto.length ? h('div', { class: 'c' }, h('h3', {}, 'Avance por concepto'),
        enConcepto.map((c) => fila(c.nombre, h('b', {}, n(c.avance_real) + '%' + (c.avance_plan != null ? ` (plan ${n(c.avance_plan)}%)` : ''))))) : null,
      h('div', { class: 'c' }, h('h3', {}, 'Compras del periodo'),
        comprasP.length ? comprasP.map((c) => fila(fechaCorta(c.fecha) + ' · ' + (prov[c.proveedor_id] || 'Sin proveedor'), dinero(c.comprometido))) : h('p', { class: 'mu' }, 'Sin compras.')),
      h('div', { class: 'c' }, h('h3', {}, 'Pagos a personas del periodo'),
        pagosP.length ? pagosP.map((x) => fila(fechaCorta(x.fecha) + ' · ' + quien[x.contrato_id] + ' · ' + x.tipo, dinero(x.monto))) : h('p', { class: 'mu' }, 'Sin pagos.')),
      h('div', { class: 'c' }, h('h3', {}, 'Pendientes abiertos'),
        abiertas.length ? abiertas.map((t) => fila((t.tipo === 'incidencia' ? 'Incidencia: ' : '') + t.titulo, h('span', { class: 'mu' }, t.prioridad + (t.fecha_limite ? ' · ' + fechaCorta(t.fecha_limite) : ''))))
          : h('p', { class: 'mu' }, 'Sin pendientes.')),
      fotos.length ? h('div', { class: 'c' }, h('h3', {}, 'Fotos de avance'), h('div', { class: 'fotos' }, fotos.map((x) => h('figure', {},
        x.url ? h('img', { src: x.url, alt: x.nota || 'Foto de avance' }) : null, h('figcaption', {}, fechaCorta(x.fecha) + (x.nota ? ' · ' + x.nota : '')))))) : null));
  if (est.imprimir && est.vista === __v) { est.imprimir = false; setTimeout(() => window.print(), 700); }
}

// ───────── Calendario de obra: qué pasó cada día (avances, fotos, compras, pagos, archivos, tareas) ─────────
const MESES = ['enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio', 'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre'];
const DIAS_SEM = ['Lun', 'Mar', 'Mié', 'Jue', 'Vie', 'Sáb', 'Dom'];
const TIPOS_EV = { avance: 'Avances', foto: 'Fotos', compra: 'Compras', pago: 'Pagos a personas', archivo: 'Archivos', tarea: 'Tareas terminadas' };
const iso = (d) => d.toLocaleDateString('en-CA');
async function pantallaCalendario() {
  const __v = est.vista; // si cambias de pantalla mientras carga, esta ya no se pinta
  const pid = est.proyecto.id, opc = (p) => q(p).catch(() => []);
  est.calVista = est.calVista || 'mes'; est.calFecha = est.calFecha || hoy(); est.calDia = est.calDia || hoy();
  const [avances, fotosR, compras, provs, personas, tareas, planos] = await Promise.all([
    opc(sb.from('avances_obra').select('fecha,concepto_id,avance,hecho,cancelado_en').eq('proyecto_id', pid)),
    opc(sb.from('fotos_obra').select('id,ruta,nota,fecha,tipo,cancelado_en').eq('proyecto_id', pid)),
    opc(sb.from('v_compras_resumen').select('compra_id,fecha,proveedor_id,comprometido,folio').eq('proyecto_id', pid)),
    opc(sb.from('proveedores').select('id,nombre').eq('empresa_id', est.empresa.id)),
    opc(sb.from('v_contratos_saldo').select('contrato_id,trabajador').eq('proyecto_id', pid)),
    opc(sb.from('tareas_obra').select('titulo,tipo,estado,terminada_en,archivado_en').eq('proyecto_id', pid)),
    opc(sb.from('planos_obra').select('nombre,version,ruta,fecha,cancelado_en').eq('proyecto_id', pid)),
  ]);
  const programa = ['programa', 'dinamico'].includes(est.calVista) ? await opc(sb.from('v_avance_concepto').select('*').eq('proyecto_id', pid).order('orden')) : [];
  const quien = Object.fromEntries(personas.map((x) => [x.contrato_id, x.trabajador]));
  const pagosMO = personas.length ? await opc(sb.from('pagos_mano_obra').select('fecha,contrato_id,tipo,monto,cancelado_en').in('contrato_id', Object.keys(quien))) : [];
  const concepto = Object.fromEntries(est.conceptos.map((c) => [c.id, c.nombre])), prov = Object.fromEntries(provs.map((x) => [x.id, x.nombre]));
  const ev = {}, add = (f, e) => { if (f) (ev[String(f).slice(0, 10)] ||= []).push(e); };
  avances.filter((a) => !a.cancelado_en).forEach((a) => add(a.fecha, { t: 'avance', txt: `${concepto[a.concepto_id] || 'Concepto'}: ${n(a.avance)}%` + (a.hecho ? ' · ' + a.hecho : '') }));
  fotosR.filter((x) => !x.cancelado_en).forEach((x) => add(x.fecha, { t: 'foto', foto: x }));
  compras.forEach((c) => add(c.fecha, { t: 'compra', txt: (prov[c.proveedor_id] || 'Sin proveedor') + (c.folio ? ' · ' + c.folio : ''), v: c.comprometido }));
  pagosMO.filter((x) => !x.cancelado_en).forEach((x) => add(x.fecha, { t: 'pago', txt: `${quien[x.contrato_id]} · ${x.tipo}`, v: x.monto }));
  planos.filter((x) => !x.cancelado_en).forEach((x) => add(x.fecha, { t: 'archivo', txt: `${x.nombre} v${x.version}`, ruta: x.ruta }));
  tareas.filter((t) => !t.archivado_en && t.estado === 'hecha' && t.terminada_en).forEach((t) => add(new Date(t.terminada_en).toLocaleDateString('en-CA'), { t: 'tarea', txt: t.titulo }));

  const ref = new Date(est.calFecha + 'T12:00:00'), vista = est.calVista;
  const mover = (k) => {
    const d = new Date(ref);
    if (vista === 'dia') d.setDate(d.getDate() + k); else if (vista === 'semana') d.setDate(d.getDate() + 7 * k);
    else if (vista === 'mes') d.setMonth(d.getMonth() + k, 1); else d.setFullYear(d.getFullYear() + k, 0, 1);
    est.calFecha = iso(d); if (vista === 'dia') est.calDia = est.calFecha; pantallaCalendario();
  };
  const puntos = (f) => { const ts = new Set((ev[f] || []).map((e) => e.t)); return h('span', { class: 'puntos' }, Object.keys(TIPOS_EV).filter((t) => ts.has(t)).map((t) => h('i', { class: 'p-' + t }))); };
  const elegir = (f) => () => { est.calDia = f; pantallaCalendario(); };
  const celda = (f, etiqueta) => h('button', { class: 'dia' + (f === est.calDia ? ' sel' : '') + (f === hoy() ? ' hoy' : '') + ((ev[f] || []).length ? ' con' : ''),
    'aria-label': f, onclick: elegir(f) }, h('span', {}, etiqueta), puntos(f));
  const lunes = (d) => { const x = new Date(d); x.setDate(x.getDate() - ((x.getDay() + 6) % 7)); return x; };

  let titulo, cuerpo;
  if (vista === 'mes') {
    const y = ref.getFullYear(), m = ref.getMonth(), primero = new Date(y, m, 1, 12), dias = new Date(y, m + 1, 0).getDate();
    titulo = `${MESES[m]} ${y}`;
    cuerpo = h('div', { class: 'cal-mes' }, DIAS_SEM.map((d) => h('span', { class: 'cal-cab' }, d)),
      Array.from({ length: (primero.getDay() + 6) % 7 }, () => h('span', {})),
      Array.from({ length: dias }, (_, i) => celda(iso(new Date(y, m, i + 1, 12)), String(i + 1))));
  } else if (vista === 'semana') {
    const l = lunes(ref), ds = Array.from({ length: 7 }, (_, i) => { const d = new Date(l); d.setDate(l.getDate() + i); return d; });
    titulo = `Semana del ${ds[0].getDate()} ${MESES[ds[0].getMonth()].slice(0, 3)} al ${ds[6].getDate()} ${MESES[ds[6].getMonth()].slice(0, 3)}`;
    cuerpo = h('div', { class: 'cal-semana' }, ds.map((d, i) => { const f = iso(d), es = ev[f] || [];
      return h('button', { class: 'semdia' + (f === est.calDia ? ' sel' : '') + (f === hoy() ? ' hoy' : ''), onclick: elegir(f) },
        h('b', {}, `${DIAS_SEM[i]} ${d.getDate()}`), h('span', { class: 'mu' }, es.length ? `${es.length} registro(s)` : 'Sin registros'), puntos(f)); }));
  } else if (vista === 'anio') {
    const y = ref.getFullYear(); titulo = String(y);
    cuerpo = h('div', { class: 'cal-anio' }, MESES.map((nm, m) => {
      const pref = `${y}-${String(m + 1).padStart(2, '0')}`, k = Object.keys(ev).filter((f) => f.startsWith(pref)), total = k.reduce((s, f) => s + ev[f].length, 0);
      return h('button', { class: 'mesbtn' + (total ? ' con' : ''), onclick: () => { est.calVista = 'mes'; est.calFecha = pref + '-01'; pantallaCalendario(); } },
        h('b', {}, nm.slice(0, 3)), h('span', { class: 'mu' }, total ? `${k.length} día(s) con registros` : '—'));
    }));
  } else if (vista === 'programa') {
    // Programa de obra tipo Gantt: barra planeada por concepto, relleno = avance real, línea roja = hoy.
    const cs = programa.filter((c) => c.inicio_plan && c.fin_plan);
    titulo = 'Programa de obra';
    if (!cs.length) cuerpo = h('p', { class: 'mu' }, 'Pon fechas de inicio y fin a los conceptos en Avance de obra para ver el programa.');
    else {
      const dia = (f) => new Date(f + 'T12:00:00').getTime() / 864e5;
      const ini = lunes(new Date(cs.reduce((a, c) => c.inicio_plan < a ? c.inicio_plan : a, cs[0].inicio_plan) + 'T12:00:00'));
      const finD = Math.max(...cs.map((c) => dia(c.fin_plan))), d0 = dia(iso(ini)), semanas = Math.max(1, Math.ceil((finD - d0 + 1) / 7)), total = semanas * 7;
      const pct = (d) => (100 * (d - d0)) / total, hoyD = dia(hoy());
      const cab = Array.from({ length: semanas }, (_, i) => { const d = new Date(ini); d.setDate(d.getDate() + 7 * i); return h('span', {}, `${d.getDate()}/${d.getMonth() + 1}`); });
      cuerpo = h('div', { class: 'gantt-caja' }, h('div', { class: 'gantt-tabla', style: `min-width:${110 + semanas * 34}px` },
        h('div', { class: 'gantt-fila cab' }, h('span', {}, 'Concepto'), h('div', { class: 'gantt-cab', style: `grid-template-columns:repeat(${semanas},1fr)` }, cab)),
        cs.map((c) => { const a = pct(dia(c.inicio_plan)), w = pct(dia(c.fin_plan) + 1) - a, r = n(c.avance_real), atr = c.avance_plan != null && r + 5 < n(c.avance_plan);
          return h('div', { class: 'gantt-fila' }, h('span', { class: 'gantt-nom' }, c.nombre, h('b', { class: atr ? 'rojo' : 'verde' }, ' ' + r + '%')),
            h('div', { class: 'gantt-pista', style: `background-size:${100 / semanas}% 100%` },
              h('div', { class: 'gantt-barra' + (atr ? ' atrasada' : ''), style: `left:${a}%;width:${w}%` }, h('i', { style: `width:${r}%` })),
              hoyD >= d0 && hoyD <= d0 + total ? h('div', { class: 'gantt-hoy', style: `left:${pct(hoyD)}%` }) : null)); })));
    }
  } else if (vista === 'dinamico') {
    // Vista dinámica tipo cronograma semanal: etapas a la izquierda, semanas o meses arriba, barras de color con el nombre del concepto.
    const cs = programa.filter((c) => c.inicio_plan && c.fin_plan), porMes = est.calEscala === 'mes';
    titulo = 'Cronograma de obra';
    if (!cs.length) cuerpo = h('p', { class: 'mu' }, 'Pon fechas de inicio y fin a los conceptos en Avance de obra para ver el cronograma.');
    else {
      const dia = (f) => new Date(f + 'T12:00:00').getTime() / 864e5;
      const minF = cs.reduce((a, c) => (c.inicio_plan < a ? c.inicio_plan : a), cs[0].inicio_plan), maxF = cs.reduce((a, c) => (c.fin_plan > a ? c.fin_plan : a), cs[0].fin_plan);
      let cols;
      if (porMes) {
        const a = new Date(minF + 'T12:00:00'), b = new Date(maxF + 'T12:00:00'); cols = [];
        for (let d = new Date(a.getFullYear(), a.getMonth(), 1, 12); d <= b; d = new Date(d.getFullYear(), d.getMonth() + 1, 1, 12))
          cols.push({ ini: dia(iso(d)), fin: dia(iso(new Date(d.getFullYear(), d.getMonth() + 1, 0, 12))) + 1, t1: MESES[d.getMonth()].slice(0, 3), t2: String(d.getFullYear()) });
      } else {
        const l = lunes(new Date(minF + 'T12:00:00')), n2 = Math.max(1, Math.ceil((dia(maxF) - dia(iso(l)) + 1) / 7));
        cols = Array.from({ length: n2 }, (_, i) => { const d = new Date(l); d.setDate(l.getDate() + 7 * i); return { ini: dia(iso(d)), fin: dia(iso(d)) + 7, t1: `Semana ${i + 1}`, t2: `${d.getDate()}/${d.getMonth() + 1}` }; });
      }
      const d0 = cols[0].ini, dT = cols[cols.length - 1].fin - d0, pct = (d) => (100 * (d - d0)) / dT, hoyD = dia(hoy());
      const etapas = Object.keys(ETAPAS).filter((e) => cs.some((c) => c.etapa === e));
      cuerpo = h('div', { class: 'din-caja' }, h('div', { class: 'din', style: `min-width:${96 + cols.length * (porMes ? 70 : 76)}px` },
        h('div', { class: 'din-fila din-cab' }, h('div', { class: 'din-etapa cab' }, 'Etapas'),
          h('div', { class: 'din-cols', style: `grid-template-columns:repeat(${cols.length},1fr)` }, cols.map((c) => h('span', {}, h('b', {}, c.t1), h('br'), c.t2)))),
        etapas.map((e) => { const xs = cs.filter((c) => c.etapa === e);
          return h('div', { class: 'din-fila' }, h('div', { class: 'din-etapa et-' + e }, ETAPAS[e]),
            h('div', { class: 'din-zona', style: `height:${xs.length * 30 + 10}px;background-size:${100 / cols.length}% 100%` },
              xs.map((c, i) => { const a = pct(dia(c.inicio_plan)), w = Math.max(3, pct(dia(c.fin_plan) + 1) - a), r = n(c.avance_real);
                return h('div', { class: 'din-barra et-' + e, style: `top:${6 + i * 30}px;left:${a}%;width:${w}%`, title: `${c.nombre} · ${r}%` },
                  h('i', { style: `width:${r}%` }), h('span', {}, `${c.nombre} · ${r}%`)); }),
              hoyD >= d0 && hoyD <= d0 + dT ? h('div', { class: 'gantt-hoy', style: `left:${pct(hoyD)}%` }) : null)); })),
        h('div', { class: 'leyenda', style: 'flex-wrap:wrap' }, etapas.map((e) => h('span', {}, h('i', { class: 'et-' + e }), ETAPAS[e])),
          h('span', {}, h('i', { style: 'background:var(--rojo);width:3px' }), 'Hoy')));
    }
  } else { titulo = new Date(est.calDia + 'T12:00:00').toLocaleDateString('es-MX', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' }); cuerpo = null; }

  // Detalle del día elegido: un desplegable por tipo.
  const delDia = ev[est.calDia] || [];
  const fotosDia = await conUrls(delDia.filter((e) => e.t === 'foto').map((e) => e.foto)).catch(() => []);
  const verArchivo = (ruta) => async () => { const { data } = await sb.storage.from('archivos').createSignedUrl(ruta, 600); if (data) window.open(data.signedUrl, '_blank', 'noopener'); };
  const bloque = (t) => {
    const es = delDia.filter((e) => e.t === t); if (!es.length) return null;
    return h('details', { class: 'per', open: true }, h('summary', {}, h('span', {}, h('i', { class: 'p-' + t, style: 'display:inline-block;width:10px;height:10px;border-radius:50%;margin-right:6px' }), h('b', {}, TIPOS_EV[t])), h('span', { class: 'mu' }, String(es.length))),
      h('div', { class: 'det' }, t === 'foto' ? h('div', { class: 'fotos' }, fotosDia.map((x) => h('figure', {}, x.url ? h('img', { src: x.url, alt: x.nota || 'Foto', loading: 'lazy' }) : null, h('figcaption', {}, x.nota || (x.tipo === 'ticket' ? 'Ticket' : 'Avance')))))
        : es.map((e) => h('div', { class: 'mov' }, h('span', {}, e.txt), e.ruta ? h('button', { class: 'btn o2 chico', onclick: verArchivo(e.ruta) }, 'Ver') : e.v != null ? dinero(e.v) : null))));
  };
  const vistaBtn = (v, txt) => h('button', { class: vista === v ? 'on' : '', onclick: () => { est.calVista = v; if (v === 'dia') est.calFecha = est.calDia; pantallaCalendario(); } }, txt);
  pintarSi(__v, et('Calendario de obra'), est.proyecto.nombre,
    h('div', { class: 'pestanas' }, vistaBtn('dia', 'Día'), vistaBtn('semana', 'Semana'), vistaBtn('mes', 'Mes'), vistaBtn('anio', 'Año'), vistaBtn('programa', 'Programa')),
    h('div', { style: 'display:flex;justify-content:flex-end;margin-top:-4px' }, h('button', { class: 'btn-discreto' + (vista === 'dinamico' ? ' on' : ''), onclick: () => { est.calVista = vista === 'dinamico' ? 'mes' : 'dinamico'; pantallaCalendario(); } }, vista === 'dinamico' ? '← Calendario' : '▦ Vista dinámica')),
    h('div', { class: 'c' },
      vista === 'dinamico' ? h('div', { class: 'row', style: 'margin-bottom:8px' }, h('b', {}, titulo), h('div', { class: 'pestanas', style: 'flex:none' },
        h('button', { class: est.calEscala === 'mes' ? '' : 'on', onclick: () => { est.calEscala = 'semana'; pantallaCalendario(); } }, 'Semanas'),
        h('button', { class: est.calEscala === 'mes' ? 'on' : '', onclick: () => { est.calEscala = 'mes'; pantallaCalendario(); } }, 'Meses'))) :
      vista === 'programa' ? h('div', { class: 'b', style: 'margin-bottom:8px' }, titulo) : h('div', { class: 'row', style: 'margin-bottom:8px' }, h('button', { class: 'btn o2 chico', 'aria-label': 'Anterior', onclick: () => mover(-1) }, '‹'),
        h('b', { style: 'text-transform:capitalize' }, titulo), h('button', { class: 'btn o2 chico', 'aria-label': 'Siguiente', onclick: () => mover(1) }, '›')),
      cuerpo,
      ['programa', 'dinamico'].includes(vista) ? null : h('div', { class: 'leyenda', style: 'flex-wrap:wrap' }, Object.entries(TIPOS_EV).map(([t, txt]) => h('span', {}, h('i', { class: 'p-' + t, style: 'border-radius:50%' }), txt)))),
    ['programa', 'dinamico'].includes(vista) ? null : vista !== 'dia' ? h('div', { class: 'sec' }, new Date(est.calDia + 'T12:00:00').toLocaleDateString('es-MX', { weekday: 'long', day: 'numeric', month: 'long' })) : null,
    ['programa', 'dinamico'].includes(vista) ? null : delDia.length ? Object.keys(TIPOS_EV).map(bloque) : h('div', { class: 'c mu' }, 'Ese día no hay registros.'));
}

// ───────── Permisos y licencias (trámites de gobierno) ─────────
const TRAMITES = {
  licencia: ['Licencia de construcción', 'Desarrollo Urbano municipal'], alineamiento: ['Alineamiento y número oficial', 'Desarrollo Urbano municipal'],
  uso_suelo: ['Uso de suelo', 'Desarrollo Urbano municipal'], dro: ['DRO / perito responsable', 'Colegio o municipio'],
  cfe: ['CFE provisional de obra', 'CFE'], agua: ['Toma de agua', 'Organismo de agua municipal'], drenaje: ['Drenaje / descarga', 'Organismo de agua municipal'],
  sindicato: ['Sindicato (convenio de obra)', 'Sindicato de la construcción'], imss: ['IMSS (registro de obra SIROC)', 'IMSS'],
  proteccion_civil: ['Protección civil', 'Protección Civil municipal'], demolicion: ['Permiso de demolición', 'Desarrollo Urbano municipal'],
  terminacion: ['Aviso de terminación de obra', 'Desarrollo Urbano municipal'],
};
const ESTADOS_TR = { pendiente: ['Pendiente', 't2'], en_tramite: ['En trámite', 't4'], aprobado: ['Aprobado', 't1'], vencido: ['Vencido', 't3'], no_aplica: ['No aplica', ''] };
async function pantallaTramites() {
  const __v = est.vista; // si cambias de pantalla mientras carga, esta ya no se pinta
  const pid = est.proyecto.id;
  const [trs, docsR] = await Promise.all([
    q(sb.from('tramites_obra').select('*').eq('proyecto_id', pid).is('archivado_en', null)),
    q(sb.from('planos_obra').select('id,nombre,ruta,archivo_nombre,fecha,tramite_id,cancelado_en').eq('proyecto_id', pid).eq('disciplina', 'permiso')).catch(() => []),
  ]);
  const docs = docsR.filter((d) => !d.cancelado_en && d.tramite_id);
  const msg = h('p', { class: 'error' });
  const hacer = (fn) => async (ev) => { msg.textContent = ''; ev.target.disabled = true;
    try { await fn(); avisar('Guardado'); pantallaTramites(); } catch (e) { msg.textContent = mensaje(e); ev.target.disabled = false; } };
  const enDias = (f) => f ? Math.round((new Date(f + 'T12:00:00') - new Date(hoy() + 'T12:00:00')) / 864e5) : null;
  const estadoReal = (t) => t && t.estado === 'aprobado' && t.fecha_vencimiento && enDias(t.fecha_vencimiento) < 0 ? 'vencido' : (t ? t.estado : 'pendiente');
  const abrir = (ruta) => async () => { const { data } = await sb.storage.from('archivos').createSignedUrl(ruta, 600); if (data) window.open(data.signedUrl, '_blank', 'noopener'); };
  const subirDoc = async (archivo, t, nombre) => {
    const id = uuid(), ruta = `${est.empresa.id}/${pid}/${id}-${(archivo.name || 'foto.jpg').replace(/[^\w.\-]+/g, '_')}`;
    const cuerpo = archivo.type && archivo.type.startsWith('image/') ? await reducirImagen(archivo) : archivo;
    const { error } = await sb.storage.from('archivos').upload(ruta, cuerpo, { contentType: archivo.type || 'application/octet-stream', upsert: false });
    if (error) throw error;
    await q(sb.from('planos_obra').insert({ id, empresa_id: est.empresa.id, proyecto_id: pid, nombre, disciplina: 'permiso', ruta, archivo_nombre: archivo.name || null, tramite_id: t }));
  };
  const tarjeta = ([clave, [nombre, depDef]], t) => {
    const e = estadoReal(t), dias = t && t.fecha_vencimiento ? enDias(t.fecha_vencimiento) : null, misDocs = t ? docs.filter((d) => d.tramite_id === t.id) : [];
    const sel = h('select', {}, Object.entries(ESTADOS_TR).map(([v, [txt]]) => h('option', { value: v, selected: (t ? t.estado : 'pendiente') === v }, txt)));
    const dep = h('input', { value: (t && t.dependencia) || depDef, placeholder: 'Dependencia' }), folio = h('input', { value: (t && t.folio) || '', placeholder: 'Folio o número' });
    const fT = h('input', { type: 'date', value: (t && t.fecha_tramite) || '' }), fV = h('input', { type: 'date', value: (t && t.fecha_vencimiento) || '' });
    const costo = h('input', { type: 'number', step: 'any', inputmode: 'decimal', value: t && t.costo != null ? t.costo : '', placeholder: 'Costo $' });
    const gestor = h('input', { value: (t && t.gestor) || '', placeholder: 'Quién lo tramita' }), notas = h('input', { value: (t && t.notas) || '', placeholder: 'Notas' });
    const foto = selectorFoto('Foto del documento'), selPdf = selectorArchivo('.pdf,image/*', 'Elegir PDF'), arch = selPdf.inp;
    const titulo = clave === 'otro' ? (t && t.nombre) || 'Otro' : nombre;
    const datos = () => ({ estado: sel.value, dependencia: dep.value.trim() || null, folio: folio.value.trim() || null, fecha_tramite: fT.value || null,
      fecha_vencimiento: fV.value || null, costo: costo.value === '' ? null : n(costo.value), gestor: gestor.value.trim() || null, notas: notas.value.trim() || null });
    return h('details', { class: 'per' },
      h('summary', {}, h('span', { style: 'flex:1;min-width:0' }, h('b', {}, titulo),
        h('div', { class: 'mu' }, [t && t.folio ? 'Folio ' + t.folio : null, dias != null ? (dias < 0 ? `venció hace ${-dias} día(s)` : `vence en ${dias} día(s)`) : null, misDocs.length ? `${misDocs.length} archivo(s)` : null].filter(Boolean).join(' · ') || 'Sin datos')),
        h('span', { class: 'tag ' + ESTADOS_TR[e][1] }, ESTADOS_TR[e][0])),
      h('div', { class: 'det' },
        h('div', { class: 'grid2' }, h('label', {}, 'Estado', sel), h('label', {}, 'Costo', costo)), dep, folio,
        h('div', { class: 'grid2' }, h('label', {}, 'Fecha de trámite', fT), h('label', {}, 'Vence', fV)), gestor, notas,
        h('button', { class: 'btn', onclick: hacer(async () => {
          if (t) await q(sb.from('tramites_obra').update(datos()).eq('id', t.id));
          else await q(sb.from('tramites_obra').insert({ id: uuid(), empresa_id: est.empresa.id, proyecto_id: pid, tipo: clave, ...datos() }));
        }) }, 'Guardar datos'),
        t ? [h('div', { class: 'b' }, 'Documentos y fotos'),
          misDocs.length ? misDocs.map((d) => h('div', { class: 'mov' }, h('span', {}, d.archivo_nombre || d.nombre, h('div', { class: 'mu' }, fechaCorta(d.fecha))), h('button', { class: 'btn o2 chico', onclick: abrir(d.ruta) }, 'Ver')))
            : h('p', { class: 'mu', style: 'margin:0' }, 'Sin documentos todavía.'),
          foto.nodo, h('div', { class: 'mu' }, 'O sube un PDF'), selPdf.nodo,
          h('button', { class: 'btn o2', onclick: hacer(async () => {
            const a = foto.archivo() || arch.files[0];
            if (!a) throw new Error('Toma una foto o elige un archivo.');
            await subirDoc(a, t.id, titulo);
          }) }, 'Subir documento')] : h('p', { class: 'mu', style: 'margin:0' }, 'Guarda los datos para poder subir fotos y documentos.')));
  };
  const lista = Object.entries(TRAMITES).map((par) => [par, trs.find((t) => t.tipo === par[0])]);
  const otros = trs.filter((t) => t.tipo === 'otro');
  const cuenta = (e) => lista.filter(([, t]) => estadoReal(t) === e).length + otros.filter((t) => estadoReal(t) === e).length;
  const porVencer = trs.filter((t) => t.estado === 'aprobado' && t.fecha_vencimiento && enDias(t.fecha_vencimiento) >= 0 && enDias(t.fecha_vencimiento) <= 30);
  const nuevoOtro = h('input', { placeholder: 'Nombre del trámite (ej. permiso de vecinos)' });
  pintarSi(__v, 'Permisos y licencias', est.proyecto.nombre,
    h('div', { class: 'kpis' },
      h('div', { class: 'kpi' }, h('div', { class: 't' }, 'Aprobados'), h('div', { class: 'v verde' }, String(cuenta('aprobado')))),
      h('div', { class: 'kpi' }, h('div', { class: 't' }, 'En trámite'), h('div', { class: 'v' }, String(cuenta('en_tramite')))),
      h('div', { class: 'kpi rojo' }, h('div', { class: 't' }, 'Pendientes o vencidos'), h('div', { class: 'v' }, String(cuenta('pendiente') + cuenta('vencido'))))),
    porVencer.map((t) => h('div', { class: 'al am' }, ic('alerta'), `${(TRAMITES[t.tipo] || [t.nombre])[0]} vence en ${enDias(t.fecha_vencimiento)} día(s)`)),
    lista.map(([par, t]) => tarjeta(par, t)), otros.map((t) => tarjeta(['otro', ['Otro', '']], t)),
    h('details', { class: 'per' }, h('summary', {}, h('b', { style: 'color:var(--nar)' }, '+ Otro trámite')),
      h('div', { class: 'det' }, nuevoOtro, h('button', { class: 'btn', onclick: hacer(async () => {
        if (!nuevoOtro.value.trim()) throw new Error('Escribe el nombre.');
        await q(sb.from('tramites_obra').insert({ id: uuid(), empresa_id: est.empresa.id, proyecto_id: pid, tipo: 'otro', nombre: nuevoOtro.value.trim() }));
      }) }, 'Agregar'))),
    msg);
}

// Pantallas que todavía no existen: avisan en vez de fallar.
const pantallaPronto = (titulo, texto) => async () => pintar(titulo, est.proyecto.nombre, h('div', { class: 'c' }, h('h3', {}, 'En construcción'), h('p', { class: 'mu' }, texto)));

// ───────── Compra rápida (con voz como borrador) ─────────
const compraNueva = () => ({ id: uuid(), fecha: hoy(), proveedor_nombre: '', precios_incluyen_iva: true, ya_llego: null, pago: null,
  pago_monto: '', pago_metodo: 'efectivo', caja_id: '', comprobante_tipo: '', folio: '',
  lineas: [{ descripcion: '', cantidad: '', unidad: '', precio_unitario: '', es_material: true, local_id: '' }] });

async function pantallaCompra() {
  const __v = est.vista; // si cambias de pantalla mientras carga, esta ya no se pinta
  const f = guardado.get('borrador_compra') || compraNueva();
  if (!f.caja_id && est.cajas[0]) f.caja_id = est.cajas[0].id;
  const proveedores = await q(sb.from('proveedores').select('nombre').eq('empresa_id', est.empresa.id).is('archivado_en', null).order('nombre'));
  // Sugerencias para escribir menos: lo que ya compraste antes y los materiales guardados.
  const [mats, prevs] = await Promise.all([
    q(sb.from('materiales').select('nombre,unidad').eq('empresa_id', est.empresa.id).is('archivado_en', null)).catch(() => []),
    q(sb.from('compra_lineas').select('descripcion,unidad,precio_unitario').eq('empresa_id', est.empresa.id).is('cancelado_en', null).limit(300)).catch(() => []),
  ]);
  const sugeridos = new Map();
  [...prevs.map((x) => ({ nombre: x.descripcion, unidad: x.unidad, pu: x.precio_unitario })), ...mats.map((x) => ({ nombre: x.nombre, unidad: x.unidad }))]
    .forEach((x) => { const k = sinAcentos(String(x.nombre || '')).toLowerCase().trim(); if (k && !sugeridos.has(k)) sugeridos.set(k, x); });
  const listaDescr = [...sugeridos.values()].map((x) => x.nombre).sort((a, b) => String(a).localeCompare(String(b), 'es'));
  const UNIDADES_SUG = ['bulto', 'pza', 'm', 'm2', 'm3', 'kg', 'ton', 'l', 'galón', 'cubeta', 'rollo', 'tramo', 'viaje', 'caja', 'saco', 'lote', 'servicio', 'jornal'];
  const guardar = () => guardado.set('borrador_compra', f);
  const total = () => Math.round(f.lineas.reduce((s, l) => s + n(l.cantidad) * n(l.precio_unitario), 0) * (f.precios_incluyen_iva ? 1 : 1.16) * 100) / 100;
  const caja = h('div', { style: 'display:grid;gap:12px' }), msg = h('p', { class: 'error' }), voz = h('div');
  const fotoTicket = selectorFoto('Foto del ticket'); // no se guarda en el borrador

  const opciones = (valor, lista, alElegir) => h('div', { class: 'opciones' }, lista.map(([v, t]) =>
    h('button', { type: 'button', class: valor === v ? 'on' : '', onclick: () => { alElegir(v); guardar(); dibujar(); } }, t)));
  const campo = (et, obj, k, extra = {}) => h('label', {}, et, h('input', Object.assign({ value: obj[k] ?? '', oninput: (e) => { obj[k] = e.target.value; guardar(); totalEl.replaceChildren(dinero(total())); } }, extra)));
  const totalEl = h('span', { class: 'grande' });
  // Lista desplegable con flecha (reemplaza a los grupos de botones).
  const desplegable = (et, valor, lista, alElegir, conVacio) => h('label', {}, et, h('select', { onchange: (e) => { alElegir(e.target.value); guardar(); dibujar(); } },
    conVacio ? h('option', { value: '' }, '— Elige —') : null, lista.map(([v, t]) => h('option', { value: v, selected: v === valor }, t))));
  // Campo con lista desplegable: sugiere mientras escribes, se abre con la flecha y deja escribir algo nuevo.
  const combo = (et, obj, k, lista, { placeholder, alElegir } = {}) => {
    const ul = h('div', { class: 'combo-lista', hidden: true });
    const inp = h('input', { value: obj[k] ?? '', placeholder: placeholder || '', autocomplete: 'off',
      oninput: (e) => { obj[k] = e.target.value; guardar(); totalEl.replaceChildren(dinero(total())); pintarLista(false); }, onfocus: () => pintarLista(false) });
    const pintarLista = (todas) => {
      const t = todas ? '' : sinAcentos(inp.value).toLowerCase().trim();
      const xs = lista().filter((x) => !t || sinAcentos(String(x)).toLowerCase().includes(t)).slice(0, 40);
      ul.replaceChildren(...xs.map((x) => h('button', { type: 'button', onmousedown: (e) => e.preventDefault(), onclick: () => { inp.value = x; obj[k] = x; guardar(); ul.hidden = true; if (alElegir) alElegir(x); } }, x)));
      ul.hidden = !xs.length;
    };
    const flecha = h('button', { type: 'button', class: 'combo-flecha', 'aria-label': 'Ver opciones', onclick: () => { if (!ul.hidden) ul.hidden = true; else { pintarLista(true); inp.focus({ preventScroll: true }); pintarLista(true); } } }, '▾');
    return h('label', {}, et, h('div', { class: 'combo' }, inp, flecha, ul));
  };
  if (!window.__comboCierra) { window.__comboCierra = true; document.addEventListener('click', (e) => { document.querySelectorAll('.combo-lista').forEach((u) => { if (!u.parentElement.contains(e.target)) u.hidden = true; }); }); }

  function dibujar() {
    totalEl.replaceChildren(dinero(total()));
    caja.replaceChildren(...[
      voz,
      h('div', { class: 'c' }, fotoTicket.nodo),
      h('div', { class: 'c', style: 'display:grid;gap:10px' },
        h('div', { class: 'grid2' }, campo('Fecha', f, 'fecha', { type: 'date' }),
          combo('Proveedor', f, 'proveedor_nombre', () => proveedores.map((x) => x.nombre), { placeholder: 'Elige o escribe uno nuevo' }))),
      f.lineas.map((l, i) => h('div', { class: 'c', style: 'display:grid;gap:10px' },
        h('div', { class: 'row' }, h('span', { class: 'b' }, `Renglón ${i + 1}`),
          f.lineas.length > 1 ? h('button', { type: 'button', class: 'btn o2 chico', onclick: () => { f.lineas.splice(i, 1); guardar(); dibujar(); } }, 'Quitar') : null),
        combo('Qué compraste', l, 'descripcion', () => listaDescr, { placeholder: 'Ej. Cemento gris', alElegir: (x) => {
          const sug = sugeridos.get(sinAcentos(String(x)).toLowerCase().trim());
          if (sug) { if (!l.unidad && sug.unidad) l.unidad = sug.unidad; if ((l.precio_unitario === '' || l.precio_unitario == null) && sug.pu != null) l.precio_unitario = sug.pu; guardar(); dibujar(); }
        } }),
        h('div', { class: 'grid2' }, campo('Cantidad', l, 'cantidad', { type: 'number', step: 'any', inputmode: 'decimal' }),
          combo('Unidad', l, 'unidad', () => UNIDADES_SUG, { placeholder: 'bulto, m3, pza' })),
        h('div', { class: 'grid2' }, campo('PU', l, 'precio_unitario', { type: 'number', step: 'any', inputmode: 'decimal' }),
          !est.locales.length ? h('span') : h('label', {}, 'Local', h('select', { onchange: (e) => { l.local_id = e.target.value; guardar(); } },
            h('option', { value: '' }, 'General del proyecto'), est.locales.map((x) => h('option', { value: x.id, selected: x.id === l.local_id }, x.nombre))))),
        h('label', {}, 'Concepto (para saber cuánto salió cada cosa)', h('select', { onchange: (e) => { l.concepto_id = e.target.value; guardar(); } },
          h('option', { value: '' }, 'Sin concepto'),
          Object.entries(ETAPAS).filter(([k]) => est.conceptos.some((c) => c.etapa === k)).map(([k, t]) => h('optgroup', { label: t },
            est.conceptos.filter((c) => c.etapa === k).map((c) => h('option', { value: c.id, selected: c.id === l.concepto_id }, c.nombre)))))),
        h('label', { style: 'display:flex;gap:8px;align-items:center;color:var(--texto)' },
          h('input', { type: 'checkbox', style: 'width:auto', checked: l.es_material, onchange: (e) => { l.es_material = e.target.checked; guardar(); } }),
          'Es material (entra a inventario)'))),
      h('button', { type: 'button', class: 'btn o2', onclick: () => { f.lineas.push({ descripcion: '', cantidad: '', unidad: '', precio_unitario: '', es_material: true, local_id: '' }); guardar(); dibujar(); } }, '+ Otro renglón'),
      h('div', { class: 'c', style: 'display:grid;gap:10px' },
        desplegable('Los precios…', f.precios_incluyen_iva ? 'si' : 'no', [['si', 'Ya incluyen IVA'], ['no', 'Son antes de IVA']], (v) => { f.precios_incluyen_iva = v === 'si'; totalEl.replaceChildren(dinero(total())); }),
        h('div', { class: 'row' }, h('span', { class: 'b' }, 'Total'), totalEl)),
      h('div', { class: 'c', style: 'display:grid;gap:10px' },
        desplegable('¿Ya llegó?', f.ya_llego === false ? 'no' : 'si', [['si', 'Sí, completo'], ['no', 'Todavía no']], (v) => { f.ya_llego = v === 'si'; }),
        desplegable('¿Lo pagaste?', f.pago || 'no', [['no', 'No'], ['todo', 'Todo'], ['parte', 'Una parte']], (v) => { f.pago = v; }),
        f.pago === 'parte' ? campo('¿Cuánto pagaste? (negativo = te regresaron)', f, 'pago_monto', { type: 'number', step: 'any', inputmode: 'decimal' }) : null,
        f.pago && f.pago !== 'no' ? h('div', { class: 'grid2' },
          h('label', {}, '¿De qué caja?', h('select', { onchange: (e) => { f.caja_id = e.target.value; guardar(); } },
            est.cajas.map((c) => h('option', { value: c.id, selected: c.id === f.caja_id }, c.nombre)))),
          h('label', {}, 'Forma', h('select', { onchange: (e) => { f.pago_metodo = e.target.value; guardar(); } },
            [['efectivo', 'Efectivo'], ['transferencia', 'Transferencia'], ['tarjeta', 'Tarjeta'], ['cheque', 'Cheque'], ['otro', 'Otro']]
              .map(([v, t]) => h('option', { value: v, selected: v === f.pago_metodo }, t))))) : null,
        desplegable('Comprobante', f.comprobante_tipo || '', [['', 'Ninguno'], ['ticket', 'Ticket'], ['factura_cfdi', 'Factura'], ['nota', 'Nota']], (v) => { f.comprobante_tipo = v; }),
        f.comprobante_tipo ? campo('Folio', f, 'folio') : null,
        null),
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
    if (f.ya_llego === null) f.ya_llego = true; // si no lo eliges: llegó completo
    if (!f.pago) f.pago = 'no';                // si no lo eliges: queda por pagar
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
          precio_unitario: Number(l.precio_unitario), es_material: l.es_material, local_id: l.local_id || null, concepto_id: l.concepto_id || null })),
      } }));
      guardado.quitar('borrador_compra');
      if (fotoTicket.archivo()) {
        try { await subirFoto(fotoTicket.archivo(), 'ticket', null, f.folio ? 'Folio ' + f.folio : null, f.id); }
        catch (e) { avisar('Compra guardada, pero la foto no se subió: ' + mensaje(e)); ir('inicio'); return; }
      }
      avisar('Compra guardada'); ir('inicio');
    } catch (e) { msg.textContent = mensaje(e); ev.target.disabled = false; }
  }

  // Voz: llena el borrador. Nunca guarda.
  const Rec = window.SpeechRecognition || window.webkitSpeechRecognition;
  if (Rec) {
    const boton = h('button', { type: 'button', class: 'micbtn', title: 'Dictar compra' }, ic('mic')), ayuda = h('div', { class: 'mu' }, 'Dicta: “10 bultos de cemento a 250 en Ferretería Centro, pagué mil en efectivo, ya llegó”');
    boton.onclick = () => {
      const r = new Rec(); r.lang = 'es-MX'; r.interimResults = false; boton.classList.add('oyendo');
      r.onresult = (e) => aplicarTexto(e.results[0][0].transcript);
      r.onerror = () => { voz.replaceChildren(); avisar('No te escuché. Intenta otra vez.'); };
      r.onend = () => boton.classList.remove('oyendo');
      voz.replaceChildren(h('div', { class: 'aviso' }, 'Escuchando… ', ayuda));
      r.start();
    };
    if (est.dictar) { est.dictar = false; setTimeout(() => boton.click(), 50); }
  } else if (est.dictar) { est.dictar = false; avisar('Este navegador no permite dictar. Usa Chrome.'); }
  function aplicarTexto(texto) {
        const b = leerDictado(texto);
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
  }
  if (est.dictadoPendiente) { const t = est.dictadoPendiente; est.dictadoPendiente = null; setTimeout(() => aplicarTexto(t), 30); }
  pintarSi(__v, 'Compra / ticket', est.proyecto.nombre, caja);
  dibujar();
}

// ───────── Materiales ─────────
async function pantallaMateriales() {
  const __v = est.vista; // si cambias de pantalla mientras carga, esta ya no se pinta
  const [ex, mats, comprasV, provsV] = await Promise.all([
    q(sb.from('v_existencias').select('*').eq('proyecto_id', est.proyecto.id)),
    q(sb.from('materiales').select('id,nombre,unidad').eq('empresa_id', est.empresa.id)),
    q(sb.from('v_compras_resumen').select('compra_id,fecha,proveedor_id,comprometido,pagado,estado').eq('proyecto_id', est.proyecto.id).neq('estado', 'cancelada').order('fecha', { ascending: false }).limit(30)).catch(() => []),
    q(sb.from('proveedores').select('id,nombre').eq('empresa_id', est.empresa.id)).catch(() => []),
  ]);
  const lineasV = comprasV.length ? await q(sb.from('compra_lineas').select('compra_id,descripcion').in('compra_id', comprasV.map((c) => c.compra_id)).is('cancelado_en', null)).catch(() => []) : [];
  const provN = Object.fromEntries(provsV.map((p) => [p.id, p.nombre])), msgC = h('p', { class: 'error' });
  const anular = (c) => async (ev) => {
    const motivo = (window.prompt('¿Por qué la anulas? (se queda guardado el motivo)', 'Prueba') || '').trim();
    if (!motivo) return;
    ev.target.disabled = true; msgC.textContent = '';
    try {
      // Primero cancela sus pagos y recepciones (con el mismo motivo); luego la compra.
      const ahora = new Date().toISOString(), marca = { cancelado_en: ahora, motivo_cancelacion: motivo };
      const pagosC = await q(sb.from('pagos').select('id').eq('compra_id', c.compra_id).is('cancelado_en', null));
      for (const p of pagosC) await q(sb.from('pagos').update(marca).eq('id', p.id));
      const lns = await q(sb.from('compra_lineas').select('id').eq('compra_id', c.compra_id));
      const recs = lns.length ? await q(sb.from('recepciones').select('id').in('compra_linea_id', lns.map((l) => l.id)).is('cancelado_en', null)) : [];
      for (const r of recs) await q(sb.from('recepciones').update(marca).eq('id', r.id));
      await q(sb.from('compras').update({ estado: 'cancelada', motivo_cancelacion: motivo }).eq('id', c.compra_id));
      avisar('Compra anulada'); await cargarContexto(); pantallaMateriales();
    } catch (e) { msgC.textContent = mensaje(e); ev.target.disabled = false; }
  };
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
      est.locales.length ? h('label', {}, 'Pasar a', destino) : null,
      !est.locales.length ? null : h('button', { class: 'btn o2', onclick: hacer((c) => q(sb.rpc('registrar_traspaso', { p_proyecto: est.proyecto.id, p_material: r.material_id,
        p_de: r.local_id, p_a: destino.value || null, p_cantidad: c, p_motivo: null }))) }, 'Pasar a otro local'),
      msg));
    detalle.scrollIntoView({ behavior: 'smooth' });
  }
  pintarSi(__v, 'Materiales', est.proyecto.nombre,
    h('div', { class: 'c' }, h('h3', {}, 'Compras registradas'),
      comprasV.length ? comprasV.map((c) => h('div', { class: 'mov' },
        h('span', {}, (lineasV.filter((l) => l.compra_id === c.compra_id).map((l) => l.descripcion).join(', ') || 'Compra'), h('div', { class: 'mu' }, fechaCorta(c.fecha) + ' · ' + (provN[c.proveedor_id] || 'Sin proveedor') + ' · ' + fmt(c.comprometido))),
        h('button', { class: 'btn o2 chico', onclick: anular(c) }, 'Anular')))
        : h('p', { class: 'mu' }, 'No hay compras.'), msgC),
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
  const __v = est.vista; // si cambias de pantalla mientras carga, esta ya no se pinta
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
  pintarSi(__v, 'Cajas', est.empresa.nombre,
    h('div', { class: 'c' }, saldos.map((c) => h('div', { class: 'row', style: 'padding:6px 0' },
      h('span', {}, c.nombre, h('div', { class: 'mu' }, c.tipo === 'chica' ? 'Por comprobar' : c.tipo === 'banco' ? 'Banco' : 'Caja grande')), dinero(c.saldo, 'b'))),
      null),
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

// ───────── Proyectos ─────────
async function pantallaProyectos() {
  const __v = est.vista; // si cambias de pantalla mientras carga, esta ya no se pinta
  const proys = await q(sb.from('proyectos').select('*').eq('empresa_id', est.empresa.id).is('archivado_en', null).order('creado_en'));
  const msg = h('p', { class: 'error' });
  const hacer = (fn) => async (ev) => {
    msg.textContent = ''; ev.target.disabled = true;
    try { await fn(); avisar('Guardado'); await cargarContexto(); pantallaProyectos(); } catch (e) { msg.textContent = mensaje(e); ev.target.disabled = false; }
  };
  const nombre = h('input', { placeholder: 'Ej. Plaza Cerro del Tesoro' }), ubic = h('input', { placeholder: 'Ubicación (opcional)' }),
    m2n = h('input', { type: 'number', step: 'any', inputmode: 'decimal', placeholder: 'm² de construcción' });
  pintarSi(__v, selectorProyectos('Proyectos'), est.empresa.nombre,
    proys.filter((p) => p.id === est.proyecto.id).map((p) => {
      const dirP = campoDireccion(p.ubicacion, p.latitud, p.longitud);
      const venta = h('input', { type: 'number', step: 'any', inputmode: 'decimal', value: p.precio_venta ?? '', placeholder: 'Precio de venta o contrato $' });
      const nom = vaciarAlTocar(h('input', { value: p.nombre, placeholder: p.nombre })), m2 = h('input', { type: 'number', step: 'any', inputmode: 'decimal', value: p.m2_construccion ?? '', placeholder: 'm² de construcción' });
      return h('div', { class: 'c', style: 'display:grid;gap:8px' },
        h('div', { class: 'row' }, h('span', {}, h('span', { class: 'b' }, p.nombre), h('div', { class: 'mu' }, 'Editar nombre, m² y dirección de este proyecto')), h('span', { class: 'tag t1' }, 'Abierto')),
        h('div', { class: 'grid2' }, h('label', {}, 'Nombre', nom), h('label', {}, 'm² de construcción', m2)),
        h('div', { class: 'mu' }, 'Dirección'), dirP.nodo, h('label', {}, 'Precio de venta o contrato (para la utilidad)', venta),
        h('button', { class: 'btn o2 chico', onclick: hacer(async () => {
          if (!nom.value.trim()) throw new Error('Escribe el nombre.');
          await q(sb.from('proyectos').update({ nombre: nom.value.trim(), m2_construccion: n(m2.value) > 0 ? n(m2.value) : null, ubicacion: dirP.valor() || null, precio_venta: n(venta.value) > 0 ? n(venta.value) : null,
            latitud: dirP.coords() ? dirP.coords()[0] : null, longitud: dirP.coords() ? dirP.coords()[1] : null }).eq('id', p.id));
        }) }, 'Guardar cambios'),
        proys.length > 1 ? h('button', { class: 'btn o2 chico', onclick: hacer(async () => {
          if (!confirm(`¿Archivar "${p.nombre}"? No se borra nada; deja de aparecer en la lista.`)) throw new Error('Cancelado.');
          await q(sb.from('proyectos').update({ archivado_en: new Date().toISOString() }).eq('id', p.id));
          if (p.id === est.proyecto.id) guardado.quitar('proyecto');
        }) }, 'Archivar proyecto') : null);
    }),
    (() => {
      const cn = h('input', { placeholder: 'Nuevo concepto, ej. Impermeabilizante' });
      const ce = h('select', {}, Object.entries(ETAPAS).filter(([k]) => k !== 'sin_etapa').map(([k, t]) => h('option', { value: k }, t)));
      return h('div', { class: 'c', style: 'display:grid;gap:8px' }, h('h3', {}, 'Conceptos de ' + est.proyecto.nombre),
        Object.entries(ETAPAS).filter(([k]) => est.conceptos.some((c) => c.etapa === k)).map(([k, t]) =>
          h('div', { class: 'mov' }, h('b', {}, t), h('span', { class: 'mu', style: 'text-align:right' }, est.conceptos.filter((c) => c.etapa === k).map((c) => c.nombre).join(' · ')))),
        h('div', { class: 'grid2' }, cn, ce),
        h('button', { class: 'btn o2 chico', onclick: hacer(async () => {
          if (!cn.value.trim()) throw new Error('Escribe el concepto.');
          await q(sb.from('conceptos_obra').insert({ empresa_id: est.empresa.id, proyecto_id: est.proyecto.id, nombre: cn.value.trim(), etapa: ce.value, orden: 50 }));
        }) }, '+ Agregar concepto'));
    })(),
    h('button', { class: 'btn o2', onclick: () => ir('nuevoProyecto') }, '+ Nuevo proyecto'),
    msg);
}

// ───────── Dirección con ubicación: "mi ubicación actual", elegir en el mapa y ver en Google Maps ─────────
// El mapa para elegir usa OpenStreetMap (gratis, sin llave). Google Maps se abre para ver el punto.
async function cargarMapa() {
  if (window.L) return;
  await new Promise((ok, mal) => {
    const css = document.createElement('link'); css.rel = 'stylesheet'; css.href = 'https://cdnjs.cloudflare.com/ajax/libs/leaflet/1.9.4/leaflet.min.css'; document.head.append(css);
    const sc = document.createElement('script'); sc.src = 'https://cdnjs.cloudflare.com/ajax/libs/leaflet/1.9.4/leaflet.min.js';
    sc.onload = ok; sc.onerror = () => mal(new Error('No se pudo cargar el mapa. Revisa tu señal.')); document.head.append(sc);
  });
}
async function direccionDe(lat, lng) {
  try {
    const r = await fetch(`https://nominatim.openstreetmap.org/reverse?format=jsonv2&lat=${lat}&lon=${lng}&accept-language=es&zoom=18`);
    const d = await r.json();
    if (d && d.address) {
      const a = d.address, calle = [a.road, a.house_number].filter(Boolean).join(' ');
      const partes = [calle, a.neighbourhood || a.suburb, a.city || a.town || a.village, a.state, a.postcode].filter(Boolean);
      if (partes.length) return partes.join(', ');
    }
    return (d && d.display_name) || `${lat.toFixed(6)}, ${lng.toFixed(6)}`;
  } catch (e) { return `${lat.toFixed(6)}, ${lng.toFixed(6)}`; }
}
const miUbicacion = () => new Promise((ok, mal) => {
  if (!navigator.geolocation) return mal(new Error('Este celular no da la ubicación.'));
  navigator.geolocation.getCurrentPosition((pos) => ok([pos.coords.latitude, pos.coords.longitude]),
    () => mal(new Error('Permite la ubicación para esta app en tu celular.')), { enableHighAccuracy: true, timeout: 15000 });
});
function campoDireccion(valor, lat, lng) {
  let coords = lat != null && lng != null ? [n(lat), n(lng)] : null;
  const inp = h('input', { value: valor || '', placeholder: 'Calle, número, colonia, ciudad' });
  const aviso = h('div', { class: 'mu' });
  const verGoogle = h('a', { class: 'btn-discreto', target: '_blank', rel: 'noopener', hidden: !coords }, 'Ver en Google Maps');
  const marcar = async (c) => {
    coords = c; verGoogle.href = `https://www.google.com/maps/search/?api=1&query=${c[0]},${c[1]}`; verGoogle.hidden = false;
    aviso.textContent = 'Buscando la dirección…'; inp.value = await direccionDe(c[0], c[1]); aviso.textContent = '';
  };
  if (coords) verGoogle.href = `https://www.google.com/maps/search/?api=1&query=${coords[0]},${coords[1]}`;
  const abrirMapa = async () => {
    aviso.textContent = 'Abriendo mapa…';
    try { await cargarMapa(); } catch (e) { aviso.textContent = e.message; return; }
    aviso.textContent = '';
    const caja = h('div', { class: 'mapa-caja' }), pie = h('div', { class: 'mu' }, 'Toca el mapa o mueve el pin al lugar de la obra.');
    const velo = h('div', { class: 'velo' });
    let punto = coords || [20.6597, -103.3496]; // centro de Guadalajara: vista inicial si la obra no tiene ubicación
    const usar = h('button', { class: 'btn' }, 'Usar este punto'), cancelar = h('button', { class: 'btn o2' }, 'Cancelar');
    const panel = h('div', { class: 'mapa-panel', role: 'dialog', 'aria-label': 'Elegir en el mapa' }, h('b', {}, 'Elige el lugar de la obra'), caja, pie, h('div', { class: 'grid2' }, cancelar, usar));
    document.body.append(velo, panel);
    const L = window.L, mapa = L.map(caja).setView(punto, coords ? 17 : 5);
    L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', { maxZoom: 19, attribution: '© OpenStreetMap' }).addTo(mapa);
    const pin = L.marker(punto, { draggable: true }).addTo(mapa);
    pin.on('dragend', () => { const ll = pin.getLatLng(); punto = [ll.lat, ll.lng]; });
    mapa.on('click', (e) => { punto = [e.latlng.lat, e.latlng.lng]; pin.setLatLng(e.latlng); });
    if (!coords) miUbicacion().then((c) => { punto = c; pin.setLatLng(c); mapa.setView(c, 17); }).catch(() => {});
    const cerrar = () => { mapa.remove(); panel.remove(); velo.remove(); };
    cancelar.onclick = cerrar; velo.onclick = cerrar;
    usar.onclick = async () => { cerrar(); await marcar(punto); };
  };
  const nodo = h('div', { style: 'display:grid;gap:6px' }, inp,
    h('div', { class: 'grid2' },
      h('button', { type: 'button', class: 'btn o2 chico', onclick: async () => { aviso.textContent = 'Buscando tu ubicación…'; try { await marcar(await miUbicacion()); } catch (e) { aviso.textContent = e.message; } } }, '📍 Mi ubicación actual'),
      h('button', { type: 'button', class: 'btn o2 chico', onclick: abrirMapa }, '🗺 Elegir en el mapa')),
    verGoogle, aviso);
  return { nodo, valor: () => inp.value.trim(), coords: () => coords };
}

// ───────── Nuevo proyecto (solo el alta: nombre, m², dirección) ─────────
async function pantallaNuevoProyecto() {
  const __v = est.vista; // si cambias de pantalla mientras carga, esta ya no se pinta
  const msg = h('p', { class: 'error' });
  const dir = campoDireccion('');
  const nombre = h('input', { placeholder: 'Ej. Casa Juárez, Locales Centro' }),
    m2n = h('input', { type: 'number', step: 'any', inputmode: 'decimal', placeholder: 'm² de construcción (opcional)' });
  const ventaN = h('input', { type: 'number', step: 'any', inputmode: 'decimal', placeholder: 'Precio de venta o contrato $ (opcional)' });
  const tipo = h('select', {}, ['Casa habitación', 'Locales comerciales', 'Departamentos', 'Remodelación', 'Bodega o nave', 'Oficinas', 'Otro'].map((t) => h('option', { value: t }, t)));
  pintarSi(__v, 'Nuevo proyecto', est.empresa.nombre,
    h('div', { class: 'c', style: 'display:grid;gap:10px' },
      h('label', {}, 'Nombre del proyecto u obra', nombre), h('div', { class: 'b', style: 'font-weight:400;color:var(--mu);font-size:14px' }, 'Dirección'), dir.nodo, h('label', {}, 'Tipo de obra', tipo), h('label', {}, 'm² de construcción', m2n), h('label', {}, 'Precio de venta o contrato', ventaN),
      h('button', { class: 'btn', onclick: async (ev) => {
        msg.textContent = '';
        if (!nombre.value.trim()) { msg.textContent = 'Escribe el nombre del proyecto.'; return; }
        ev.target.disabled = true;
        try {
          const id = uuid();
          await q(sb.from('proyectos').insert({ id, empresa_id: est.empresa.id, nombre: nombre.value.trim(), ubicacion: dir.valor() || null, latitud: dir.coords() ? dir.coords()[0] : null, longitud: dir.coords() ? dir.coords()[1] : null, tipo_obra: tipo.value, precio_venta: n(ventaN.value) > 0 ? n(ventaN.value) : null, m2_construccion: n(m2n.value) > 0 ? n(m2n.value) : null }));
          guardado.set('proyecto', id); avisar('Proyecto creado: agrega o cambia sus conceptos');
          await cargarContexto(); ir('proyectos');
        } catch (e) { msg.textContent = mensaje(e); ev.target.disabled = false; }
      } }, 'Guardar proyecto'), msg));
  setTimeout(() => nombre.focus(), 50);
}

const PANTALLAS = { utilidad: pantallaUtilidad, nuevoProyecto: pantallaNuevoProyecto, proyectos: pantallaProyectos, inicio: pantallaInicio, compra: pantallaCompra, materiales: pantallaMateriales, cajas: pantallaCajas,
  corte: pantallaCorte, pagos: pantallaPagos, tareas: pantallaTareas, planos: pantallaPlanos, reporte: pantallaReporte, calendario: pantallaCalendario, permisos: () => { est.discInicial = 'permiso'; return pantallaPlanos(); }, tramites: pantallaTramites,
  avance: pantallaAvance,
  generadores: pantallaGeneradores };

// Primera vez: entra directo con un proyecto de prueba (se cambia o archiva después en Proyectos).
async function crearPrueba() {
  let empresaId = est.empresa && est.empresa.id;
  if (!empresaId) { empresaId = uuid(); await q(sb.from('empresas').insert({ id: empresaId, nombre: 'Mi empresa' })); }
  const proyectoId = uuid();
  await q(sb.from('proyectos').insert({ id: proyectoId, empresa_id: empresaId, nombre: 'Proyecto de prueba' }));
  const cajas = await q(sb.from('cajas').select('id').eq('empresa_id', empresaId).limit(1));
  if (!cajas.length) await q(sb.from('cajas').insert({ empresa_id: empresaId, nombre: 'Caja grande', tipo: 'grande' }));
  guardado.set('empresa', empresaId); guardado.set('proyecto', proyectoId);
}

async function arrancar() {
  try {
    const { data } = await sb.auth.getSession();
    if (!data.session) return pantallaEntrar();
    if (!(await cargarContexto())) { await crearPrueba(); if (!(await cargarContexto())) return pantallaArranque(); }
    const v = guardado.get('volverA'); guardado.quitar('volverA');
    if (v && v.vista && PANTALLAS[v.vista] && Date.now() - v.t < 120000) { est.tabPagos = v.tab || est.tabPagos; est.vista = v.vista; }
    ir(est.vista || 'inicio');
  } catch (e) { pintar('Control de Obra', '', h('p', { class: 'error' }, mensaje(e)), h('button', { class: 'btn o2', onclick: arrancar }, 'Reintentar')); }
}
sb.auth.onAuthStateChange((ev) => { if (ev === 'SIGNED_IN' && !est.empresa) arrancar(); if (ev === 'SIGNED_OUT') pantallaEntrar(); });
arrancar();
if ('serviceWorker' in navigator) {
  const habia = !!navigator.serviceWorker.controller;
  navigator.serviceWorker.addEventListener('controllerchange', () => { if (habia && !window.__recargando) { window.__recargando = true; recordarPantalla(); location.reload(); } });
  navigator.serviceWorker.register('sw.js').then((r) => r.update()).catch(() => {});
}
