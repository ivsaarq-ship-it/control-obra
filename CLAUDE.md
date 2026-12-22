# Reglas de comunicación con el usuario (obligatorias, siempre)
- Respuestas breves: solo lo que el usuario necesita para revisar o decidir. Sin listas largas, sin explicaciones técnicas.
- No contar lo que se hizo. Solo: "Listo." o lo que el usuario deba revisar/decidir.
- Decir "Listo" solo si se probó; lo que no se probó, decirlo en una línea.
- Una sola pregunta concreta si hace falta decidir algo.

# Contexto del proyecto
Control de Obra: app web privada (PWA) de un solo usuario, Sergio, para llevar costos, compras, materiales, personal y avance de obras en el celular. Sergio no es programador. Se publica como sitio estático (GitHub Pages, `.nojekyll`); Sergio la abre en https://control-obra-1dt.pages.dev/v2/ (Cloudflare), que copia sola lo publicado en GitHub. Los datos viven en Supabase.

El repositorio es público: nunca subir datos reales (pagos, nombres, fotos).

- `index.html` en la raíz: v1, la app anterior. Sigue publicada; no tocar salvo que se pida.
- `v3/`: la interfaz nueva en construcción, pantalla por pantalla (ver `v3/ARQUITECTURA.md` y `docs/plan-rediseno.md`). No reemplaza a la v2 hasta que Sergio lo apruebe.
- `v2/`: la app actual. `app.js` (pantallas y lógica), `voz.js` (captura por voz), `excel.js` (exportar presupuesto), `sw.js` (caché offline).
- `v2/sql/NNN_*.sql`: migraciones de Supabase, numeradas y aplicadas en orden. Cada cambio de base va en un archivo nuevo; no editar los ya aplicados. Aplicarlas en Supabase real requiere autorización de Sergio.
- `v2/pruebas/`: `correr.sh` corre todas las migraciones y las pruebas `pruebas_NNN.sql` en un Postgres local limpio; `pantallas.test.cjs` y `voz.test.mjs` prueban la interfaz y la voz con Node.
- Al publicar un cambio de v3, correr `node v3/herramientas/version.mjs <número>`; dirección de prueba: https://control-obra-1dt.pages.dev/v3/ (con la diagonal final).
- Al publicar un cambio de v2, subir juntas `VERSION` en `v2/app.js` y `CACHE` en `v2/sw.js` (p. ej. v93 → v94); si no, el celular sigue con la versión vieja.
- `.github/workflows/mantener-supabase.yml`: consulta Supabase cada 3 días para que no se pause.
- `docs/`: `resumen.md` (estado, metas y pendientes), `decisiones.md`, `manual.md` (uso de v2). Al terminar algo importante, actualizar `resumen.md`.
