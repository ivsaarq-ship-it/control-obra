// Dictado → BORRADOR de compra. Nunca guarda. No adivina: lo que no se dijo claro queda vacío para que lo llenes.
// Ej.: "compré 10 bultos de cemento a 250 en Ferretería Centro, pagué mil en efectivo, ya llegó"

const sinAcentos = (s) => String(s || '').normalize('NFD').replace(/[̀-ͯ]/g, '');

// "1,250.50" → 1250.5 · "2 mil" → 2000 · "mil" → 1000 · "1.5 mil" → 1500
export function numero(txt) {
  const t = sinAcentos(txt).toLowerCase().trim();
  const m = t.match(/^\$?\s*(\d[\d,]*(?:\.\d+)?)?\s*(mil)?$/);
  if (!m || (!m[1] && !m[2])) return null;
  const base = m[1] ? Number(m[1].replace(/,/g, '')) : 1;
  return Number.isFinite(base) ? Math.round(base * (m[2] ? 1000 : 1) * 100) / 100 : null;
}

const NUM = String.raw`\$?\s*(?:\d[\d,]*(?:\.\d+)?(?:\s*mil)?|mil)`;
const UNIDADES = { bulto: 'bulto', bultos: 'bulto', pieza: 'pza', piezas: 'pza', pza: 'pza', pzas: 'pza', metro: 'm', metros: 'm', m2: 'm2', m3: 'm3',
  kilo: 'kg', kilos: 'kg', kg: 'kg', litro: 'l', litros: 'l', cubeta: 'cubeta', cubetas: 'cubeta', rollo: 'rollo', rollos: 'rollo',
  tramo: 'tramo', tramos: 'tramo', viaje: 'viaje', viajes: 'viaje', saco: 'bulto', sacos: 'bulto', caja: 'caja', cajas: 'caja', galon: 'galon', galones: 'galon' };

export function leerDictado(texto) {
  const original = String(texto || '').trim();
  const t = sinAcentos(original).toLowerCase();
  const b = { lineas: [], proveedor_nombre: '', ya_llego: null, pago: null, pago_monto: null, pago_metodo: null, comprobante_tipo: null, dudas: [] };

  // Renglón: "10 bultos de cemento a 250" (precio unitario) o "... por 2500" (total del renglón).
  const reLinea = new RegExp(String.raw`(\d[\d.,]*)\s+([a-z0-9]+)\s+de\s+([a-z0-9 /"'.-]+?)\s+(a|por)\s+(${NUM})(?:\s*(?:pesos|c\/u|cada uno))?`, 'g');
  for (const m of t.matchAll(reLinea)) {
    const cantidad = numero(m[1]), unidad = UNIDADES[m[2]] || m[2], monto = numero(m[5]);
    if (!(cantidad > 0) || monto == null) continue;
    const precio = m[4] === 'a' ? monto : Math.round((monto / cantidad) * 10000) / 10000;
    b.lineas.push({ descripcion: m[3].trim(), cantidad, unidad, precio_unitario: precio, es_material: true });
  }
  if (!b.lineas.length) b.dudas.push('No entendí qué compraste, cuánto y a qué precio.');

  const prov = t.match(/\b(?:en|con)\s+(?:la\s+|el\s+)?([a-z0-9 .&-]+?)(?=,|\.|\s+pague|\s+pagado|\s+ya\s|\s+no\s|\s+con\s+factura|\s+con\s+ticket|$)/);
  if (prov && !/^(efectivo|transferencia|tarjeta)$/.test(prov[1].trim())) {
    const ini = t.indexOf(prov[1]);
    b.proveedor_nombre = original.substr(ini, prov[1].length).trim();
  } else b.dudas.push('¿A qué proveedor?');

  if (/\bya (llego|llegaron|lo recibi|me lo entregaron|esta en obra)\b|\b(recibi|me entregaron)\b/.test(t)) b.ya_llego = true;
  else if (/\b(no ha llegado|no llego|falta que llegue|llega (manana|despues|el)|lo entregan)\b/.test(t)) b.ya_llego = false;
  else b.dudas.push('¿Ya llegó el material?');

  // Pago: solo si se dice explícitamente. "debo", "a crédito" = no pagado.
  const pagoMonto = t.match(new RegExp(String.raw`\b(?:pague|pagamos|di|deje|abone)\s+(?:de\s+anticipo\s+|un\s+anticipo\s+de\s+)?(${NUM})`));
  if (/\b(debo|a credito|fiado|no (lo )?he pagado|no pague|pendiente de pago|por pagar)\b/.test(t)) b.pago = 'no';
  else if (/\b(pague todo|pague completo|liquide|ya (lo )?pague|pagado completo)\b/.test(t)) b.pago = 'todo';
  else if (pagoMonto) { b.pago = 'parte'; b.pago_monto = numero(pagoMonto[1]); }
  else b.dudas.push('¿Lo pagaste? ¿Todo o una parte?');

  if (/\befectivo\b/.test(t)) b.pago_metodo = 'efectivo';
  else if (/\btransferencia\b/.test(t)) b.pago_metodo = 'transferencia';
  else if (/\btarjeta\b/.test(t)) b.pago_metodo = 'tarjeta';

  if (/\bfactura\b/.test(t)) b.comprobante_tipo = 'factura_cfdi';
  else if (/\bticket\b/.test(t)) b.comprobante_tipo = 'ticket';
  else if (/\bnota\b/.test(t)) b.comprobante_tipo = 'nota';
  return b;
}
