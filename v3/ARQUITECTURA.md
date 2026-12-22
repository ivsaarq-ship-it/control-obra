# Control de Obra · interfaz nueva (v3)

Se construye al lado de la v2, con la misma base de datos y la misma sesión. La v2 no se toca hasta que Sergio apruebe el cambio.

- **Navegación:** máximo 4 secciones (Obras, Tablero, Gastos y raya, Extras), el botón «Registrar gasto» y el botón ⋯ (cambiar de obra, mandar, raya, presupuesto, dictar, editar obra y lo que sigue en la v2).
- **Datos en un solo lugar:** `core/almacen.js` guarda en el celular todo lo leído (`leerTodo`) y todas las pantallas dibujan de ahí (`ui/carga.js`, `mostrar`).
- **Guardado sin señal:** toda captura pasa por `core/cola.js` (IndexedDB): se guarda en el celular, se manda en orden y reintentar no duplica (cada registro lleva su clave). Lo que falta por subir se mezcla al vuelo con lo leído (`modules/tablero/reglas/pendientes.js`) y la franja `ui/franja.js` dice cuántas faltan o cuáles rechazó la base. Al cerrar sesión se borra la copia, nunca la cola.
- **Registrar:** monto, qué fue, partida y foto; lo demás en «Más datos». Dictado o texto de corrido → `modules/gastos/reglas/dictado.js` → «Esto entendí» → nada se guarda sin revisar. Tickets: `core/lector.js` (Tesseract desde jsdelivr) + `modules/gastos/reglas/ticket.js` solo sugieren total, fecha, folio y tienda.
- **Base:** registrar, corregir, cancelar, pagar y presupuesto van por las funciones de la migración 028. Corregir manda solo lo que cambió; cancelar deja el registro en el historial; el presupuesto se guarda como versión nueva.
- **Dónde va cada pieza:** `catalogo.json`. **Qué existe ya:** `indice.json` (revísalo antes de crear algo).
- **Diferencia con la Arquitectura Maestra:** no hay `dist/` ni construcción; el navegador carga los módulos directo, igual que la v2. Librerías grandes (Excel, lector de tickets) se bajan solo al usarlas.
- **Al publicar:** `node v3/herramientas/version.mjs <número>`. Sube la versión y anota en `sw.js` la huella de cada archivo. El celular instala la versión completa o ninguna; si falta actualizar huellas, la prueba «guardado» falla.
- **Partida = capítulo del Excel.** Un gasto va a la partida de su renglón; si no tiene, a la partida donde su concepto vale más; si el concepto no está en el Excel, queda como «Fuera de presupuesto»; sin concepto, «Sin partida» (se acomoda desde su panel). Nunca se pierde un peso: la suma de partidas es la suma de gastos.
- **Dinero:** presupuesto = base + extras aprobados. Un anticipo es dinero que salió, no avance. Raya: se trabaja de lunes a sábado y lo pagado de lunes a domingo cuenta para esa semana.
- **Pruebas:** `node v3/tests/pantallas.test.cjs` (o por partes: `obras`, `tablero`, `general`, `captura`, `guardado`) y `node v3/modules/<modulo>/pruebas/<prueba>.test.mjs`.
