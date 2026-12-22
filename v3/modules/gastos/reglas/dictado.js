// Entiende lo que se dicta o se escribe de corrido y lo separa en capturas para revisar. Nunca guarda solo.
// «cemento 1250 en estructura, Tomás 500 y medio día de Quique» → un gasto, una raya y una asistencia.
// Lo que no entiende lo regresa como «duda», con sus palabras, para que nada se pierda.
import { centavos } from '../../../core/formato.js';
import { plano, conCifras, montos, MESES } from './numeros.js';

// Parecido por sonido: Kike = Quique, Beto = Veto.
const sonido = (t) => plano(t).replace(/ll/g, 'l').replace(/qu/g, 'c').replace(/k/g, 'c').replace(/z/g, 's').replace(/v/g, 'b').replace(/h/g, '').replace(/y/g, 'i').replace(/(.)\1+/g, '$1');
const mayus = (t) => t && t[0].toUpperCase() + t.slice(1);
const VACIAS = new Set(['de', 'del', 'la', 'el', 'los', 'las', 'y', 'en', 'para', 'con', 'por', 'a', 'al', 'un', 'una', 'su', 'e', 'o', 'que', 'les', 'todo']);
const claves = (t) => plano(t).replace(/[^a-z0-9\s]/g, ' ').split(/\s+/).filter((x) => x.length > 2 && !VACIAS.has(x));
const palabras = (t) => [...t.matchAll(/[a-z0-9]+/g)].map((m) => ({ s: sonido(m[0]), i: m.index, f: m.index + m[0].length }));

// La opción cuyo nombre aparece más completo en el texto, y qué palabras la nombraron.
function reconocer(t, opciones, nombre, { ignora = new Set(), minimo = 0.5 } = {}) {
  const dichas = palabras(t); let mejor = null;
  for (const o of opciones) {
    const ks = claves(nombre(o)).filter((x) => !ignora.has(x)).slice(0, 4).map(sonido); if (!ks.length) continue;
    const son = ks.map((k) => dichas.find((d) => d.s === k)).filter(Boolean);
    if (son.length && son.length / Math.min(ks.length, 2) >= minimo && (!mejor || son.length > mejor.son.length || son.length === mejor.son.length && ks.length < mejor.de)) mejor = { o, son, de: ks.length };
  }
  return mejor && { ...mejor, i: Math.min(...mejor.son.map((x) => x.i)), f: Math.max(...mejor.son.map((x) => x.f)) };
}
const sinPalabras = (t, son) => [...son].sort((a, b) => b.i - a.i).reduce((s, x) => s.slice(0, x.i) + ' '.repeat(x.f - x.i) + s.slice(x.f), t);

const DIAS = ['domingo', 'lunes', 'martes', 'miercoles', 'jueves', 'viernes', 'sabado'], EL = '\\b(?:(?:del|el)\\s+)?';
const iso = (d) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
function buscarFecha(t, hoy) {
  const base = new Date(hoy + 'T12:00:00'), atras = (n) => { const d = new Date(base); d.setDate(d.getDate() - n); return iso(d); };
  let m = t.match(new RegExp(EL + '(antier|anteayer|ayer|hoy)\\b')); if (m) return { m, fecha: atras({ hoy: 0, ayer: 1 }[m[1]] ?? 2) };
  m = t.match(new RegExp(EL + `(?:dia\\s+)?(\\d{1,2})\\s+de\\s+(${MESES.join('|')})\\b`));
  if (m) { const d = new Date(base.getFullYear(), MESES.indexOf(m[2]), Number(m[1]), 12); if (d > base) d.setFullYear(d.getFullYear() - 1); return { m, fecha: iso(d) }; }
  m = t.match(new RegExp(EL + `(?:dia\\s+)?(${DIAS.join('|')})(?:\\s+pasado)?\\b`)); if (m) return { m, fecha: atras((base.getDay() - DIAS.indexOf(m[1]) + 7) % 7) };
  return null;
}

const COMERCIOS = new Set(['ferreteria', 'ferremateriales', 'materiales', 'ferre', 'distribuidora', 'electrica', 'pinturas', 'grupo', 'casa', 'zapopan', 'guadalajara', 'suc', 'gdl', 'camino', 'santa', 'sur', 'jardin', 'nota', 'san']); // no bastan para reconocer una tienda
const MULETILLAS = /^\s*(?:(?:a\s+ver|ok(?:ay)?|bueno|oye|mira|este|pues|entonces|ahorita|no|si|ya|tambien|gracias)\b[\s,.]*)+/;
const VERBOS = /^\s*(?:(?:y|e|tambien|ademas|luego|despues|mas|otros?|otra|gastos?|apunte|son|fueron)\b[\s:]*|(?:les?\s+|se\s+|me\s+)?(?:compre|compramos|gaste|gastamos|gasto|pague|pagamos|pagale|paga|pago|agrega(?:le|me|r)?|suma(?:le|me)?|pon(?:le|me)?|registra(?:me)?|anota(?:me)?|apunta(?:me)?|mete(?:le)?|di|dio|dimos|dale|deje|dejamos|cargale|carga)\b\s*|(?:un|una|unos|unas)\s+)/;
const RELLENO = /\b(?:pesos|varos|mxn|en\s+total|cada\s+un[oa]|c\/u|por\s+favor|de\s+raya|raya|de\s+la\s+semana|semana)\b/g;
const NEUTRAS = new Set(['raya', 'pago', 'pagos', 'semana', 'dia', 'dias', 'mano', 'obra', 'trabajo', 'sueldo', 'quincena', 'anticipo', 'adelanto', 'abono', 'finiquito', 'liquidacion', 'liquide', 'mas', 'favor', 'total', 'maestro', 'extra', 'extras', 'dio']);
const CREDITO = /\b(?:y\s+)?(?:a\s+credito|fiad[oa]|(?:lo\s+|la\s+|los\s+)?deb[oe]|(?:todavia\s+)?no\s+(?:lo\s+|la\s+|los\s+|las\s+)?(?:he\s+|e\s+)?pag(?:ue|ado))\b/;
const TERMINADO = /\b(?:terminad[oa]|acabad[oa]|list[oa]|terminamos|acabamos|ya\s+quedo)\b/, ASISTIO = /\b(?:medio|dia|vino|vinieron|falto|faltaron|trabaj[oa]\w*|asisti\w+|jornada)\b/;

function limpiar(o) {
  let g = o;
  for (let k = 0; k < 4; k++) { const v = plano(g).match(VERBOS); if (!v || !/[a-z]{3,}/.test(plano(g).slice(v[0].length))) break; g = g.slice(v[0].length); }
  for (const r of [...plano(g).matchAll(RELLENO)].reverse()) g = g.slice(0, r.index) + ' ' + g.slice(r.index + r[0].length);
  g = g.replace(/\s+/g, ' ').trim();
  for (let antes = null; antes !== g;) { antes = g; g = g.replace(/^[\s,.:;-]+|[\s,.:;-]+$/g, '').replace(/^(?:m[aá]s\s+)?(?:del?|en|por|para|a|con)\s+(?:(?:la|el|los|las)\s+)?/i, '').replace(/\s+(?:del?|en|por|para|a|con|y|m[aá]s|la|el)$/i, ''); }
  return mayus(g);
}

// c: { partidas [{id, nombre}], personas [{id, nombre, sueldo}], tratos [{personaId, destajo, cerrado}], proveedores [nombre], cajas [{id, nombre}], hoy, sugerir(texto) → conceptoId }
export function entender(original, c) {
  const texto = conCifras(String(original || '').replace(/[“”]/g, '"').replace(/medio\s*d[ií]a/gi, 'medio día').replace(/(?:\bdel?\s+)?(?:\bel\s+)?\bd[ií]a\s+de\s+(hoy|ayer|antier)\b/gi, '$1').trim()), items = [];
  let general = null; // una fecha dicha al principio vale para todo lo que sigue
  for (const parte of texto ? trozos(texto, c) : []) {
    let o = parte.slice((plano(parte).match(MULETILLAS) || [''])[0].length), t = plano(o); if (!/[a-z0-9]/.test(t)) continue;
    const quitar = (i, f) => { o = o.slice(0, i) + ' ' + o.slice(f); t = t.slice(0, i) + ' ' + t.slice(f); }, dichas = o.trim();
    const it = { tipo: 'gasto', monto: null, texto: '', conceptoId: null, persona: null, fecha: null, proveedor: null, pagado: true, metodo: null, cajaId: null }, duda = () => items.push({ ...it, tipo: 'duda', texto: mayus(dichas) });
    const fecha = buscarFecha(t, c.hoy); if (fecha) { it.fecha = fecha.fecha; if (!items.length) general = fecha.fecha; quitar(fecha.m.index, fecha.m.index + fecha.m[0].length); }
    let m = t.match(/\b(?:pagad[oa]\s+)?(?:con|por|en)\s+(tarjeta|transferencia|efectivo)\b/); if (m) { it.metodo = m[1]; quitar(m.index, m.index + m[0].length); }
    m = t.match(CREDITO); if (m) { it.pagado = false; quitar(m.index, m.index + m[0].length); }
    const caja = reconocer(t, c.cajas || [], (x) => x.nombre, { minimo: 1 }); if (caja) { const a = t.slice(0, caja.i).match(/\b(?:de|con|desde)\s+(?:la\s+)?$/); if (a) { it.cajaId = caja.o.id; quitar(a.index, caja.f); } }

    const { dinero, cantidades } = montos(t), partida = reconocer(t, c.partidas, (x) => x.nombre), quien = reconocer(t, c.personas, (x) => x.nombre);
    // Avance: «avance de estructura 40 por ciento», «estructura al 40», «ya quedó la estructura»
    const av = t.match(/(\d{1,3})\s*%/) || /\bavance\b/.test(t) && t.match(/(\d{1,3})\b/) || t.match(/\bal\s+(\d{1,3})\s*$/), acabo = !dinero.length && TERMINADO.test(plano(parte));
    if (partida && (acabo || av && Number(av[1]) <= 100)) { items.push({ ...it, tipo: 'avance', conceptoId: partida.o.id, texto: partida.o.nombre, avance: av ? Number(av[1]) : 100 }); continue; }

    if (!dinero.length) {
      if (/\b(?:[2-9]|\d{2})\s+(?:medios\s+)?dias\b/.test(t)) { duda(); continue; } // varios días: no dice cuáles
      const anterior = items[items.length - 1];
      if (ASISTIO.test(t) || quien && anterior && anterior.tipo === 'asistencia') { const a = asistencia(t, c, it, anterior); if (a.length) items.push(...a); else duda(); continue; }
      if (partida && items.length && !claves(sinPalabras(t, partida.son)).length) { for (const x of items) if (!x.dicha && x.persona === null || x.tipo !== 'asistencia' && !x.dicha) x.conceptoId = partida.o.id; continue; } // «todo para estructura»
      if (quien || claves(t).length > 4 || /\bno\s+(?:se|hubo|fue|hay)\b/.test(plano(parte))) { duda(); continue; }
    }
    if (/\bprest(?:amo|e|ado)\b/.test(t)) { duda(); continue; } // un préstamo no es un gasto de la obra

    // Monto: «5 bultos a 250» = 5 × 250; si no, el que trae $ o pesos, o el último.
    const x = dinero.find((d) => d.peso) || dinero[dinero.length - 1];
    if (x) {
      const cuantos = cantidades.find((q) => !q.medida), unitario = /\ba\s*\$?\s*$/.test(t.slice(0, x.i)) || /^\s*(?:pesos\s+)?(?:cada\s+un[oa]|c\/u)/.test(t.slice(x.f)), por = cuantos && unitario;
      it.monto = centavos(por ? cuantos.v * x.v : x.v);
      const antes = t.slice(0, x.i).match(por ? /\s*(?:\b(?:a|por|de)\s*)?$/ : /\s*(?:\b(?:de|por|en|a|son|fueron)\s*)?$/); quitar(antes.index, x.f);
    }
    // Partida: dicha con «en/para» o al final. Si solo aparece la palabra, queda como pista.
    const p = reconocer(t, c.partidas, (z) => z.nombre);
    if (p) {
      const prep = t.slice(0, p.i).match(/\b(?:en|para|a)\s+(?:la\s+|el\s+|los\s+|las\s+)?$/), desde = prep ? prep.index : p.i;
      if (prep || !/[a-z0-9]/.test(t.slice(p.f).replace(RELLENO, ''))) { it.conceptoId = p.o.id; it.dicha = true; if (/[a-z]{3,}/.test((t.slice(0, desde) + ' ' + t.slice(p.f)).replace(RELLENO, ' ').replace(VERBOS, ' '))) quitar(desde, p.f); }
    }
    const q = reconocer(t, c.personas, (z) => z.nombre);
    if (q && x) {
      const resto = sinPalabras(t, q.son), paga = /\b(?:anticipo|adelant\w*|abon\w*|finiquit\w*|liquid\w*|raya|sueldo|mano\s+de\s+obra)\b/.test(t), extra = /\bextras?\b/.test(t);
      const sobra = claves(resto.replace(RELLENO, ' ').replace(VERBOS, ' ')).filter((w) => !NEUTRAS.has(w) && !/^\d+$/.test(w) && !VERBOS.test(w + ' '));
      if (reconocer(resto, c.personas, (z) => z.nombre)) { duda(); continue; } // dos personas y un solo monto: no se sabe cuánto a quién
      if (paga || extra || !sobra.length) {
        const trato = c.tratos.find((k) => k.personaId === q.o.id && k.destajo && !k.cerrado);
        items.push({ ...it, persona: { id: q.o.id, nombre: q.o.nombre }, texto: q.o.nombre, notas: extra ? 'Extra' : sobra.length ? mayus(sobra.join(' ')) : null,
          tipo: extra ? 'raya' : /finiquit|liquid/.test(t) ? 'finiquito' : /anticipo|adelant/.test(t) ? 'anticipo' : q.o.sueldo != null ? 'raya' : trato ? 'abono' : 'anticipo' });
        continue;
      }
    }
    // Anticipo a alguien que todavía no está en la lista: «anticipo 1500 a don Beto».
    const nueva = x && t.match(/\b(anticipo|adelanto|finiquito)\s+(?:para\s+|al?\s+|del?\s+)?(?:el\s+|la\s+)?([a-z][a-z\s]{2,})/);
    if (nueva) { const i0 = t.indexOf(nueva[2], nueva.index), nombre = mayus(o.slice(i0, i0 + nueva[2].length).replace(/\s+/g, ' ').trim()); items.push({ ...it, tipo: nueva[1] === 'finiquito' ? 'finiquito' : 'anticipo', persona: { id: null, nombre }, texto: nombre }); continue; }

    const tienda = reconocer(t, c.proveedores, (z) => z, { ignora: COMERCIOS }), prep = tienda && t.slice(0, tienda.i).match(/\b(en|con|de|al?)\s+(?:la\s+|el\s+)?$/);
    if (tienda && (tienda.son.length >= Math.min(tienda.de, 2) || prep && prep[1] === 'en')) { // media tienda solo vale si se dijo «en …»
      const desde = prep ? prep.index : tienda.i;
      it.proveedor = tienda.o; if (/[a-z]{3,}/.test((t.slice(0, desde) + ' ' + t.slice(tienda.f)).replace(RELLENO, ' ').replace(VERBOS, ' '))) quitar(desde, tienda.f);
    }
    it.texto = limpiar(o); if (!it.texto && !it.monto) continue;
    it.conceptoId ||= (c.sugerir && c.sugerir(it.texto)) || (partida && partida.o.id) || null;
    items.push(it);
  }
  return items.map(({ dicha, ...x }) => ({ ...x, fecha: x.fecha || general || c.hoy }));
}

// Separa por comas, puntos y saltos; si un trozo trae varios montos, uno por monto; y la asistencia aparte del dinero.
function trozos(texto, c) {
  const sal = [];
  for (const linea of texto.split(/\s*(?:[;\n]+|,(?!\d{3}\b)|\.(?!\d)(?=\s|$)|\s\+\s)\s*/)) {
    let parte = linea.trim(); if (!parte) continue;
    const y = plano(parte).search(/\s+y\s+/), izq = y > 0 ? plano(parte).slice(0, y) : '';
    if (izq && ASISTIO.test(izq) && !montos(izq).dinero.length && montos(plano(parte)).dinero.length && reconocer(izq, c.personas, (x) => x.nombre)) { sal.push(parte.slice(0, y)); parte = parte.slice(y).trim(); }
    const t = plano(parte), d = montos(t).dinero, cortes = [];
    // «100 de arena y 200 de grava» se corta antes de cada monto; «arena 100 y grava 200», después.
    const primero = d.length > 1 && !/[a-z]{3,}/.test(t.slice(0, d[0].i).replace(MULETILLAS, '').replace(VERBOS, ' ').replace(VERBOS, ' '));
    for (let k = 1; k < d.length; k++) {
      if (primero) { const m = t.slice(0, d[k].i).match(/\s+(?:y|mas|otros?)\s*$/); cortes.push(m ? m.index : d[k].i); }
      else cortes.push(d[k - 1].f + t.slice(d[k - 1].f).match(/^\s*(?:pesos|varos)?(?:\s+(?:en|para)\s+(?:la\s+|el\s+|los\s+|las\s+)?[a-z]+)?/)[0].length);
    }
    let i = 0; for (const f of [...cortes, parte.length]) { if (f > i) sal.push(parte.slice(i, f).trim()); i = f; }
  }
  return sal.filter(Boolean);
}

// «día de Tomás y medio de Quique», «faltó Tomás», «Tomás y Quique vinieron».
function asistencia(t, c, it, anterior) {
  const sal = [], valorDe = (x) => /\b(?:falto|faltaron|no\s+vino|no\s+vinieron|no\s+trabaj\w+)\b/.test(x) ? 0 : /\bmedio\b/.test(x) ? 0.5 : /\b(?:dia|completo|vino|vinieron|trabajo|trabajaron)\b/.test(x) ? 1 : null;
  const partes = t.split(/\s+y\s+|\s+e\s+|\s*,\s*/); let valor = anterior && anterior.tipo === 'asistencia' && valorDe(t) == null ? anterior.valor : null;
  for (const [k, parte] of partes.entries()) {
    const q = reconocer(parte, c.personas, (x) => x.nombre); valor = valorDe(parte) ?? valor ?? partes.slice(k).map(valorDe).find((x) => x != null) ?? 1;
    if (q) sal.push({ ...it, tipo: 'asistencia', persona: { id: q.o.id, nombre: q.o.nombre }, texto: q.o.nombre, valor });
  }
  return sal;
}
