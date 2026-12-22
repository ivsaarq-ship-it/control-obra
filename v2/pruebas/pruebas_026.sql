-- Pruebas de 026: extras cobrados.
\set ON_ERROR_STOP on
\set QUIET on
\pset tuples_only on
\pset format unaligned
set role authenticated;
select set_config('request.jwt.claim.sub', '11111111-1111-1111-1111-111111111111', false);
\set E '''a0000000-0000-0000-0000-00000000000a'''
\set P '''10000000-0000-0000-0000-000000000001'''
\set X '''a2600000-0000-0000-0000-000000000001'''
select cambios_aprobados as antes from v_proyecto_finanzas where proyecto_id = :P \gset
insert into cambios (id, empresa_id, proyecto_id, tipo, descripcion, importe) values (:X, :E, :P, 'extra', 'Barda extra', 5000);
select debe_fallar(format($q$update cambios set cobrado_en = current_date where id = %L$q$, :X), 'cambios_cobrado_aprobado', 'un extra pendiente no se puede marcar cobrado');
update cambios set estado = 'aprobado' where id = :X;
update cambios set cobrado_en = current_date where id = :X;
select ok((select cobrado_en = current_date and estado = 'aprobado' from cambios where id = :X), 'un extra aprobado se marca cobrado con fecha');
select ok((select cambios_aprobados from v_proyecto_finanzas where proyecto_id = :P) = :antes + 5000, 'cobrar no cambia el presupuesto vigente');
update cambios set cobrado_en = null where id = :X;
select ok((select cobrado_en is null from cambios where id = :X), 'se puede quitar la marca de cobrado');
-- Lo que hace la interfaz nueva: extra ya aprobado, descuento, decidir y avance.
insert into cambios (empresa_id, proyecto_id, tipo, descripcion, importe, estado, decidido_en) values (:E, :P, 'extra', 'Ya aprobado', 1000, 'aprobado', now());
insert into cambios (id, empresa_id, proyecto_id, tipo, descripcion, importe, estado) values ('a2600000-0000-0000-0000-000000000002', :E, :P, 'reduccion', 'Descuento', -300, 'pendiente');
update cambios set estado = 'aprobado' where id = 'a2600000-0000-0000-0000-000000000002';
select ok((select cambios_aprobados from v_proyecto_finanzas where proyecto_id = :P) = :antes + 5700, 'extra aprobado suma y descuento aprobado resta');
select debe_fallar($q$update cambios set estado = 'rechazado' where id = 'a2600000-0000-0000-0000-000000000002'$q$, 'ya no se modifica', 'un extra decidido ya no cambia de estatus');
select id as k from conceptos_obra where proyecto_id = :P limit 1 \gset
insert into avances_obra (empresa_id, proyecto_id, concepto_id, fecha, avance) values (:E, :P, :'k', current_date, 35);
select ok((select avance_real = 35 from v_avance_concepto where concepto_id = :'k'), 'el avance guardado hoy es el que se ve');
insert into avances_obra (empresa_id, proyecto_id, concepto_id, fecha, avance, creado_en) values (:E, :P, :'k', current_date, 20, now() + interval '1 second');
select ok((select avance_real = 20 from v_avance_concepto where concepto_id = :'k'), 'si se corrige el mismo día, vale el último');
reset role;
\echo 'TODAS LAS PRUEBAS 026 PASARON'
