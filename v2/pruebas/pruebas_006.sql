-- Pruebas de 006: generadores y precios unitarios sobre partidas del presupuesto.
\set ON_ERROR_STOP on
\set QUIET on
\pset tuples_only on
\pset format unaligned
set role authenticated;
select set_config('request.jwt.claim.sub', '11111111-1111-1111-1111-111111111111', false);
\set E '''a0000000-0000-0000-0000-00000000000a'''
\set P '''10000000-0000-0000-0000-000000000001'''
\set PR '''46000000-0000-0000-0000-000000000001'''
\set PA '''56000000-0000-0000-0000-000000000001'''
select coalesce(max(version), 0) + 1 as ver from presupuestos where proyecto_id = :P \gset
select id as muros from conceptos_obra where proyecto_id = :P and nombre = 'Muros' \gset
insert into presupuestos (id, empresa_id, proyecto_id, version, nombre) values (:PR, :E, :P, :ver, 'Con generadores');
insert into partidas (id, empresa_id, presupuesto_id, descripcion, unidad, concepto_id) values (:PA, :E, :PR, 'Muro de block 15 cm', 'm²', :'muros');

-- Generador: 2 muros de 5 × 2.5 m + 1 muro de 3 × 2.5 m = 32.5 m²; sin ancho = no multiplica.
insert into generadores (empresa_id, partida_id, descripcion, piezas, largo, alto) values
  (:E, :PA, 'Eje A y B', 2, 5, 2.5), (:E, :PA, 'Eje 1', 1, 3, 2.5);
select ok((select cantidad_generada = 32.5 and renglones_generador = 2 from v_partidas_detalle where partida_id = :PA), 'generador: 2×5×2.5 + 1×3×2.5 = 32.5 m²');

-- APU: 13 block a $12, 0.3 bulto de cemento a $250, mano de obra $90 por m² = $321.
insert into insumos_apu (empresa_id, partida_id, tipo, descripcion, unidad, cantidad, precio) values
  (:E, :PA, 'material', 'Block 15 cm', 'pza', 13, 12), (:E, :PA, 'material', 'Cemento', 'bulto', 0.3, 250), (:E, :PA, 'mano_obra', 'Albañil', 'm²', 1, 90);
select ok((select pu_apu = 321 and materiales = 231 and mano_obra = 90 from v_partidas_detalle where partida_id = :PA), 'precio unitario: materiales $231 + mano de obra $90 = $321');

-- Pasar generador y APU a la partida: importe = 32.5 × 321 = 10,432.50.
update partidas set cantidad = 32.5, precio_unitario = 321 where id = :PA;
select ok((select importe = 10432.50 from v_partidas_detalle where partida_id = :PA), 'partida: 32.5 m² × $321 = $10,432.50');

-- Al aprobar como base, generadores y APU quedan congelados.
select aprobar_presupuesto(:PR);
select debe_fallar(format($q$insert into generadores (empresa_id, partida_id, piezas, largo) values (%L, %L, 1, 1)$q$, :E, :PA), 'congelado', 'no se agregan generadores a un presupuesto base');
select debe_fallar(format($q$update insumos_apu set precio = 1 where partida_id = %L$q$, :PA), 'congelado', 'no se cambian precios de un APU en presupuesto base');
select ok((select presupuesto_base >= 10432.50 from v_proyecto_finanzas where proyecto_id = :P), 'el presupuesto base del proyecto toma la partida');

select set_config('request.jwt.claim.sub', '22222222-2222-2222-2222-222222222222', false);
select ok((select count(*) = 0 from generadores) and (select count(*) = 0 from insumos_apu) and (select count(*) = 0 from v_partidas_detalle), 'la empresa B no ve generadores ni APU de A');
reset role;
\echo 'TODAS LAS PRUEBAS 006 PASARON'
