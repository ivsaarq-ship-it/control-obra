-- Pruebas de 003: m², conceptos por etapa y costo por concepto/etapa/m².
\set ON_ERROR_STOP on
\set QUIET on
\pset tuples_only on
\pset format unaligned
set role authenticated;
select set_config('request.jwt.claim.sub', '11111111-1111-1111-1111-111111111111', false);
\set P '''10000000-0000-0000-0000-000000000001'''
update proyectos set m2_construccion = 100 where id = :P;
select ok(sembrar_conceptos(:P) = 23 and sembrar_conceptos(:P) = 0, 'se crean 23 conceptos de inicio una sola vez');
select id as concreto from conceptos_obra where nombre = 'Concreto' \gset
select id as pintura from conceptos_obra where nombre = 'Pintura' \gset
select registrar_compra_rapida(jsonb_build_object('id', 'e3000000-0000-0000-0000-000000000001', 'proyecto_id', :P,
  'lineas', jsonb_build_array(jsonb_build_object('descripcion', 'Concreto f''c 200', 'cantidad', 2, 'precio_unitario', 500, 'concepto_id', :'concreto'),
                              jsonb_build_object('descripcion', 'Vinílica', 'cantidad', 1, 'precio_unitario', 500, 'concepto_id', :'pintura'))));
select ok((select costo = 1000 and costo_m2 = 10 from v_costo_concepto where concepto = 'Concreto'), 'Concreto: $1,000 = $10 por m²');
select ok((select costo = 500 and costo_m2 = 5 from v_costo_etapa where etapa = 'obra_blanca'), 'obra blanca: $500 = $5 por m²');
select ok((select costo = 1000 from v_costo_etapa where etapa = 'obra_negra'), 'obra negra suma sus conceptos: $1,000');
select ok((select count(*) = 1 from v_costo_concepto where concepto = 'Sin concepto' and costo > 0), 'lo que no tiene concepto se ve aparte como "Sin concepto"');
select ok((select sum(costo) from v_costo_concepto) = (select comprometido from v_proyecto_finanzas where proyecto_id = :P),
          'la suma por concepto cuadra con el comprometido del proyecto (sin doble conteo)');
insert into proyectos (id, empresa_id, nombre) values ('10000000-0000-0000-0000-000000000002', 'a0000000-0000-0000-0000-00000000000a', 'Otro');
select sembrar_conceptos('10000000-0000-0000-0000-000000000002');
select id as ajeno from conceptos_obra where proyecto_id = '10000000-0000-0000-0000-000000000002' and nombre = 'Concreto' \gset
select debe_fallar(format($q$select registrar_compra_rapida(jsonb_build_object('proyecto_id', '10000000-0000-0000-0000-000000000001', 'lineas', jsonb_build_array(jsonb_build_object('descripcion', 'X', 'cantidad', 1, 'precio_unitario', 1, 'concepto_id', %L))))$q$, :'ajeno'),
                   'no es de este proyecto', 'no se usa un concepto de otro proyecto');
select set_config('request.jwt.claim.sub', '22222222-2222-2222-2222-222222222222', false);
select ok((select count(*) = 0 from conceptos_obra) and (select count(*) = 0 from v_costo_concepto), 'la empresa B no ve conceptos ni costos de A');
reset role;
\echo 'TODAS LAS PRUEBAS 003 PASARON'
