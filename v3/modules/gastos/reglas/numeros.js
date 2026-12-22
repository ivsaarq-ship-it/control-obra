// Números dentro de un texto dictado: los escritos con letra pasan a cifras y se separa el dinero de las cantidades.
// Igual que el texto pero en minúsculas y sin acentos, letra por letra: las posiciones coinciden.
export const plano = (t) => Array.from(t).map((c) => { const x = c.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase(); return x.length === c.length ? x : c; }).join('');
export const MESES = ['enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio', 'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre'];

const NUM = { cero: 0, dos: 2, tres: 3, cuatro: 4, cinco: 5, seis: 6, siete: 7, ocho: 8, nueve: 9, diez: 10, once: 11, doce: 12, trece: 13, catorce: 14, quince: 15, dieciseis: 16, diecisiete: 17, dieciocho: 18, diecinueve: 19, veinte: 20,
  veintiuno: 21, veintidos: 22, veintitres: 23, veinticuatro: 24, veinticinco: 25, veintiseis: 26, veintisiete: 27, veintiocho: 28, veintinueve: 29, treinta: 30, cuarenta: 40, cincuenta: 50, sesenta: 60, setenta: 70, ochenta: 80, noventa: 90,
  cien: 100, ciento: 100, doscientos: 200, trescientos: 300, cuatrocientos: 400, quinientos: 500, seiscientos: 600, setecientos: 700, ochocientos: 800, novecientos: 900 };

// «mil quinientos» → 1500, «2 mil 500» → 2500, «treinta y un mil» → 31000.
export function conCifras(texto) {
  const partes = texto.replace(/\bpor\s+ciento\b/gi, '%').split(/(\$?\d{1,3}(?:,\d{3})+(?:\.\d+)?|\$?\d+(?:\.\d+)?|\p{L}+)/u), sal = []; let i = 0;
  const palabra = (k) => plano(partes[k] || ''), esNum = (k) => palabra(k) in NUM, esMil = (k) => palabra(k) === 'mil', esUno = (k) => /^un[oa]?$/.test(palabra(k)), esCifra = (k) => /^\$?\d[\d,]*$/.test(partes[k] || '');
  while (i < partes.length) {
    if (!(esNum(i) || esMil(i) || (esUno(i) || esCifra(i)) && esMil(i + 2))) { sal.push(partes[i++]); continue; }
    let total = 0, grupo = 0, j = i, fin = i, letras = false;
    for (; j < partes.length; j += 2) {
      if (j > i && !/^\s+$/.test(partes[j - 1])) break;
      const decena = grupo % 100 >= 30 && grupo % 10 === 0;
      if (palabra(j) === 'y' && decena && (esNum(j + 2) && NUM[palabra(j + 2)] < 10 || esUno(j + 2))) continue;
      if (esMil(j)) { if (total) break; total = (grupo || 1) * 1000; grupo = 0; letras = true; }
      else if (esNum(j)) { const v = NUM[palabra(j)]; if (grupo && !(grupo % 100 === 0 && v < 100 || decena && v < 10)) break; grupo += v; letras = true; }
      else if (esUno(j) && (esMil(j + 2) || decena && palabra(j - 2) === 'y')) grupo += 1;
      else if (esCifra(j) && !grupo && (esMil(j + 2) || total)) { const v = Number(partes[j].replace(/[$,]/g, '')); if (total && v >= 1000) break; grupo = v; }
      else break;
      fin = j;
    }
    if (letras) { sal.push(String(total + grupo)); i = fin + 1; } else sal.push(partes[i++]);
  }
  return sal.join('');
}

const UNIDAD = /^\s*(?:%|(?:bultos?|piezas?|pzas?|pz|metros?|mts?|m2|m3|ml|kilos?|kgs?|litros?|lts?|cubetas?|botes?|rollos?|tramos?|viajes?|sacos?|cajas?|galon(?:es)?|costal(?:es)?|toneladas?|varillas?|hojas?|laminas?|dias?|horas?|pulgadas?|cm|mm|m|medios|medias|octavos|cuartos|dieciseisavos)\b)/;
const MEDIDA = /^\s*(?:%|[/x×"”]|(?:octavos|cuartos|medios|medias|dieciseisavos|pulgadas?|cm|mm)\b)/, DE_MES = new RegExp(`^\\s+de\\s+(?:${MESES.join('|')})\\b`);

// Regresa { dinero, cantidades }: cada uno con su valor y dónde empieza y termina en el texto.
export function montos(t) {
  const todos = [...t.matchAll(/\$?\s*(\d{1,3}(?:,\d{3})+|\d+)(\.\d{1,2})?/g)].map((m) => ({ i: m.index + m[0].search(/[\d$]/), f: m.index + m[0].length, v: Number(m[1].replace(/,/g, '') + (m[2] || '')), peso: m[0].includes('$') }));
  for (const x of todos) {
    const sigue = t.slice(x.f), antes = t.slice(0, x.i);
    x.peso ||= /^\s*(?:pesos|varos|mxn)\b/.test(sigue);
    x.medida = MEDIDA.test(sigue) || /[/x×]\s*$/.test(antes) || /\bde\s*$/.test(antes) && UNIDAD.test(sigue); // «varilla de 3/8», «polín de 4 metros»
    x.cantidad = !x.peso && (x.medida || UNIDAD.test(sigue) || DE_MES.test(sigue) || x.v < 10);
  }
  // «12 focos 600»: el primero es cuántos, el segundo es cuánto.
  const dinero = todos.filter((x) => !x.cantidad);
  for (const [k, x] of dinero.entries()) if (!x.peso && x.v <= 100 && k < dinero.length - 1 && /^\s+(?!(?:de|en|para|a|y|con)\b)[a-z]{3,}/.test(t.slice(x.f)) && !/[a-z]\s*$/.test(antesDe(t, x))) x.cantidad = true;
  return { dinero: todos.filter((x) => !x.cantidad), cantidades: todos.filter((x) => x.cantidad && !DE_MES.test(t.slice(x.f))) };
}
const antesDe = (t, x) => t.slice(0, x.i).replace(/\b(?:y|compre|compramos|gaste|pague|de)\s*$/, '');
