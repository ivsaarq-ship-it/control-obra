// Presupuesto en Excel con el formato de IVSa (encabezado, capítulos, subtotales, IVA y total).
export const CONTACTO = { tel: 'tel. 33 3128 9687', correo: 'ivsaarq@gmail.com', web: 'www.facebook.com/ivsapyc' };
const NOTA1 = 'EL PRESENTE PRESUPUESTO CONSIDERA UNICAMENTE LOS CONCEPTOS ARRIBA ESTABLECIDOS, Y TIENE UNA VALIDEZ DE 15 DIAS NATURALES, DEBIDO AL INCREMENTO EN MATERIALES. TODO TRABAJO ESTA GARANTIZADO, Y ELABORADO CON MATERIALES DE CALIDAD.';
const NOTA2 = 'SE CONSIDERA EL SUMINISTRO, FABRICACION E INSTALACION DE TODOS LOS CONCEPTOS. SE REQUIERE DE UN 50% DE ANTICIPO PARA LA COMPRA DE MATERIALES, UN 25% SOBRE AVANCE DE OBRA Y EL RESTO A CONTRAENTREGA.';
const MXN = '"$"#,##0.00';
const borde = { top: { style: 'thin' }, left: { style: 'thin' }, bottom: { style: 'thin' }, right: { style: 'thin' } };
const rell = (argb) => ({ type: 'pattern', pattern: 'solid', fgColor: { argb } });

// datos: { titulo, proyecto, fecha, iva (0.16), capitulos: [{ nombre, partidas: [{ descripcion, unidad, cantidad, precio_unitario }] }] }
export function construirLibro(ExcelJS, datos, logo) {
  const wb = new ExcelJS.Workbook();
  const ws = wb.addWorksheet('Presupuesto', { views: [{ showGridLines: false }], pageSetup: { orientation: 'portrait', fitToPage: true, fitToWidth: 1, fitToHeight: 0 } });
  ws.columns = [{ width: 7 }, { width: 62 }, { width: 8 }, { width: 13 }, { width: 16 }, { width: 18 }];
  const fuente = (o = {}) => ({ name: 'Times New Roman', size: 11, bold: true, ...o });
  for (let r = 1; r <= 12; r++) { ws.getRow(r).height = 20; for (let c = 1; c <= 6; c++) ws.getCell(r, c).fill = rell('FFC9F5F8'); }
  if (logo) { const id = wb.addImage({ buffer: logo, extension: 'png' }); ws.addImage(id, { tl: { col: 0.2, row: 0.5 }, ext: { width: 150, height: 150 } }); }
  const dato = (fila, txt, link) => { ws.mergeCells(fila, 3, fila, 6); const c = ws.getCell(fila, 3); c.value = link ? { text: txt, hyperlink: link } : txt; c.font = fuente({ color: { argb: 'FF5B8DB8' }, underline: !!link, size: 12 }); c.alignment = { horizontal: 'center' }; };
  dato(2, CONTACTO.tel); dato(4, CONTACTO.correo, 'mailto:' + CONTACTO.correo); dato(6, CONTACTO.web, 'https://' + CONTACTO.web);
  const banda = (fila, txt, f, color, fondo) => { ws.mergeCells(fila, 2, fila, 5); const c = ws.getCell(fila, 2); c.value = txt; c.font = fuente({ size: 16, ...f, color: { argb: color } }); c.fill = rell(fondo); c.alignment = { horizontal: 'center', vertical: 'middle' }; for (let k = 2; k <= 5; k++) ws.getCell(fila, k).border = borde; };
  ws.getRow(9).height = 24; ws.getRow(10).height = 24; ws.getRow(11).height = 22;
  banda(9, (datos.titulo || 'PRESUPUESTO').toUpperCase(), {}, 'FF000000', 'FFDDEBF7');
  banda(10, (datos.proyecto || '').toUpperCase(), { bold: false }, 'FFFFFFFF', 'FF4472C4');
  banda(11, 'Fecha: ' + datos.fecha, { size: 12 }, 'FF006100', 'FFC6EFCE');
  let fila = 13;
  const encabezado = () => { ['DESCRIPCION.', 'U', 'VOLUMEN', 'P. U.', 'TOTAL'].forEach((t, i) => { const c = ws.getCell(fila, i + 2); c.value = t; c.font = fuente({ color: { argb: 'FF1F4E79' } }); c.fill = rell('FFE2EFDA'); c.border = borde; c.alignment = { horizontal: i ? 'center' : 'left' }; });
    ws.getCell(fila, 1).fill = rell('FFE2EFDA'); ws.getCell(fila, 1).border = borde; fila++; };
  const subt = [];
  datos.capitulos.forEach((cap, ci) => {
    encabezado();
    const a = ws.getCell(fila, 1); a.value = ci + 1; a.font = fuente({ color: { argb: 'FF1F4E79' } }); a.fill = rell('FFB4C6E7'); a.alignment = { horizontal: 'center' };
    ws.mergeCells(fila, 2, fila, 6); const t = ws.getCell(fila, 2); t.value = cap.nombre.toUpperCase(); t.font = fuente({ italic: true, color: { argb: 'FF1F4E79' } }); t.fill = rell('FFB4C6E7');
    for (let k = 1; k <= 6; k++) ws.getCell(fila, k).border = borde;
    fila++; const ini = fila;
    cap.partidas.forEach((p, pi) => {
      const f = ws.getRow(fila);
      f.getCell(1).value = `${ci + 1}.${pi + 1}`; f.getCell(1).font = fuente({ color: { argb: 'FF1F4E79' } }); f.getCell(1).alignment = { horizontal: 'center', vertical: 'middle' }; f.getCell(1).fill = rell('FFB4C6E7');
      f.getCell(2).value = String(p.descripcion || '').toUpperCase(); f.getCell(2).alignment = { wrapText: true, vertical: 'middle' };
      f.getCell(3).value = String(p.unidad || '').toUpperCase(); f.getCell(4).value = Number(p.cantidad) || 0; f.getCell(4).numFmt = '#,##0.00';
      f.getCell(5).value = Number(p.precio_unitario) || 0; f.getCell(5).numFmt = MXN;
      f.getCell(6).value = { formula: `D${fila}*E${fila}`, result: (Number(p.cantidad) || 0) * (Number(p.precio_unitario) || 0) }; f.getCell(6).numFmt = MXN;
      for (let k = 1; k <= 6; k++) { const c = f.getCell(k); c.font = fuente({ color: { argb: 'FF000000' } }); c.border = borde; if (k > 2) c.alignment = { horizontal: k === 3 || k === 4 ? 'center' : 'right', vertical: 'middle' }; if (k > 1) c.fill = rell('FFD9E1F2'); }
      f.getCell(1).font = fuente({ color: { argb: 'FF1F4E79' } });
      f.height = Math.max(18, 15 * Math.ceil(String(p.descripcion || '').length / 60));
      fila++;
    });
    const fin = fila - 1;
    ws.mergeCells(fila, 4, fila, 5); const e = ws.getCell(fila, 4); e.value = cap.nombre.toUpperCase(); e.font = fuente({ color: { argb: 'FF2F5597' } }); e.fill = rell('FFE2EFDA'); e.alignment = { horizontal: 'center' };
    const s = ws.getCell(fila, 6); s.value = { formula: fin >= ini ? `SUM(F${ini}:F${fin})` : '0', result: cap.partidas.reduce((x, p) => x + (Number(p.cantidad) || 0) * (Number(p.precio_unitario) || 0), 0) }; s.numFmt = MXN; s.font = fuente(); s.fill = rell('FFFFFF00');
    for (let k = 4; k <= 6; k++) ws.getCell(fila, k).border = borde;
    subt.push(fila); fila += 2;
  });
  // Resumen
  const ini = fila;
  ws.mergeCells(ini, 1, ini + 1 + datos.capitulos.length, 3); const nota = ws.getCell(ini, 1); nota.value = NOTA1; nota.font = { name: 'Times New Roman', size: 9, bold: true, color: { argb: 'FF548235' } }; nota.alignment = { wrapText: true, horizontal: 'center', vertical: 'middle' }; nota.fill = rell('FFFFF2CC');
  datos.capitulos.forEach((cap, i) => {
    ws.mergeCells(fila, 4, fila, 5); const a = ws.getCell(fila, 4); a.value = cap.nombre.toUpperCase(); a.font = fuente({ color: { argb: 'FF2F5597' } }); a.fill = rell('FFDDEBF7'); a.alignment = { horizontal: 'center' };
    const v = ws.getCell(fila, 6); v.value = { formula: `F${subt[i]}`, result: ws.getCell(subt[i], 6).value.result }; v.numFmt = MXN; v.font = fuente(); v.fill = rell('FFFFFF00');
    for (let k = 4; k <= 6; k++) ws.getCell(fila, k).border = borde; fila++;
  });
  const suma = datos.capitulos.reduce((x, _, i) => x + ws.getCell(subt[i], 6).value.result, 0), iva = suma * (datos.iva ?? 0.16);
  const fin = (txt, formula, res, grande, fondo) => {
    ws.mergeCells(fila, 4, fila, 5); const a = ws.getCell(fila, 4); a.value = txt; a.font = fuente({ size: grande ? 18 : 14 }); a.fill = rell(fondo); a.alignment = { horizontal: 'center', vertical: 'middle' };
    const v = ws.getCell(fila, 6); v.value = { formula, result: res }; v.numFmt = MXN; v.font = fuente({ size: grande ? 16 : 13 }); v.fill = rell(fondo); v.alignment = { horizontal: 'right', vertical: 'middle' };
    for (let k = 4; k <= 6; k++) ws.getCell(fila, k).border = borde; ws.getRow(fila).height = grande ? 30 : 22; fila++;
  };
  const refs = subt.map((_, i) => `F${ini + i}`).join('+');
  const rSub = fila; fin('SUB-TOTAL', refs || '0', suma, false, 'FFC6E0B4');
  const rIva = fila; fin(`IVA ${Math.round((datos.iva ?? 0.16) * 100)}%`, `F${rSub}*${datos.iva ?? 0.16}`, iva, false, 'FFE2EFDA');
  ws.getCell(rIva, 4).font = fuente({ bold: false, size: 12 });
  const rTot = fila; fin('TOTAL', `F${rSub}+F${rIva}`, suma + iva, true, 'FFC6E0B4');
  ws.mergeCells(rTot - 0, 1, rTot, 3); const n2 = ws.getCell(rTot, 1); n2.value = NOTA2; n2.font = { name: 'Times New Roman', size: 9, bold: true, color: { argb: 'FF548235' } }; n2.alignment = { wrapText: true, horizontal: 'center', vertical: 'middle' }; n2.fill = rell('FFFFF2CC');
  ws.getRow(rTot).height = 44;
  return wb;
}

// Navegador: baja ExcelJS al momento de usarlo y descarga el archivo.
export async function descargarExcel(datos, nombreArchivo, urlLogo) {
  if (!window.ExcelJS) await new Promise((ok, mal) => { const s = document.createElement('script'); s.src = 'https://cdn.jsdelivr.net/npm/exceljs@4.4.0/dist/exceljs.min.js'; s.onload = ok; s.onerror = () => mal(new Error('Necesitas internet para exportar el Excel.')); document.head.appendChild(s); });
  let logo = null;
  try { if (urlLogo) logo = await (await fetch(urlLogo)).arrayBuffer(); } catch (_) { /* sin logo */ }
  const wb = construirLibro(window.ExcelJS, datos, logo);
  const buf = await wb.xlsx.writeBuffer();
  const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([buf], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' })); a.download = nombreArchivo; a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 4000);
}
