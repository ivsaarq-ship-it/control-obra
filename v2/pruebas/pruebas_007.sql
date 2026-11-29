-- Pruebas de 007: registro de fotos de obra.
\set ON_ERROR_STOP on
\set QUIET on
\pset tuples_only on
\pset format unaligned
set role authenticated;
select set_config('request.jwt.claim.sub', '11111111-1111-1111-1111-111111111111', false);
\set E '''a0000000-0000-0000-0000-00000000000a'''
\set P '''10000000-0000-0000-0000-000000000001'''
select id as con from conceptos_obra where proyecto_id = :P and nombre = 'Concreto' \gset

insert into fotos_obra (empresa_id, proyecto_id, tipo, concepto_id, ruta, nota)
  values (:E, :P, 'avance', :'con', 'a0000000-0000-0000-0000-00000000000a/10000000-0000-0000-0000-000000000001/f1.jpg', 'colado de losa');
select ok((select count(*) = 1 from fotos_obra where concepto_id = :'con' and tipo = 'avance'), 'foto de avance queda ligada al concepto');
select debe_fallar(format($q$insert into fotos_obra (empresa_id, proyecto_id, ruta) values (%L, %L, 'otra-empresa/x.jpg')$q$, :E, :P), 'carpeta de la empresa', 'la foto debe ir en la carpeta de su empresa');
select debe_fallar(format($q$insert into fotos_obra (empresa_id, proyecto_id, tipo, ruta) values (%L, %L, 'selfie', %L)$q$, :E, :P, 'a0000000-0000-0000-0000-00000000000a/x.jpg'), 'check', 'solo tipos avance, ticket o incidencia');

select set_config('request.jwt.claim.sub', '22222222-2222-2222-2222-222222222222', false);
select ok((select count(*) = 0 from fotos_obra), 'la empresa B no ve fotos de A');
reset role;
\echo 'TODAS LAS PRUEBAS 007 PASARON'
