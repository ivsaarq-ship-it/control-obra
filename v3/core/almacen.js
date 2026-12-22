// Los datos de todas las obras en un solo lugar: se ven al instante desde la copia del celular y se renuevan con la base.
// Lo que falta por subir se mezcla al vuelo, para que lo capturado se vea aunque no haya señal.
import { memoria } from './base.js';
import { porMezclar, yaSeLeyo, ultimaSubida } from './cola.js';
const CLAVE = 'co3:todo', FRESCO = 15000;
let datos = null, firma = '', inicio = 0, guardado = 0, lectura = null, leer = null, mezclar = (d) => d;
const alDia = (t) => t > 0 && t >= ultimaSubida(); // la lectura empezó después de lo último que se subió
export const almacen = {
  conectar(lector, mezcla) { leer = lector; mezclar = mezcla; },
  ver() {
    if (!datos) { const c = memoria.leer(CLAVE); if (c && c.datos) { datos = c.datos; guardado = c.t; } }
    return datos && mezclar(datos, porMezclar());
  },
  guardadoEl: () => guardado,
  alDia: () => alDia(Math.max(inicio, lectura ? lectura.inicio : 0)),
  // Regresa true si algo cambió. Lo leído hace unos segundos no se vuelve a pedir, salvo que se haya subido algo después.
  async renovar() {
    if (datos && alDia(inicio) && Date.now() - inicio < FRESCO) return false;
    if (lectura && !alDia(lectura.inicio)) { await lectura.promesa.catch(() => {}); return this.renovar(); }
    if (!lectura) {
      const mia = lectura = { inicio: Date.now() };
      mia.promesa = leer().then((d) => { yaSeLeyo(mia.inicio); datos = d; inicio = mia.inicio; guardado = Date.now(); const nueva = JSON.stringify(d), cambio = nueva !== firma; firma = nueva; memoria.guardar(CLAVE, { datos: d, t: guardado }); return cambio; })
        .finally(() => { lectura = null; });
    }
    return lectura.promesa;
  },
  olvidar() { datos = null; firma = ''; inicio = 0; },
};
