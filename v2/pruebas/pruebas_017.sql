-- Pruebas de 017: presupuesto por proveedor.
\set ON_ERROR_STOP on
\set QUIET on
\pset tuples_only on
\pset format unaligned
set role authenticated;
select set_config('request.jwt.claim.sub', '11111111-1111-1111-1111-111111111111', false);
\set E '''a0000000-0000-0000-0000-00000000000a'''
\set P '''10000000-0000-0000-0000-000000000001'''
\set G '''c0000000-0000-0000-0000-000000000001'''
\set PV '''b1700000-0000-0000-0000-000000000001'''
\set K '''a1700000-0000-0000-0000-000000000001'''
insert into proveedores (id, empresa_id, nombre, giro, telefono) values (:PV, :E, 'Herrería López', 'herreria', '3312345678');
insert into contratos_proveedor (id, empresa_id, proyecto_id, proveedor_id, presupuesto, clave, extras)
  values (:K, :E, :P, :PV, 20000, '001', '[{"campo":"Plazo","valor":"3 semanas"}]');
select pagado as pagado_antes from v_proyecto_finanzas where proyecto_id = :P \gset
insert into pagos (empresa_id, proyecto_id, monto, metodo, caja_id, contrato_proveedor_id, referencia) values
  (:E, :P, 8000, 'efectivo', :G, :K, 'anticipo'), (:E, :P, 2000, 'transferencia', :G, :K, 'abono');
select ok((select anticipo = 8000 and pagado = 10000 and saldo = 10000 and clave = '001' from v_contratos_proveedor where contrato_id = :K), 'herrero: presupuesto $20,000, anticipo $8,000 + abono $2,000, saldo $10,000');
select ok((select pagado from v_proyecto_finanzas where proyecto_id = :P) = :pagado_antes + 10000, 'los pagos al proveedor cuentan como pagado de la obra');
select debe_fallar(format($q$insert into contratos_proveedor (empresa_id, proyecto_id, proveedor_id) values (%L, %L, %L)$q$, :E, :P, :PV), 'u_contrato_proveedor', 'un proveedor tiene un solo presupuesto por obra');
select set_config('request.jwt.claim.sub', '22222222-2222-2222-2222-222222222222', false);
select ok((select count(*) = 0 from v_contratos_proveedor), 'la empresa B no ve presupuestos de proveedores de A');
reset role;
\echo 'TODAS LAS PRUEBAS 017 PASARON'
