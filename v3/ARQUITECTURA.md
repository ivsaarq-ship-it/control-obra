# Control de Obra · interfaz nueva (v3)

Se construye al lado de la v2, con la misma base de datos y la misma sesión. La v2 no se toca hasta que Sergio apruebe el cambio.

- **Navegación:** máximo 4 secciones (Obras, Tablero, Gastos y raya, Extras) y el botón «Registrar gasto».
- **Sin construir todavía:** Tablero, Gastos y raya, Extras y Registrar abren la v2 con la misma obra (`main.js`, `EN_LA_ACTUAL`).
- **Dónde va cada pieza:** `catalogo.json`. **Qué existe ya:** `indice.json` (revísalo antes de crear algo).
- **Diferencia con la Arquitectura Maestra:** no hay `dist/` ni construcción; el navegador carga los módulos directo, igual que la v2. `sw.js` los guarda para abrir sin señal.
- **Al publicar:** subir `VERSION` en `main.js` y `CACHE` en `sw.js` juntas; todo archivo nuevo va en `BASE` de `sw.js` (hay prueba que lo revisa).
- **Dinero:** los totales salen de las vistas de la base. Presupuesto = base + extras aprobados. Un anticipo es dinero que salió, no avance.
- **Pruebas:** `node v3/tests/pantallas.test.cjs` y `node v3/modules/obras/pruebas/salud.test.mjs`.
