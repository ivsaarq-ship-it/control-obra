-- Pruebas de 012: trámites de gobierno.
\set ON_ERROR_STOP on
\set QUIET on
\pset tuples_only on
\pset format unaligned
set role authenticated;
select set_config('request.jwt.claim.sub', '11111111-1111-1111-1111-111111111111', false);
\set E '''a0000000-0000-0000-0000-00000000000a'''
\set P '''10000000-0000-0000-0000-000000000001'''
\set TR '''4c000000-0000-0000-0000-000000000001'''
insert into tramites_obra (id, empresa_id, proyecto_id, tipo, estado, dependencia, folio, fecha_vencimiento, costo)
  values (:TR, :E, :P, 'licencia', 'aprobado', 'Desarrollo Urbano', 'LC-123', current_date + 180, 8500);
select ok((select estado = 'aprobado' and folio = 'LC-123' from tramites_obra where id = :TR), 'licencia de construcción con folio y vencimiento');
select debe_fallar(format($q$insert into tramites_obra (empresa_id, proyecto_id, tipo) values (%L, %L, 'licencia')$q$, :E, :P), 'u_tramites_tipo', 'no se duplica el mismo trámite en la obra');
insert into tramites_obra (empresa_id, proyecto_id, tipo, nombre) values (:E, :P, 'otro', 'Permiso de vecinos'), (:E, :P, 'otro', 'Permiso de grúa');
select ok((select count(*) = 2 from tramites_obra where tipo = 'otro'), '"otro" sí permite varios');
insert into planos_obra (empresa_id, proyecto_id, nombre, disciplina, ruta, tramite_id)
  values (:E, :P, 'Licencia de construcción', 'permiso', 'a0000000-0000-0000-0000-00000000000a/p/lic.jpg', :TR);
select ok((select count(*) = 1 from planos_obra where tramite_id = :TR), 'la foto del permiso queda ligada al trámite');
select set_config('request.jwt.claim.sub', '22222222-2222-2222-2222-222222222222', false);
select ok((select count(*) = 0 from tramites_obra), 'la empresa B no ve trámites de A');
reset role;
\echo 'TODAS LAS PRUEBAS 012 PASARON'
