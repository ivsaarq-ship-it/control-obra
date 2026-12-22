// Los datos de todas las obras en un solo lugar: se ven al instante desde la copia del celular y se renuevan con la base.
// Lo que falta por subir se mezcla al vuelo, para que lo capturado se vea aunque no haya señal.
import { memoria } from './base.js';
import { porMezclar, yaSeLeyo } from './cola.js';
const CLAVE = 'co3:todo', FRESCO = 15000;
let datos = null, leido = 0, guardado = 0, leyendo = null, leer = null, mezclar = (d) => d;
export const almacen = {
  conectar(lector, mezcla) { leer = lector; mezclar = mezcla; },
  ver() {
    if (!datos) { const c = memoria.leer(CLAVE); if (c && c.datos) { datos = c.datos; guardado = c.t; } }
    return datos && mezclar(datos, porMezclar());
  },
  guardadoEl: () => guardado,
  // Regresa true si algo cambió. Sin «forzar», no vuelve a leer lo que se leyó hace unos segundos.
  async renovar(forzar) {
    if (!forzar && datos && Date.now() - leido < FRESCO) return false;
    const antes = datos && JSON.stringify(datos);
    // Si ya había una lectura en camino y se acaba de guardar algo, se lee otra vez: aquella pudo salir antes del cambio.
    if (forzar && leyendo) await leyendo.catch(() => {});
    leyendo ||= (async () => { const inicio = Date.now(), d = await leer(); yaSeLeyo(inicio); return d; })().finally(() => { leyendo = null; });
    const d = await leyendo; datos = d; leido = guardado = Date.now(); memoria.guardar(CLAVE, { datos: d, t: guardado });
    return JSON.stringify(d) !== antes;
  },
  olvidar() { datos = null; leido = 0; },
};
