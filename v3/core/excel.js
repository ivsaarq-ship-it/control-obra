// Excel: baja la librería al momento de usarla (necesita señal), lee un archivo a filas y descarga un libro.
const LIB = 'https://cdn.jsdelivr.net/npm/exceljs@4.4.0/dist/exceljs.min.js';
export async function libreria() {
  if (!window.ExcelJS) await new Promise((ok, mal) => { const s = document.createElement('script'); s.src = LIB; s.onload = ok; s.onerror = () => { s.remove(); mal(new Error('Necesitas señal para abrir o armar el Excel.')); }; document.head.append(s); });
  return window.ExcelJS;
}
// Valor visible de una celda (fórmulas, texto con formato, fechas).
const valor = (v) => v == null ? null : typeof v !== 'object' ? v : v instanceof Date ? v : 'result' in v ? valor(v.result) : v.richText ? v.richText.map((x) => x.text).join('') : v.text != null ? valor(v.text) : null;
// Cada hoja como arreglo de filas (columna A = posición 0). Una celda combinada vale una sola vez.
export async function leerExcel(archivo) {
  const E = await libreria(), wb = new E.Workbook();
  if (/\.csv$/i.test(archivo.name)) return [{ nombre: archivo.name, filas: (await archivo.text()).split(/\r?\n/).map((l) => l.split(/[,;\t](?=(?:[^"]*"[^"]*")*[^"]*$)/).map((c) => c.replace(/^"|"$/g, '').trim())) }];
  if (!/\.xlsx$/i.test(archivo.name)) throw new Error('Sube el Excel guardado como .xlsx (en Excel: Guardar como → Libro de Excel).');
  await wb.xlsx.load(await archivo.arrayBuffer());
  return wb.worksheets.map((ws) => { const filas = []; ws.eachRow({ includeEmpty: true }, (r, i) => { const f = filas[i - 1] = []; r.eachCell({ includeEmpty: true }, (c, k) => { f[k - 1] = c.isMerged && c.master !== c ? null : valor(c.value); }); }); return { nombre: ws.name, filas: Array.from(filas, (x) => x || []) }; });
}
export async function descargar(wb, nombre) {
  const buf = await wb.xlsx.writeBuffer(), a = document.createElement('a');
  a.href = URL.createObjectURL(new Blob([buf], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' })); a.download = nombre.replace(/[\\/:*?"<>|]/g, ' ');
  document.body.append(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(a.href), 4000);
}
