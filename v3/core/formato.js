// Números, fechas y textos como se leen en México.
export const n = (x) => Number(x || 0);
export const pesos = (x) => (n(x) < 0 ? '−' : '') + '$' + Math.abs(n(x)).toLocaleString('es-MX', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
export const porciento = (x) => n(x).toLocaleString('es-MX', { maximumFractionDigits: Math.abs(n(x)) < 10 ? 1 : 0 }) + '%';
export const cantidad = (x) => n(x).toLocaleString('es-MX', { maximumFractionDigits: 2 });
// Redondeo a centavos igual que la base (medio centavo sube, sin errores de coma flotante).
export const centavos = (x) => Math.sign(x) * Math.round(Number((Math.abs(x) * 100).toPrecision(13))) / 100;
export const sumar = (lista, campo) => centavos(lista.reduce((s, x) => s + n(x[campo]), 0));
// Lo que se escribe en un campo de dinero: «1,250.50», «$300» o una suma «250+120». Si no es un número regresa null.
export function leerDinero(t) {
  const partes = String(t == null ? '' : t).replace(/[$,\s]/g, '').split('+').filter(Boolean);
  return partes.length && partes.every((x) => /^-?(\d+\.?\d*|\.\d+)$/.test(x)) ? centavos(partes.reduce((s, x) => s + Number(x), 0)) : null;
}
export const varios = (cuantos, uno, muchos) => `${cuantos} ${cuantos === 1 ? uno : muchos}`;
export const sinAcentos = (t) => String(t == null ? '' : t).toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');
const enIso = (d) => d.toLocaleDateString('en-CA');
export const hoy = () => enIso(new Date());
const dia = (f) => new Date(String(f).slice(0, 10) + 'T12:00:00');
export const masDias = (f, k) => { const d = dia(f); d.setDate(d.getDate() + k); return enIso(d); };
const otroAno = (d) => d.getFullYear() !== new Date().getFullYear();
export const fecha = (f) => { const d = dia(f); return d.toLocaleDateString('es-MX', { day: 'numeric', month: 'short', year: otroAno(d) ? 'numeric' : undefined }); };
export function fechaDia(f) {
  const d = dia(f), iso = enIso(d);
  if (iso === hoy()) return 'Hoy';
  if (iso === enIso(new Date(Date.now() - 864e5))) return 'Ayer';
  const t = d.toLocaleDateString('es-MX', { weekday: 'long', day: 'numeric', month: 'long', year: otroAno(d) ? 'numeric' : undefined });
  return t[0].toUpperCase() + t.slice(1);
}
