-- Pruebas de 005: calendario de obra (plan vs real por concepto y proyecto).
\set ON_ERROR_STOP on
\set QUIET on
\pset tuples_only on
\pset format unaligned
set role authenticated;
select set_config('request.jwt.claim.sub', '11111111-1111-1111-1111-111111111111', false);
\set E '''a0000000-0000-0000-0000-00000000000a'''
\set P '''10000000-0000-0000-0000-000000000001'''
select id as cim from conceptos_obra where proyecto_id = :P and nombre = 'Excavación y cimentación' \gset
select id as con from conceptos_obra where proyecto_id = :P and nombre = 'Concreto' \gset

-- Cimentación: plan de 10 días que ya pasó; Concreto: plan de 10 días que empezó hace 4 (hoy es el 5º día = 50%).
update conceptos_obra set inicio_plan = current_date - 20, fin_plan = current_date - 11 where id = :'cim';
update conceptos_obra set inicio_plan = current_date - 4, fin_plan = current_date + 5 where id = :'con';
select ok((select avance_plan = 100 from v_avance_concepto where concepto_id = :'cim'), 'plan ya vencido = 100%');
select ok((select avance_plan = 50 from v_avance_concepto where concepto_id = :'con'), 'día 5 de 10 = 50% planeado');

insert into avances_obra (empresa_id, proyecto_id, concepto_id, fecha, avance, hecho) values
  (:E, :P, :'cim', current_date - 19, 30, 'zanjas'), (:E, :P, :'cim', current_date - 12, 100, 'colado de zapatas'),
  (:E, :P, :'con', current_date - 2, 20, '2 m³'), (:E, :P, :'con', current_date, 40, '2 m³ más');
select ok((select avance_real = 100 and fin_real = current_date - 12 and inicio_real = current_date - 19 from v_avance_concepto where concepto_id = :'cim'),
          'cimentación: terminada el día que llegó a 100% y con fecha de inicio real');
select ok((select avance_real = 40 from v_avance_concepto where concepto_id = :'con'), 'concreto: cuenta el último registro (40%)');
select ok((select avance_real = 70 and avance_plan = 75 and conceptos = 2 from v_avance_proyecto where proyecto_id = :P),
          'proyecto: real 70% vs plan 75% (solo conceptos en programa)');

select id as ultimo from avances_obra where concepto_id = :'con' and avance = 40 \gset
update avances_obra set cancelado_en = now(), motivo_cancelacion = 'mal capturado' where id = :'ultimo';
select ok((select avance_real = 20 from v_avance_concepto where concepto_id = :'con'), 'avance cancelado ya no cuenta (regresa a 20%)');
select debe_fallar(format($q$insert into avances_obra (empresa_id, proyecto_id, concepto_id, avance) values (%L, %L, %L, 120)$q$, :E, :P, :'con'), 'check', 'no se acepta más de 100%');
select debe_fallar(format($q$update conceptos_obra set inicio_plan = current_date, fin_plan = current_date - 1 where id = %L$q$, :'con'), 'check', 'el fin no puede ser antes del inicio');

select set_config('request.jwt.claim.sub', '22222222-2222-2222-2222-222222222222', false);
select ok((select count(*) = 0 from avances_obra) and (select count(*) = 0 from v_avance_proyecto), 'la empresa B no ve avances de A');
reset role;
\echo 'TODAS LAS PRUEBAS 005 PASARON'
