-- Pruebas de 004: personas (contrato de mano de obra, pagos desde caja, avance por pagos vs real, préstamos).
\set ON_ERROR_STOP on
\set QUIET on
\pset tuples_only on
\pset format unaligned
set role authenticated;
select set_config('request.jwt.claim.sub', '11111111-1111-1111-1111-111111111111', false);
\set E '''a0000000-0000-0000-0000-00000000000a'''
\set P '''10000000-0000-0000-0000-000000000001'''
\set G '''c0000000-0000-0000-0000-000000000001'''
\set T '''f4000000-0000-0000-0000-000000000001'''
\set K '''a4000000-0000-0000-0000-000000000001'''

select saldo as saldo_antes from v_cajas_saldo where caja_id = :G \gset
insert into trabajadores (id, empresa_id, nombre, oficio) values (:T, :E, 'Juan Pérez', 'Maestro');
insert into contratos_mano_obra (id, empresa_id, proyecto_id, trabajador_id, forma_pago, monto_contratado)
  values (:K, :E, :P, :T, 'dia', 10000);
insert into pagos_mano_obra (empresa_id, contrato_id, caja_id, tipo, monto) values (:E, :K, :G, 'anticipo', 3000), (:E, :K, :G, 'abono', 1000);

select ok((select pagado = 4000 and falta = 6000 from v_contratos_saldo where contrato_id = :K), 'contrato $10,000: dado $4,000, falta $6,000');
select ok((select avance_pagado = 40 from v_contratos_saldo where contrato_id = :K), 'avance por pagos = 40% (4,000 / 10,000)');
update contratos_mano_obra set avance_real = 25 where id = :K;
select ok((select avance_real = 25 and avance_pagado > avance_real from v_contratos_saldo where contrato_id = :K), 'avance real a mano (25%) queda abajo de lo pagado: se le dio de más');
select ok((select saldo from v_cajas_saldo where caja_id = :G) = :saldo_antes - 4000, 'la caja baja $4,000 con los pagos de mano de obra');

insert into prestamos (empresa_id, trabajador_id, proyecto_id, caja_id, tipo, monto) values (:E, :T, :P, :G, 'prestamo', 1500);
select ok((select prestado = 1500 from v_contratos_saldo where contrato_id = :K), 'préstamo de $1,500 se ve en la persona');

select debe_fallar(format($q$insert into pagos_mano_obra (empresa_id, contrato_id, caja_id, monto) values (%L, %L, %L, 0)$q$, :E, :K, :G), 'check', 'no se aceptan pagos en cero');
select id as pago from pagos_mano_obra where contrato_id = :K and tipo = 'abono' \gset
select debe_fallar(format($q$update pagos_mano_obra set monto = 99 where id = %L$q$, :'pago'), '', 'un pago no se edita, solo se cancela');
update pagos_mano_obra set cancelado_en = now(), motivo_cancelacion = 'error de captura' where id = :'pago';
select ok((select pagado = 3000 from v_contratos_saldo where contrato_id = :K), 'pago cancelado ya no cuenta (dado $3,000)');

select set_config('request.jwt.claim.sub', '22222222-2222-2222-2222-222222222222', false);
select ok((select count(*) = 0 from v_contratos_saldo) and (select count(*) = 0 from pagos_mano_obra), 'la empresa B no ve personas ni pagos de A');
reset role;
\echo 'TODAS LAS PRUEBAS 004 PASARON'
