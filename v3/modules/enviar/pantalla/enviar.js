// Mandar el desglose de una obra o de una partida: Excel o texto para WhatsApp.
import { h, icono, hoja, avisar } from '../../../ui/piezas.js';
import { hoy } from '../../../core/formato.js';
import { mensaje } from '../../../core/base.js';
import { libreria, descargar } from '../../../core/excel.js';
import { agrupar } from '../../tablero/reglas/partidas.js';
import { desglose, textoWhatsApp } from '../reglas/desglose.js';

export async function compartir(texto) {
  try { if (navigator.share) { await navigator.share({ text: texto }); return; } } catch (e) { if (e && e.name === 'AbortError') return; }
  open('https://wa.me/?text=' + encodeURIComponent(texto), '_blank');
}
export async function copiar(texto) { try { await navigator.clipboard.writeText(texto); avisar('Copiado. Pégalo en WhatsApp.'); } catch (e) { avisar('No se pudo copiar.'); } }

export function abrirEnviar(d, partidaId = null) {
  let elegida = partidaId; const grupos = agrupar(d).filter((g) => g.gastos.length || g.enPresupuesto), nota = h('p', { class: 'nota', role: 'status' }), vista = h('pre', { class: 'vista-texto' });
  const sel = h('select', { 'aria-label': 'Qué mandar', onchange: () => { elegida = sel.value || null; pintar(); } }, h('option', { value: '' }, 'Toda la obra'), grupos.map((g) => h('option', { value: g.id, selected: g.id === partidaId }, g.nombre)));
  const pintar = () => { vista.textContent = textoWhatsApp(desglose(d, elegida), hoy()); };
  hoja('Mandar desglose', [h('label', {}, '¿Qué quieres mandar?', sel),
    h('div', { class: 'botones' }, h('button', { class: 'btn', type: 'button', onclick: () => compartir(vista.textContent) }, icono('mandar'), 'WhatsApp'), h('button', { class: 'btn claro', type: 'button', onclick: () => copiar(vista.textContent) }, 'Copiar')),
    h('button', { class: 'btn claro', type: 'button', onclick: async (e) => { const b = e.currentTarget; b.disabled = true; nota.textContent = 'Armando el Excel…'; try { await excel(d, elegida); nota.textContent = 'Listo: quedó en tus descargas.'; } catch (x) { nota.textContent = mensaje(x); } b.disabled = false; } }, icono('hoja'), 'Bajar Excel'),
    nota, vista]);
  pintar();
}

// Excel con el mismo estilo del presupuesto: resumen por partida y desglose de cada gasto.
async function excel(d, partidaId) {
  const E = await libreria(), x = desglose(d, partidaId), wb = new E.Workbook(), B = { style: 'thin' }, borde = { top: B, left: B, bottom: B, right: B }, MX = '"$"#,##0.00';
  const relleno = (c) => ({ type: 'pattern', pattern: 'solid', fgColor: { argb: c } }), letra = (o = {}) => ({ name: 'Times New Roman', size: 11, ...o });
  const hojaNueva = (nombre, anchos, sub) => {
    const s = wb.addWorksheet(nombre, { views: [{ showGridLines: false }], pageSetup: { orientation: 'landscape', fitToPage: true, fitToWidth: 1, fitToHeight: 0 } }); s.columns = anchos.map((width) => ({ width }));
    [[x.obra, 'FFDDEBF7', 'FF000000', 16], [sub, 'FF4472C4', 'FFFFFFFF', 13], ['Al ' + hoy().split('-').reverse().join('/'), 'FFC6EFCE', 'FF006100', 11]].forEach(([t, f, c, z], i) => {
      s.mergeCells(i + 1, 1, i + 1, anchos.length); const k = s.getCell(i + 1, 1); k.value = String(t).toUpperCase(); k.fill = relleno(f); k.font = letra({ bold: true, size: z, color: { argb: c } }); k.alignment = { horizontal: 'center', vertical: 'middle' }; s.getRow(i + 1).height = z + 10; });
    return s;
  };
  const fila = (s, r, vals, fondo, f = {}) => vals.forEach((v, i) => { const k = s.getCell(r, i + 1); k.value = v; k.font = letra(f); k.border = borde; k.alignment = { vertical: 'middle', wrapText: true }; if (fondo) k.fill = relleno(fondo); if (v instanceof Date) k.numFmt = 'dd/mm/yyyy'; });
  const cab = (s, r, vals) => fila(s, r, vals, 'FFE2EFDA', { bold: true, color: { argb: 'FF1F4E79' } }), dia = (f) => { const [a, m, dd] = f.split('-').map(Number); return new Date(Date.UTC(a, m - 1, dd)); };
  const res = hojaNueva('Resumen', [36, 18, 18, 18, 12], x.titulo || 'Resumen por partida'); let r = 5;
  cab(res, r, ['PARTIDA', 'PRESUPUESTO', 'GASTADO', 'QUEDA', 'AVANCE']);
  for (const g of x.grupos) { fila(res, ++r, [g.nombre, g.presupuesto || '', g.gastado, g.presupuesto ? { formula: `B${r}-C${r}`, result: g.presupuesto - g.gastado } : '', g.avance != null ? g.avance / 100 : '']); [2, 3, 4].forEach((c) => { res.getCell(r, c).numFmt = MX; }); res.getCell(r, 5).numFmt = '0%'; }
  const fin = r++; fila(res, r, ['TOTAL', x.presupuesto ? { formula: `SUM(B6:B${fin})`, result: x.presupuesto } : '', { formula: `SUM(C6:C${fin})`, result: x.total }, x.presupuesto ? { formula: `B${r}-C${r}`, result: x.presupuesto - x.total } : '', x.avance != null ? x.avance / 100 : ''], 'FFC6E0B4', { bold: true });
  [2, 3, 4].forEach((c) => { res.getCell(r, c).numFmt = MX; }); res.getCell(r, 5).numFmt = '0%';
  const des = hojaNueva('Desglose', [12, 46, 26, 12, 16], 'Desglose de gastos'); r = 5;
  for (const g of x.grupos) {
    if (!g.gastos.length) continue;
    des.mergeCells(r, 1, r, 5); fila(des, r, [g.nombre.toUpperCase()], 'FFB4C6E7', { bold: true, italic: true, color: { argb: 'FF1F4E79' } }); cab(des, ++r, ['FECHA', 'DESCRIPCIÓN', 'QUIÉN', 'TIPO', 'MONTO']);
    const a = r + 1; for (const m of g.gastos) { fila(des, ++r, [dia(m.fecha), m.que, m.quien || '', m.tipo, m.monto]); des.getCell(r, 5).numFmt = MX; }
    const z = r++; fila(des, r, ['', '', '', 'SUBTOTAL', { formula: `SUM(E${a}:E${z})`, result: g.gastado }], 'FFE2EFDA', { bold: true }); des.getCell(r, 5).numFmt = MX; des.getCell(r, 5).fill = relleno('FFFFFF00'); r += 2;
  }
  fila(des, r, ['', '', '', 'TOTAL', x.total], 'FFC6E0B4', { bold: true, size: 13 }); des.getCell(r, 5).numFmt = MX;
  await descargar(wb, `${x.obra}${x.titulo ? ' - ' + x.titulo : ''} ${hoy()}.xlsx`);
}
