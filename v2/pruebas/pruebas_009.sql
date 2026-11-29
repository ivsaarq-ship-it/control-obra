-- Pruebas de 009: planos con control de versiones.
\set ON_ERROR_STOP on
\set QUIET on
\pset tuples_only on
\pset format unaligned
set role authenticated;
select set_config('request.jwt.claim.sub', '11111111-1111-1111-1111-111111111111', false);
\set E '''a0000000-0000-0000-0000-00000000000a'''
\set P '''10000000-0000-0000-0000-000000000001'''

insert into planos_obra (empresa_id, proyecto_id, nombre, ruta, archivo_nombre) values (:E, :P, 'Planta arquitectónica', 'a0000000-0000-0000-0000-00000000000a/p/1.pdf', 'planta.pdf');
insert into planos_obra (empresa_id, proyecto_id, nombre, ruta, notas) values (:E, :P, ' planta arquitectónica ', 'a0000000-0000-0000-0000-00000000000a/p/2.pdf', 'se movió el baño');
insert into planos_obra (empresa_id, proyecto_id, nombre, disciplina, ruta) values (:E, :P, 'Estructural losa', 'estructural', 'a0000000-0000-0000-0000-00000000000a/p/3.pdf');
select ok((select max(version) = 2 from planos_obra where lower(nombre) = 'planta arquitectónica'), 'el mismo plano (sin importar mayúsculas/espacios) sube como versión 2');
select ok((select count(*) = 2 from v_planos_vigentes where proyecto_id = :P), 'vigentes: solo la última versión de cada plano');
select ok((select version = 2 and versiones = 2 and notas = 'se movió el baño' from v_planos_vigentes where lower(nombre) = 'planta arquitectónica'), 'vigente: versión 2 con qué cambió');
select id as v2 from planos_obra where lower(nombre) = 'planta arquitectónica' and version = 2 \gset
update planos_obra set cancelado_en = now(), motivo_cancelacion = 'se subió por error' where id = :'v2';
select ok((select version = 1 from v_planos_vigentes where lower(nombre) = 'planta arquitectónica'), 'si se cancela la v2, vuelve a estar vigente la v1');
select debe_fallar(format($q$insert into planos_obra (empresa_id, proyecto_id, nombre, ruta) values (%L, %L, 'x', 'otra/x.pdf')$q$, :E, :P), 'carpeta de la empresa', 'el archivo debe ir en la carpeta de su empresa');

select set_config('request.jwt.claim.sub', '22222222-2222-2222-2222-222222222222', false);
select ok((select count(*) = 0 from planos_obra) and (select count(*) = 0 from v_planos_vigentes), 'la empresa B no ve planos de A');
reset role;
\echo 'TODAS LAS PRUEBAS 009 PASARON'
