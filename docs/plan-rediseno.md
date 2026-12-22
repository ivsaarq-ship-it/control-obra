# Plan de rediseño · Control de Obra (propuesta, sin código)

Estado: aprobado por Sergio el 21 de diciembre de 2026. Hecho y en la dirección de prueba (`/v3/`): Obras, Tablero (Resumen, Partidas, Gastos y raya, Extras). Sigue: Registrar y corregir gastos; después, subir el Excel.

## Cómo se construye sin romper nada
- La interfaz nueva va en una carpeta aparte (`v3/`). La v97 (`v2/`) sigue funcionando igual hasta que Sergio apruebe el cambio.
- Misma base de datos, misma sesión y mismos datos: lo capturado en una se ve en la otra.
- Las pruebas de la v2 y las de SQL no se tocan. La v3 lleva sus propias pruebas.
- Hoy todo vive en un solo archivo (`v2/app.js`, 2,467 líneas, 20 pantallas). La v3 se parte en datos, piezas y pantallas.

## Las 4 secciones y de dónde sale cada una
| Pantalla nueva | Hoy en la app | Datos que ya existen |
|---|---|---|
| Obras (tarjetas) | `pantallaProyectos`, `pantallaNuevoProyecto`, `selectorProyectos` | `proyectos`, `v_proyecto_finanzas`, `v_costo_concepto`, `v_avance_concepto`, última foto de `fotos_obra` |
| Tablero · Resumen | `pantallaInicio`, `pantallaUtilidad`, `tiraUtilidad` | `presupuestos`, `cambios`, `compras`, `pagos_mano_obra`, `proyectos.precio_venta` |
| Tablero · Partidas | `pantallaGeneradores`, `pantallaAvance`, `conceptoDesplegable`, `gastosDeConcepto` | `partidas`, `conceptos_obra`, `avances_obra`, `fotos_obra` |
| Tablero · Gastos y raya | `pantallaPagos`, `pantallaProveedores`, `pantallaBitacora`, `tarjetaPersonal`, `pantallaMateriales` | `compras`, `compra_lineas`, `pagos`, `pagos_mano_obra`, `asistencias` |
| Tablero · Extras | tarjeta «Cambios a presupuesto» | `cambios` |
| Gastos y Raya (todas las obras) | lo mismo, sin filtrar por obra | lo mismo |
| Extras / Cambios (todas las obras) | lo mismo, sin filtrar por obra | `cambios` |
| Botón + Registrar | `abrirHoja`, `pantallaCompra`, `subirFoto`, voz (`voz.js`) | inserta en las tablas de arriba |

Se guardan en un menú «Más» (engrane): calendario, planos, permisos, reporte PDF, cajas, préstamos, tareas.
Salen de la vista (los datos no se borran): inventario de materiales, proveedores por oficio, corte del día, bloque «Módulos», botones flotantes de lápiz y micrófono, aviso «anticipos sin recibir».

## Decisiones de diseño
1. «Partida» en pantalla = capítulo del Excel (6 en Kalli). Los 21 renglones se ven y se editan al abrirla. Así el menú del botón + es corto.
2. Dos barras por partida: dinero usado y avance físico. Verde hasta 90 %, amarillo de 90 a 100 % o si el dinero va 10 puntos arriba del avance, rojo si se pasó.
3. Un anticipo es dinero que salió, no avance de obra.
4. Avance general = ponderado por el dinero de cada partida.
5. Categorías de la gráfica: Materiales = compras; Mano de obra = raya por día o semana; Subcontratos = destajos y contratos de proveedor; Extras = cambios aprobados.
6. Registrar: 4 campos (monto, concepto, partida, foto) y arriba un selector Gasto / Raya / Anticipo / Finiquito que inicia en Gasto. Fecha, hora y «Mi bolsa» van solos.
7. Editar: se corrige directo en pantalla. Por dentro se cancela el registro con motivo y se crea el corregido, porque la base no deja editar pagos. El historial queda completo.
8. Subir Excel: se reutiliza el lector que ya existe para presupuestos de proveedor (`leerArchivoPresupuesto`), con vista previa antes de guardar. Falta que reconozca los capítulos.
9. Editar el presupuesto ya congelado crea una versión nueva sola (`nueva_version_presupuesto`), sin que Sergio lo note.
10. No se pide precio de venta. La utilidad se lee como lo que queda del presupuesto (Excel más extras aprobados).

## Cambios a la base
- Hecho (026): `cambios.cobrado_en`, la fecha de cobro. «Cobrado» es un extra aprobado con fecha; las sumas no cambian.

## Orden
1. Obras + navegación. 2. Partidas con panel lateral. 3. Botón Registrar. 4. Gastos y raya. 5. Subir y editar Excel. 6. Resumen. 7. Extras. 8. Mandar en Excel. 9. Prueba de Sergio y cambio de la v2 a la v3.
Leer el ticket con foto y dictar con IA van después: necesitan un servicio con costo por uso.
