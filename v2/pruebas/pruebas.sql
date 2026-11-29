-- Pruebas del núcleo (se corren en Postgres local con entorno.sql + 001_base.sql).
\set ON_ERROR_STOP on
\set QUIET on
\pset tuples_only on
\pset format unaligned
set client_min_messages = notice;

-- ── Usuario A crea su empresa y su proyecto ──
set role authenticated;
select set_config('request.jwt.claim.sub', '11111111-1111-1111-1111-111111111111', false);

insert into empresas (id, nombre) values ('a0000000-0000-0000-0000-00000000000a', 'Empresa A');
insert into proyectos (id, empresa_id, nombre) values ('10000000-0000-0000-0000-000000000001', 'a0000000-0000-0000-0000-00000000000a', 'Locales de prueba');
insert into locales (id, empresa_id, proyecto_id, nombre, area_m2) values
  ('20000000-0000-0000-0000-000000000001', 'a0000000-0000-0000-0000-00000000000a', '10000000-0000-0000-0000-000000000001', 'Local 1', 60),
  ('20000000-0000-0000-0000-000000000002', 'a0000000-0000-0000-0000-00000000000a', '10000000-0000-0000-0000-000000000001', 'Local 2', 40);
insert into materiales (id, empresa_id, nombre, unidad) values ('30000000-0000-0000-0000-000000000001', 'a0000000-0000-0000-0000-00000000000a', 'Cemento', 'bulto');
insert into proveedores (id, empresa_id, nombre) values ('60000000-0000-0000-0000-000000000001', 'a0000000-0000-0000-0000-00000000000a', 'Proveedor prueba');

select ok((select count(*) = 1 from empresa_miembros where rol = 'dueno'), 'quien crea la empresa queda como dueño');

-- ── Presupuesto base congelado ──
insert into presupuestos (id, empresa_id, proyecto_id, version) values ('40000000-0000-0000-0000-000000000001', 'a0000000-0000-0000-0000-00000000000a', '10000000-0000-0000-0000-000000000001', 1);
insert into partidas (id, empresa_id, presupuesto_id, local_id, descripcion, unidad, cantidad, precio_unitario) values
  ('50000000-0000-0000-0000-000000000001', 'a0000000-0000-0000-0000-00000000000a', '40000000-0000-0000-0000-000000000001', '20000000-0000-0000-0000-000000000001', 'Firme de concreto', 'm2', 100, 280);
select aprobar_presupuesto('40000000-0000-0000-0000-000000000001');
select ok((select presupuesto_base = 28000 from v_proyecto_finanzas), 'presupuesto base = $28,000');
select debe_fallar($$update partidas set precio_unitario = 300 where id = '50000000-0000-0000-0000-000000000001'$$, 'congelado', 'cambiar un precio no altera el presupuesto base');
select debe_fallar($$delete from partidas where id = '50000000-0000-0000-0000-000000000001'$$, 'congelado', 'no se quitan partidas del base');
select ok((select presupuesto_base = 28000 from v_proyecto_finanzas), 'el base sigue en $28,000');

-- Nueva versión: se edita como borrador; el base no cambia hasta aprobarla.
select nueva_version_presupuesto('40000000-0000-0000-0000-000000000001') as v2 \gset
update partidas set precio_unitario = 300 where presupuesto_id = :'v2';
select ok((select presupuesto_base = 28000 from v_proyecto_finanzas), 'editar la versión 2 no cambia el base vigente');
select aprobar_presupuesto(:'v2');
select ok((select presupuesto_base = 30000 from v_proyecto_finanzas), 'al aprobar la versión 2, el base es $30,000');
select ok((select estado = 'reemplazado' from presupuestos where version = 1), 'la versión 1 queda guardada como reemplazada');
-- Para el resto de pruebas, la partida vigente es la de la versión 2.
select id as partida from partidas where presupuesto_id = :'v2' \gset

-- ── Cambios: pendientes separados de aprobados ──
insert into cambios (empresa_id, proyecto_id, tipo, descripcion, importe, estado) values
  ('a0000000-0000-0000-0000-00000000000a', '10000000-0000-0000-0000-000000000001', 'extra', 'Muro extra', 5000, 'pendiente');
insert into cambios (id, empresa_id, proyecto_id, tipo, descripcion, importe) values
  ('90000000-0000-0000-0000-000000000001', 'a0000000-0000-0000-0000-00000000000a', '10000000-0000-0000-0000-000000000001', 'extra', 'Ventana', 2000);
update cambios set estado = 'aprobado' where id = '90000000-0000-0000-0000-000000000001';
select ok((select cambios_aprobados = 2000 and cambios_pendientes = 5000 and presupuesto_vigente = 32000 from v_proyecto_finanzas),
          'cambio pendiente no se mezcla con aprobados (vigente = base + aprobados)');
select debe_fallar($$update cambios set importe = 9000 where id = '90000000-0000-0000-0000-000000000001'$$, 'ya no se modifica', 'un cambio aprobado no se edita');

-- ── Compra de $10,000: dos entregas, una factura, dos pagos ──
insert into compras (id, empresa_id, proyecto_id, proveedor_id, folio) values
  ('70000000-0000-0000-0000-000000000001', 'a0000000-0000-0000-0000-00000000000a', '10000000-0000-0000-0000-000000000001', '60000000-0000-0000-0000-000000000001', 'OC-1');
insert into compra_lineas (id, empresa_id, compra_id, material_id, descripcion, unidad, cantidad, precio_unitario, local_id, partida_id) values
  ('71000000-0000-0000-0000-000000000001', 'a0000000-0000-0000-0000-00000000000a', '70000000-0000-0000-0000-000000000001', '30000000-0000-0000-0000-000000000001', 'Cemento', 'bulto', 100, 100, '20000000-0000-0000-0000-000000000001', :'partida');
insert into recepciones (empresa_id, compra_linea_id, cantidad) values
  ('a0000000-0000-0000-0000-00000000000a', '71000000-0000-0000-0000-000000000001', 60),
  ('a0000000-0000-0000-0000-00000000000a', '71000000-0000-0000-0000-000000000001', 40);
insert into documentos (empresa_id, compra_id, tipo, folio, total) values
  ('a0000000-0000-0000-0000-00000000000a', '70000000-0000-0000-0000-000000000001', 'factura_cfdi', 'F-1', 10000);
insert into pagos (id, empresa_id, proyecto_id, compra_id, monto, metodo) values
  ('80000000-0000-0000-0000-000000000001', 'a0000000-0000-0000-0000-00000000000a', '10000000-0000-0000-0000-000000000001', '70000000-0000-0000-0000-000000000001', 5000, 'transferencia'),
  ('80000000-0000-0000-0000-000000000002', 'a0000000-0000-0000-0000-00000000000a', '10000000-0000-0000-0000-000000000001', '70000000-0000-0000-0000-000000000001', 5000, 'efectivo');
select ok((select comprometido = 10000 and recibido = 10000 and facturado = 10000 and pagado = 10000 and por_pagar = 0 from v_compras_resumen),
          'compra $10,000 con 2 entregas, 1 factura y 2 pagos: cada cifra es $10,000');
select ok((select pagado = 10000 and comprometido = 10000 from v_proyecto_finanzas), 'el proyecto muestra $10,000 pagados, no $30,000');

-- Reintento de red: el mismo pago (mismo id) no se duplica.
insert into pagos (id, empresa_id, proyecto_id, compra_id, monto) values
  ('80000000-0000-0000-0000-000000000002', 'a0000000-0000-0000-0000-00000000000a', '10000000-0000-0000-0000-000000000001', '70000000-0000-0000-0000-000000000001', 5000)
  on conflict (id) do nothing;
select ok((select pagado = 10000 from v_proyecto_finanzas), 'un reintento del mismo pago no duplica');

-- ── Devolución ──
insert into recepciones (empresa_id, compra_linea_id, tipo, cantidad) values ('a0000000-0000-0000-0000-00000000000a', '71000000-0000-0000-0000-000000000001', 'devolucion', 10);
select ok((select recibido_neto = 90 and existencia = 90 from v_existencias), 'una devolución reduce lo recibido y la existencia (100 → 90)');
select ok((select recibido = 9000 from v_compras_resumen), 'el valor recibido baja a $9,000');
select debe_fallar($$insert into recepciones (empresa_id, compra_linea_id, tipo, cantidad) values ('a0000000-0000-0000-0000-00000000000a', '71000000-0000-0000-0000-000000000001', 'devolucion', 500)$$,
                   'solo has recibido', 'no se devuelve más de lo recibido');

-- ── Consumo ligado a local y partida ──
insert into movimientos_inventario (empresa_id, proyecto_id, material_id, local_id, partida_id, tipo, cantidad) values
  ('a0000000-0000-0000-0000-00000000000a', '10000000-0000-0000-0000-000000000001', '30000000-0000-0000-0000-000000000001', '20000000-0000-0000-0000-000000000001', :'partida', 'consumo', 30);
select ok((select existencia = 60 and consumido = 30 from v_existencias where local_id = '20000000-0000-0000-0000-000000000001'),
          'un consumo descuenta del saldo (90 → 60) y queda ligado a local y partida');
select debe_fallar($$insert into movimientos_inventario (empresa_id, proyecto_id, material_id, local_id, tipo, cantidad) values ('a0000000-0000-0000-0000-00000000000a', '10000000-0000-0000-0000-000000000001', '30000000-0000-0000-0000-000000000001', '20000000-0000-0000-0000-000000000001', 'consumo', 1000)$$,
                   'No hay suficiente', 'no se consume más de lo que hay');

-- ── Traspaso entre locales ──
select registrar_traspaso('10000000-0000-0000-0000-000000000001', '30000000-0000-0000-0000-000000000001',
                          '20000000-0000-0000-0000-000000000001', '20000000-0000-0000-0000-000000000002', 20, 'Se ocupa en Local 2');
select ok((select existencia = 40 from v_existencias where local_id = '20000000-0000-0000-0000-000000000001')
      and (select existencia = 20 from v_existencias where local_id = '20000000-0000-0000-0000-000000000002'),
          'traspaso: Local 1 baja a 40 y Local 2 sube a 20');
select ok((select sum(existencia) = 60 and sum(consumido) = 30 and sum(comprado) = 100 from v_existencias)
      and (select comprometido = 10000 from v_proyecto_finanzas),
          'el traspaso no es compra nueva ni consumo doble (total 60, consumido 30, comprado 100)');
do $$ begin
  set constraints all immediate;
  perform debe_fallar($q$insert into movimientos_inventario (empresa_id, proyecto_id, material_id, local_id, tipo, cantidad, traspaso_id) values ('a0000000-0000-0000-0000-00000000000a', '10000000-0000-0000-0000-000000000001', '30000000-0000-0000-0000-000000000001', '20000000-0000-0000-0000-000000000001', 'traspaso_salida', 5, gen_random_uuid())$q$,
                      'salida y una entrada', 'un traspaso a medias se rechaza');
  set constraints all deferred;
end $$;

-- ── Correcciones: cancelar con motivo, nunca borrar ──
select debe_fallar($$update pagos set monto = 4000 where id = '80000000-0000-0000-0000-000000000001'$$, 'no se edita', 'un pago no se edita');
select debe_fallar($$update pagos set cancelado_en = now() where id = '80000000-0000-0000-0000-000000000001'$$, 'no se edita', 'cancelar exige motivo');
select debe_fallar($$delete from pagos where id = '80000000-0000-0000-0000-000000000001'$$, 'No se borra|permission denied', 'un pago no se borra');
select debe_fallar($$delete from proyectos$$, 'No se borra|permission denied', 'un proyecto no se borra');
update pagos set cancelado_en = now(), motivo_cancelacion = 'Se capturó dos veces' where id = '80000000-0000-0000-0000-000000000001';
select ok((select pagado = 5000 and por_pagar = 5000 from v_compras_resumen), 'pago cancelado: pagado $5,000 y por pagar $5,000');
select ok((select count(*) = 1 from historial where tabla = 'pagos' and accion = 'update'
            and (antes->>'cancelado_en') is null and (despues->>'motivo_cancelacion') = 'Se capturó dos veces'),
          'el historial guarda el valor anterior y el nuevo');
select debe_fallar($$update compras set estado = 'cancelada', motivo_cancelacion = 'x' where id = '70000000-0000-0000-0000-000000000001'$$,
                   'Cancela primero', 'no se cancela una compra con pagos o recepciones vigentes');

-- ── IVA: precios antes de IVA ──
insert into compras (id, empresa_id, proyecto_id, precios_incluyen_iva) values
  ('70000000-0000-0000-0000-000000000002', 'a0000000-0000-0000-0000-00000000000a', '10000000-0000-0000-0000-000000000001', false);
insert into compra_lineas (empresa_id, compra_id, descripcion, cantidad, precio_unitario) values
  ('a0000000-0000-0000-0000-00000000000a', '70000000-0000-0000-0000-000000000002', 'Renta de revolvedora', 1, 1000);
select ok((select comprometido = 1160 from v_compras_resumen where compra_id = '70000000-0000-0000-0000-000000000002'), 'precio antes de IVA: $1,000 + IVA = $1,160 comprometido');

-- ── Importación repetida ──
insert into importaciones (empresa_id, proyecto_id, tipo, huella, archivo_nombre) values
  ('a0000000-0000-0000-0000-00000000000a', '10000000-0000-0000-0000-000000000001', 'gastos', 'abc123', 'tesoro.csv');
select debe_fallar($$insert into importaciones (empresa_id, proyecto_id, tipo, huella) values ('a0000000-0000-0000-0000-00000000000a', '10000000-0000-0000-0000-000000000001', 'gastos', 'abc123')$$,
                   'duplicate key', 'el mismo archivo no se importa dos veces');

-- ── Otra empresa no ve ni toca nada de A ──
select set_config('request.jwt.claim.sub', '22222222-2222-2222-2222-222222222222', false);
insert into empresas (id, nombre) values ('b0000000-0000-0000-0000-00000000000b', 'Empresa B');
select ok((select count(*) = 0 from proyectos) and (select count(*) = 0 from pagos) and (select count(*) = 0 from v_proyecto_finanzas)
      and (select count(*) = 0 from historial where empresa_id = 'a0000000-0000-0000-0000-00000000000a'),
          'la empresa B no ve datos de la empresa A');
select debe_fallar($$insert into locales (empresa_id, proyecto_id, nombre) values ('a0000000-0000-0000-0000-00000000000a', '10000000-0000-0000-0000-000000000001', 'Intruso')$$,
                   'row-level security', 'B no puede escribir en la empresa A');
select debe_fallar($$insert into locales (empresa_id, proyecto_id, nombre) values ('b0000000-0000-0000-0000-00000000000b', '10000000-0000-0000-0000-000000000001', 'Intruso')$$,
                   'foreign key', 'B no puede colgar datos de un proyecto de A');
with u as (update pagos set notas = 'x' returning 1) select ok((select count(*) from u) = 0, 'B no puede modificar pagos de A');

-- Sin sesión no se ve nada.
reset role;
set role anon;
select debe_fallar($$select * from proyectos$$, 'permission denied', 'sin sesión no se ve nada');
reset role;
\echo 'TODAS LAS PRUEBAS PASARON'
