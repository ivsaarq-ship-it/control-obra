// Convierte las filas de un Excel de presupuesto en capítulos y conceptos.
// Formato IVSa: «DESCRIPCION | U | VOLUMEN | P. U. | TOTAL» repetido por capítulo, renglones 1.1, 1.2…, subtotales, IVA y total.
// También sirve para un Excel sencillo con columnas Concepto, Unidad, Cantidad, Precio e Importe.
const plano = (t) => String(t == null ? '' : t).normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().trim();
const num = (v) => { if (typeof v === 'number') return v; const t = String(v == null ? '' : v).replace(/[$\s,]/g, ''); return /^-?\d+(\.\d+)?$/.test(t) ? Number(t) : null; };
const FINAL = /^(sub\s*-?\s*total|total|iva\b|i\.v\.a|anticipo|importe\s+total|gran\s+total|suma)/;

function columnas(fila) {
  const t = fila.map(plano), en = (re) => t.findIndex((c) => re.test(c));
  const d = en(/^(descrip|concepto|partida$|trabajo)/); if (d < 0) return null;
  const c = { d, u: en(/^(u|un|und|unid|unidad|u\.)\.?$/), c: en(/^(volumen|cant|cantidad|vol)/), pu: en(/^(p\.?\s*u\.?|precio|unitario|p\/u)/), imp: t.reduce((k, x, i) => /^(total|importe|monto)/.test(x) ? i : k, -1), clave: en(/^(clave|no\.?|num|#)$/) };
  return c.pu >= 0 || c.imp >= 0 ? c : null;
}

// hojas: [{ nombre, filas }]. Regresa { capitulos: [{ nombre, partidas: [{ clave, texto, unidad, cantidad, pu }] }], total, avisos } o null si no hay presupuesto.
export function leerPresupuesto(hojas) {
  for (const { filas } of hojas) {
    let col = null, cap = null, ultimo = null; const capitulos = [], avisos = [];
    const nuevoCap = (nombre) => { cap = { nombre: String(nombre).trim().replace(/\s+/g, ' '), partidas: [] }; capitulos.push(cap); };
    for (const [i, f0] of filas.entries()) {
      const f = f0 || [], cols = columnas(f);
      if (cols) { col = cols; continue; }
      if (!col) continue;
      const texto = String(f[col.d] == null ? '' : f[col.d]).trim(), t = plano(texto), antes = f.slice(0, col.d).map((x) => String(x == null ? '' : x).trim()).filter(Boolean);
      const cant = col.c >= 0 ? num(f[col.c]) : null, pu = col.pu >= 0 ? num(f[col.pu]) : null, imp = col.imp >= 0 ? num(f[col.imp]) : null;
      const resto = f.map(plano).join(' ');
      if (!texto) { if (FINAL.test(plano(f.find((x) => plano(x) && num(x) == null))) && capitulos.some((c) => c.partidas.length)) { if (/total/.test(resto) && !/sub/.test(resto) && capitulos.length) ultimo = imp ?? num(f.filter((x) => num(x) != null).pop()); } continue; } // subtotales de capítulo, resumen
      if (FINAL.test(t)) { if (/^total/.test(t)) ultimo = imp; continue; }
      const clave = (col.clave >= 0 ? f[col.clave] : antes[antes.length - 1]) ?? null;
      if (cant == null && pu == null && imp == null) { if (texto.length > 1) nuevoCap(texto); continue; } // título de capítulo
      if (!cap) nuevoCap('General');
      const cantidad = cant != null ? cant : imp != null && pu ? imp / pu : 1, precio = pu != null ? pu : imp != null && cantidad ? imp / cantidad : 0;
      if (imp != null && cant != null && pu != null && Math.abs(cant * pu - imp) > 0.05 * Math.max(1, Math.abs(imp))) avisos.push(`Renglón ${i + 1}: cantidad × precio no da el total; usé cantidad y precio.`);
      cap.partidas.push({ clave: clave == null ? null : String(clave).trim(), texto, unidad: col.u >= 0 && f[col.u] != null ? String(f[col.u]).trim() || null : null, cantidad, pu: Math.round(precio * 10000) / 10000 });
    }
    const llenos = capitulos.filter((c) => c.partidas.length);
    if (llenos.length) { const total = Math.round(llenos.reduce((s, c) => s + c.partidas.reduce((a, p) => a + p.cantidad * p.pu, 0), 0) * 100) / 100; return { capitulos: llenos, total, totalExcel: ultimo, avisos }; }
  }
  return null;
}
