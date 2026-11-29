-- Pruebas de 008: tareas e incidencias.
\set ON_ERROR_STOP on
\set QUIET on
\pset tuples_only on
\pset format unaligned
set role authenticated;
select set_config('request.jwt.claim.sub', '11111111-1111-1111-1111-111111111111', false);
\set E '''a0000000-0000-0000-0000-00000000000a'''
\set P '''10000000-0000-0000-0000-000000000001'''
\set T '''48000000-0000-0000-0000-000000000001'''

insert into tareas_obra (id, empresa_id, proyecto_id, tipo, titulo, responsable, prioridad, fecha_limite)
  values (:T, :E, :P, 'incidencia', 'Fuga en tubería del baño', 'Plomero', 'alta', current_date + 2);
select ok((select estado = 'pendiente' and terminada_en is null from tareas_obra where id = :T), 'incidencia nace pendiente');
update tareas_obra set estado = 'hecha' where id = :T;
select ok((select terminada_en is not null from tareas_obra where id = :T), 'al marcarla hecha guarda cuándo se terminó');
update tareas_obra set estado = 'pendiente' where id = :T;
select ok((select terminada_en is null from tareas_obra where id = :T), 'si se reabre, se limpia la fecha de terminada');
select debe_fallar(format($q$insert into tareas_obra (empresa_id, proyecto_id, titulo, prioridad) values (%L, %L, 'x', 'urgente')$q$, :E, :P), 'check', 'prioridad solo alta, media o baja');
select debe_fallar(format($q$delete from tareas_obra where id = %L$q$, :T), '', 'las tareas no se borran (se archivan)');

select set_config('request.jwt.claim.sub', '22222222-2222-2222-2222-222222222222', false);
select ok((select count(*) = 0 from tareas_obra), 'la empresa B no ve tareas de A');
reset role;
\echo 'TODAS LAS PRUEBAS 008 PASARON'
