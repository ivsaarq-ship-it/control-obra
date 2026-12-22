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
reset role;
\echo 'TODAS LAS PRUEBAS 026 PASARON'
