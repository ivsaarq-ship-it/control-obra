-- Pruebas de 013: asistencia y raya.
\set ON_ERROR_STOP on
\set QUIET on
\pset tuples_only on
\pset format unaligned
set role authenticated;
select set_config('request.jwt.claim.sub', '11111111-1111-1111-1111-111111111111', false);
\set E '''a0000000-0000-0000-0000-00000000000a'''
\set P '''10000000-0000-0000-0000-000000000001'''
\set W '''f1300000-0000-0000-0000-000000000001'''
insert into trabajadores (id, empresa_id, nombre, oficio, sueldo_diario) values (:W, :E, 'Chuy', 'Peón', 450);
insert into asistencias (empresa_id, proyecto_id, trabajador_id, fecha, valor) values
  (:E, :P, :W, current_date, 1), (:E, :P, :W, current_date - 1, 0.5), (:E, :P, :W, current_date - 2, 0);
select ok((select sum(valor) * 450 = 675 from asistencias where trabajador_id = :W), 'día y medio a $450 = $675');
insert into asistencias (empresa_id, proyecto_id, trabajador_id, fecha, valor) values (:E, :P, :W, current_date, 0.5)
  on conflict (trabajador_id, fecha) do update set valor = excluded.valor;
select ok((select valor = 0.5 from asistencias where trabajador_id = :W and fecha = current_date), 'corregir el día lo cambia, no lo duplica');
select debe_fallar(format($q$insert into asistencias (empresa_id, proyecto_id, trabajador_id, fecha, valor) values (%L, %L, %L, current_date - 5, 0.7)$q$, :E, :P, :W), 'check', 'solo completo, medio día o falta');
insert into contratos_mano_obra (id, empresa_id, proyecto_id, trabajador_id, forma_pago) values ('a1300000-0000-0000-0000-000000000001', :E, :P, :W, 'dia');
insert into pagos_mano_obra (empresa_id, contrato_id, caja_id, tipo, monto) values (:E, 'a1300000-0000-0000-0000-000000000001', 'c0000000-0000-0000-0000-000000000001', 'raya', 450);
select ok((select count(*) = 1 from pagos_mano_obra where tipo = 'raya'), 'se registra el pago de raya');
select set_config('request.jwt.claim.sub', '22222222-2222-2222-2222-222222222222', false);
select ok((select count(*) = 0 from asistencias), 'la empresa B no ve asistencias de A');
reset role;
\echo 'TODAS LAS PRUEBAS 013 PASARON'
