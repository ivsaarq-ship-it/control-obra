# Resumen · Control de Obra

## Estado (2026-12-22)
- Sergio usa la v2 en https://control-obra-1dt.pages.dev/v2/. La v3 (interfaz nueva) está en prueba en /v3/, versión 4: registrar gasto en 4 campos, dictado con «Esto entendí», foto del ticket que se lee sola, corregir/cancelar/pagar, raya de la semana y tratos, presupuesto desde Excel, mandar por WhatsApp o Excel, todo funciona sin señal y se sube solo.
- Base: migraciones hasta 028 aplicadas y probadas. Las cifras de la v3 cuadran al centavo con las de la base.
- Pendiente de Sergio: probar /v3/ en su celular y decidir si reemplaza a la v2.

## Estado (2026-11-29)
- v1 (app actual) sigue publicada e intacta. Respaldo del código: versión 3c221e7 en GitHub.
- v2 etapa 1 (base de datos): hecha y probada en base local (33 pruebas). Falta aplicarla en Supabase.
- v2 pantallas: Inicio, Compra rápida (con voz como borrador), Materiales y Cajas en /v2/. Probadas con base simulada; falta probar en tu celular.
- v2 etapa 2 (cajas, préstamos, anticipos, compra rápida, negativos): falta aplicar 002 en Supabase.

## Metas (propuestas, por confirmar)
1. Inversión total por local y concepto sin doble conteo. Medida: una compra de prueba y Tesoro cuadran.
2. Materiales comprado/recibido/usado/existencia. Medida: existencia = movimientos visibles.
3. Captura en celular más rápida que a mano. Medida: registrar un ticket en menos de 1 minuto.

## Pendientes
- P0 · Meta 1 · Correr v2/sql/002_cajas_compra_rapida.sql en Supabase · Sergio.
- P1 · Meta 3 · Probar v2 en el celular · Sergio.
- P1 · Meta 1 · Pantallas: préstamos/anticipos, presupuesto, calendario · Claude.
- P1 · Meta 3 · Boceto de pantallas v2 · Claude.
- P2 · Meta 1 · Caja chica, rayas, terreno y reparto de costos compartidos (etapa 3) · Claude.
- P2 · Meta 1 · Confirmar que los datos de v1 se pueden retirar · Sergio.

## Traspaso 2026-11-29
1) Entró: base de datos v2 (empresa, proyecto, locales, presupuesto congelado, cambios, compras, recepciones, comprobantes, pagos, inventario, historial, seguridad por empresa).
2) Abierto: aplicarla en Supabase; boceto de pantallas.
3) Decisiones: ver decisiones.md.
4) Sigue: boceto y primera pantalla (compra rápida desde el celular).
