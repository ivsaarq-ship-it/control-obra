# Control de Obra · interfaz nueva (v3)

Se construye al lado de la v2, con la misma base de datos y la misma sesión. La v2 no se toca hasta que Sergio apruebe el cambio.

- **Navegación:** máximo 4 secciones (Obras, Tablero, Gastos y raya, Extras) y el botón «Registrar gasto».
- **Sin construir todavía:** Registrar gasto abre la captura de la v2 con la misma obra (`main.js`, `registrar`). Corregir gastos y subir el Excel siguen en la v2.
- **Dónde va cada pieza:** `catalogo.json`. **Qué existe ya:** `indice.json` (revísalo antes de crear algo).
- **Diferencia con la Arquitectura Maestra:** no hay `dist/` ni construcción; el navegador carga los módulos directo, igual que la v2.
- **Al publicar:** `node v3/herramientas/version.mjs <número>`. Sube la versión y anota en `sw.js` la huella de cada archivo. El celular instala la versión completa o ninguna; si falta actualizar huellas, la prueba «guardado» falla.
- **Partida = capítulo del Excel.** Un gasto va a la partida de su renglón; si no tiene, a la partida donde su concepto vale más; si el concepto no está en el Excel, queda como «Fuera de presupuesto»; sin concepto, «Sin partida». Nunca se pierde un peso: la suma de partidas es la suma de gastos.
- **Dinero:** los totales salen de las vistas de la base. Presupuesto = base + extras aprobados. Un anticipo es dinero que salió, no avance.
- **Pruebas:** `node v3/tests/pantallas.test.cjs` (o por partes: `obras`, `tablero`, `general`, `guardado`), `node v3/modules/obras/pruebas/salud.test.mjs` y `node v3/modules/tablero/pruebas/partidas.test.mjs`.
