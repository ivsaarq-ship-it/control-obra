-- Pruebas de 002: cajas, préstamos, anticipos y compra rápida (después de pruebas.sql).
\set ON_ERROR_STOP on
\set QUIET on
\pset tuples_only on
\pset format unaligned
set role authenticated;
select set_config('request.jwt.claim.sub', '11111111-1111-1111-1111-111111111111', false);
\set E '''a0000000-0000-0000-0000-00000000000a'''
\set P '''10000000-0000-0000-0000-000000000001'''

-- Cajas: capital a caja grande, fondo a caja chica (no es gasto).
insert into cajas (id, empresa_id, nombre, tipo) values
  ('c0000000-0000-0000-0000-000000000001', :E, 'Caja grande', 'grande'),
  ('c0000000-0000-0000-0000-000000000002', :E, 'Caja chica Juan', 'chica');
insert into movimientos_caja (empresa_id, caja_id, tipo, monto, origen) values (:E, 'c0000000-0000-0000-0000-000000000001', 'aportacion', 50000, 'Capital propio');
select ok((select pagado from v_proyecto_finanzas) = 5000, 'una aportación de capital no es gasto de obra');
select registrar_transferencia('c0000000-0000-0000-0000-000000000001', 'c0000000-0000-0000-0000-000000000002', 5000, 'Fondo caja chica', 'd0000000-0000-0000-0000-000000000001');
select registrar_transferencia('c0000000-0000-0000-0000-000000000001', 'c0000000-0000-0000-0000-000000000002', 5000, 'Fondo caja chica', 'd0000000-0000-0000-0000-000000000001');
select ok((select saldo = 45000 from v_cajas_saldo where caja_id = 'c0000000-0000-0000-0000-000000000001')
      and (select saldo = 5000 from v_cajas_saldo where caja_id = 'c0000000-0000-0000-0000-000000000002'),
          'fondo de caja chica: grande 45,000 y chica 5,000 (el reintento no duplica)');
select ok((select pagado from v_proyecto_finanzas) = 5000, 'entregar el fondo de caja chica no cuenta como gasto');

-- Compra rápida desde caja chica: llegó, pago parcial, ticket.
select registrar_compra_rapida(jsonb_build_object(
  'id', 'e0000000-0000-0000-0000-000000000001', 'proyecto_id', :P, 'proveedor_nombre', 'Ferretería Centro',
  'ya_llego', true, 'pago_monto', 400, 'pago_metodo', 'efectivo', 'caja_id', 'c0000000-0000-0000-0000-000000000002',
  'comprobante_tipo', 'ticket', 'comprobante_total', 1000, 'folio', 'T-55',
  'lineas', jsonb_build_array(jsonb_build_object('descripcion', 'Varilla 3/8', 'unidad', 'pza', 'cantidad', 10, 'precio_unitario', 100,
                                                 'es_material', true, 'local_id', '20000000-0000-0000-0000-000000000002'))));
select ok((select comprometido = 1000 and recibido = 1000 and pagado = 400 and por_pagar = 600 and facturado = 1000
             from v_compras_resumen where compra_id = 'e0000000-0000-0000-0000-000000000001'),
          'compra rápida: $1,000 comprometido, recibido y con ticket; pagado $400; por pagar $600');
select ok((select existencia = 10 from v_existencias v join materiales m on m.id = v.material_id where m.nombre = 'Varilla 3/8'),
          'la varilla entra al inventario del Local 2');
select ok((select saldo = 4600 from v_cajas_saldo where caja_id = 'c0000000-0000-0000-0000-000000000002'),
          'caja chica: quedan $4,600 por comprobar');
select ok((select pagado from v_proyecto_finanzas) = 5400, 'el proyecto suma solo el pago real ($5,000 + $400)');
select registrar_compra_rapida(jsonb_build_object('id', 'e0000000-0000-0000-0000-000000000001', 'proyecto_id', :P,
  'pago_monto', 400, 'lineas', jsonb_build_array(jsonb_build_object('descripcion', 'X', 'cantidad', 1, 'precio_unitario', 1))));
select ok((select count(*) = 1 from compras where id = 'e0000000-0000-0000-0000-000000000001')
      and (select pagado from v_proyecto_finanzas) = 5400, 'mandar la misma compra rápida dos veces no duplica');
select ok((select count(*) = 1 from proveedores where nombre = 'Ferretería Centro'), 'el proveedor nuevo se dio de alta una vez');

-- Anticipo a proveedor: pagado antes de recibir.
select registrar_compra_rapida(jsonb_build_object(
  'id', 'e0000000-0000-0000-0000-000000000002', 'proyecto_id', :P, 'proveedor_nombre', 'ferretería centro',
  'pago_monto', 1000, 'caja_id', 'c0000000-0000-0000-0000-000000000001',
  'lineas', jsonb_build_array(jsonb_build_object('descripcion', 'Puerta', 'cantidad', 1, 'precio_unitario', 2000))));
select ok((select anticipo_sin_recibir = 1000 and por_pagar = 1000 from v_compras_resumen where compra_id = 'e0000000-0000-0000-0000-000000000002'),
          'anticipo a proveedor: $1,000 pagados sin recibir; faltan $1,000');
select ok((select count(*) = 1 from proveedores where lower(nombre) = 'ferretería centro'), 'el proveedor no se duplica por mayúsculas');

-- Préstamo a trabajador: sale de la caja, no es gasto; abonos solo a mano.
insert into trabajadores (id, empresa_id, nombre, oficio) values ('f0000000-0000-0000-0000-000000000001', :E, 'Pedro', 'Albañil');
insert into prestamos (id, empresa_id, trabajador_id, proyecto_id, caja_id, monto) values
  ('f1000000-0000-0000-0000-000000000001', :E, 'f0000000-0000-0000-0000-000000000001', :P, 'c0000000-0000-0000-0000-000000000001', 1000);
select ok((select saldo = 1000 from v_prestamos_saldo), 'Pedro debe $1,000');
select ok((select saldo = 43000 from v_cajas_saldo where caja_id = 'c0000000-0000-0000-0000-000000000001'), 'caja grande: 45,000 − 1,000 anticipo proveedor − 1,000 préstamo = 43,000');
select ok((select pagado from v_proyecto_finanzas) = 6400, 'el préstamo no cuenta como gasto de obra');
insert into abonos_prestamo (empresa_id, prestamo_id, monto, forma) values (:E, 'f1000000-0000-0000-0000-000000000001', 300, 'descuento_raya');
insert into abonos_prestamo (empresa_id, prestamo_id, monto, forma, caja_id) values (:E, 'f1000000-0000-0000-0000-000000000001', 200, 'efectivo', 'c0000000-0000-0000-0000-000000000001');
select ok((select saldo = 500 from v_prestamos_saldo), 'abonos de $300 (raya) y $200 (efectivo): debe $500');
select ok((select saldo = 43200 from v_cajas_saldo where caja_id = 'c0000000-0000-0000-0000-000000000001'), 'el abono en efectivo regresa a la caja');
select debe_fallar($$insert into abonos_prestamo (empresa_id, prestamo_id, monto, forma) values ('a0000000-0000-0000-0000-00000000000a', 'f1000000-0000-0000-0000-000000000001', 900, 'descuento_raya')$$,
                   'mayor que lo que debe', 'no se abona más de lo que debe');
do $$ begin
  set constraints all immediate;
  perform debe_fallar($q$insert into movimientos_caja (empresa_id, caja_id, tipo, monto, transferencia_id) values ('a0000000-0000-0000-0000-00000000000a', 'c0000000-0000-0000-0000-000000000001', 'transferencia_salida', 10, gen_random_uuid())$q$,
                      'una salida y una entrada', 'una transferencia a medias se rechaza');
  set constraints all deferred;
end $$;

-- Negativos: reembolso, descuento y caja en rojo (puse de mi bolsa).
insert into pagos (empresa_id, proyecto_id, compra_id, monto, caja_id) values (:E, :P, 'e0000000-0000-0000-0000-000000000002', -200, 'c0000000-0000-0000-0000-000000000001');
select ok((select pagado = 800 from v_compras_resumen where compra_id = 'e0000000-0000-0000-0000-000000000002'), 'reembolso de $200: pagado baja de 1,000 a 800');
select registrar_compra_rapida(jsonb_build_object('id', 'e0000000-0000-0000-0000-000000000003', 'proyecto_id', :P,
  'lineas', jsonb_build_array(jsonb_build_object('descripcion', 'Arena', 'cantidad', 1, 'precio_unitario', 1000),
                              jsonb_build_object('descripcion', 'Descuento', 'cantidad', 1, 'precio_unitario', -100))));
select ok((select comprometido = 900 from v_compras_resumen where compra_id = 'e0000000-0000-0000-0000-000000000003'), 'renglón de descuento −$100: comprometido 900');
select registrar_compra_rapida(jsonb_build_object('id', 'e0000000-0000-0000-0000-000000000004', 'proyecto_id', :P, 'pago_monto', 5000,
  'caja_id', 'c0000000-0000-0000-0000-000000000002', 'lineas', jsonb_build_array(jsonb_build_object('descripcion', 'Grava', 'cantidad', 1, 'precio_unitario', 5000))));
select ok((select saldo = -400 from v_cajas_saldo where caja_id = 'c0000000-0000-0000-0000-000000000002'), 'caja chica en −$400: lo que se puso de la bolsa');
select debe_fallar($$insert into pagos (empresa_id, proyecto_id, monto) values ('a0000000-0000-0000-0000-00000000000a', '10000000-0000-0000-0000-000000000001', 0)$$, 'check', 'un pago de $0 no se acepta');

-- Costo por local: presupuesto base contra comprometido.
select ok((select presupuesto = 30000 and comprometido = 10000 from v_costo_local where local_id = '20000000-0000-0000-0000-000000000001'),
          'Local 1: presupuesto $30,000 y comprometido $10,000');
select ok((select presupuesto = 0 and comprometido = 1000 from v_costo_local where local_id = '20000000-0000-0000-0000-000000000002'),
          'Local 2: sin presupuesto y $1,000 comprometido (la varilla)');

-- Otra empresa no ve cajas ni préstamos.
select set_config('request.jwt.claim.sub', '22222222-2222-2222-2222-222222222222', false);
select ok((select count(*) = 0 from v_costo_local) and (select count(*) = 0 from v_cajas_saldo) and (select count(*) = 0 from v_prestamos_saldo) and (select count(*) = 0 from trabajadores),
          'la empresa B no ve cajas, préstamos ni trabajadores de A');
select debe_fallar($$select registrar_compra_rapida(jsonb_build_object('proyecto_id', '10000000-0000-0000-0000-000000000001', 'lineas', jsonb_build_array(jsonb_build_object('descripcion', 'X', 'cantidad', 1, 'precio_unitario', 1))))$$,
                   'Proyecto no encontrado|row-level security', 'B no puede registrar compras en el proyecto de A');
reset role;
\echo 'TODAS LAS PRUEBAS 002 PASARON'
