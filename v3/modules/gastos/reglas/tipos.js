// Nombres de los tipos de gasto, orden de la lista y nombre corto de una compra.
export const TIPOS = { gasto: 'Compra', raya: 'Raya', anticipo: 'Anticipo', abono: 'Abono', finiquito: 'Finiquito' };
export const recientes = (a, b) => String(b.fecha).localeCompare(String(a.fecha)) || String(b.creado).localeCompare(String(a.creado)); // lo más reciente primero
export const nombreCompra = (renglones) => renglones[0].texto + (renglones.length > 1 ? ` y ${renglones.length - 1} más` : '');
