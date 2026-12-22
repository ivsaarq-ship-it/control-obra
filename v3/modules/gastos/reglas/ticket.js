// Lee un ticket con el texto que sacó el lector de fotos: total, fecha, folio y tienda. Solo sugiere; nada se guarda sin revisar.
import { centavos } from '../../../core/formato.js';
import { plano, MESES } from './numeros.js';
const MES3 = MESES.map((m) => m.slice(0, 3));
const dinero = (t) => [...t.matchAll(/\$?\s*(\d{1,3}(?:[,\s]\d{3})+|\d+)[.,](\d{2})\b/g)].map((m) => ({ v: centavos(Number(m[1].replace(/[,\s]/g, '') + '.' + m[2])), i: m.index }));
const iso = (a, m, d) => `${a}-${String(m).padStart(2, '0')}-${String(d).padStart(2, '0')}`;

export function leerTicket(texto, { proveedores = [], hoy } = {}) {
  const lineas = String(texto || '').split(/\n+/).map((x) => x.trim()).filter(Boolean), r = { total: null, fecha: null, folio: null, proveedor: null };
  // Total: el renglón que dice TOTAL (no subtotal); si no hay, el monto más grande.
  const conTotal = lineas.map((l, k) => ({ l, k, p: plano(l) })).filter((x) => /\b(total|importe|a\s+pagar|neto)\b/.test(x.p) && !/sub\s*-?\s*total|descuento|ahorro|articulos|piezas/.test(x.p));
  for (const x of [...conTotal].reverse()) { const propio = dinero(x.l), m = propio.length ? propio : x.k + 1 < lineas.length && !/cambio|efectivo|recibido/.test(plano(lineas[x.k + 1])) ? dinero(lineas[x.k + 1]) : []; if (m.length) { r.total = Math.max(...m.map((y) => y.v)); break; } }
  if (r.total == null) { const todos = lineas.flatMap((l) => (/cambio|efectivo|pago|tarjeta|recibido/.test(plano(l)) ? [] : dinero(l))).map((y) => y.v); if (todos.length) r.total = Math.max(...todos); }
  // Fecha: 18/12/2026, 18-12-26, 2026-12-18 o 18 DIC 2026. No se aceptan fechas futuras.
  const todo = plano(lineas.join(' '));
  for (const m of todo.matchAll(/\b(\d{1,2})[/.-](\d{1,2})[/.-](\d{2,4})\b|\b(20\d\d)[/.-](\d{1,2})[/.-](\d{1,2})\b|\b(\d{1,2})[\s/.-]*(ene|feb|mar|abr|may|jun|jul|ago|sep|oct|nov|dic)[a-z]*[\s/.-]*(\d{2,4})\b/g)) {
    let [a, mes, d] = m[4] ? [+m[4], +m[5], +m[6]] : m[7] ? [+m[9], MES3.indexOf(m[8]) + 1, +m[7]] : [+m[3], +m[2], +m[1]];
    if (a < 100) a += 2000;
    if (mes >= 1 && mes <= 12 && d >= 1 && d <= 31 && a >= 2020 && (!hoy || iso(a, mes, d) <= hoy)) { r.fecha = iso(a, mes, d); break; }
  }
  // Folio: «FOLIO», «TICKET», «NOTA», «No.» seguido de letras y números.
  const f = todo.match(/\b(?:folio|ticket|pedido|factura|remision|nota(?:\s+de\s+venta)?|transaccion|trans|no\.?|num(?:ero)?\.?)\s*[:#.(]?\s*([a-z]{0,3}-?\d{3,})/);
  if (f) r.folio = f[1].toUpperCase();
  // Tienda: la que ya conocemos y aparece en el ticket; si no, el primer renglón con letras.
  const conocida = proveedores.find((p) => plano(p).split(/[^a-z0-9]+/).filter((w) => w.length > 3 && !['casa', 'jardin', 'materiales', 'distribuidora', 'guadalajara', 'ferreteria'].includes(w)).some((w) => todo.includes(w)));
  r.proveedor = conocida || null;
  return r;
}
