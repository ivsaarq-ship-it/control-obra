// Números y fechas como se leen en México.
export const n = (x) => Number(x || 0);
export const pesos = (x) => (n(x) < 0 ? '−' : '') + '$' + Math.abs(n(x)).toLocaleString('es-MX', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
export const porciento = (x) => n(x).toLocaleString('es-MX', { maximumFractionDigits: Math.abs(n(x)) < 10 ? 1 : 0 }) + '%';
