-- Pruebas de 028: registrar, corregir, cancelar, pagar y presupuesto completo.
\set ON_ERROR_STOP on
\set QUIET on
\pset tuples_only on
\pset format unaligned
set role authenticated;
select set_config('request.jwt.claim.sub', '11111111-1111-1111-1111-111111111111', false);
\set E '''a0000000-0000-0000-0000-00000000000a'''
\set P '''a2800000-0000-0000-0000-000000000001'''
insert into proyectos (id, empresa_id, nombre) values (:P, :E, 'Obra 028');
insert into cajas (empresa_id, nombre, tipo) values (:E, 'Mi bolsa', 'chica');
create or replace function pg_temp.j(a text) returns jsonb language sql as $$ select a::jsonb || '{"proyecto_id":"a2800000-0000-0000-0000-000000000001"}' $$;
create or replace function pg_temp.gastado() returns numeric language sql as $$ select coalesce(sum(costo), 0) from v_costo_concepto where proyecto_id = 'a2800000-0000-0000-0000-000000000001' $$;

-- ── Presupuesto desde el Excel ──
select guardar_presupuesto(pg_temp.j('{"id":"b2800000-0000-0000-0000-000000000001","nombre":"Kalli","capitulos":[{"nombre":"Preliminares","partidas":[{"clave":"1.1","texto":"Trazo","unidad":"m2","cantidad":10,"pu":100},{"clave":"1.2","texto":"Limpieza","cantidad":1,"pu":500}]},{"nombre":"Estructura ","partidas":[{"clave":"2.1","texto":"Columna","unidad":"pza","cantidad":2,"pu":2500.50}]}]}')) as v1 \gset
select ok((select presupuesto_base = 6501 from v_proyecto_finanzas where proyecto_id = :P), 'presupuesto: queda como base con su total');
select ok((select string_agg(nombre, '|' order by orden) = 'Preliminares|Estructura' from conceptos_obra where proyecto_id = :P), 'presupuesto: cada capítulo crea su partida, sin espacios de más');
select ok((select string_agg(clave, ',' order by orden) = '1.1,1.2,2.1' and count(distinct concepto_id) = 2 from partidas where presupuesto_id = :'v1'), 'presupuesto: respeta el orden y liga cada renglón a su capítulo');
select ok(guardar_presupuesto(pg_temp.j('{"id":"b2800000-0000-0000-0000-000000000001","capitulos":[]}')) = :'v1' and (select count(*) = 1 from presupuestos where proyecto_id = :P), 'presupuesto: reintentar no duplica');
select id as estr from conceptos_obra where proyecto_id = :P and nombre = 'Estructura' \gset
select id as prel from conceptos_obra where proyecto_id = :P and nombre = 'Preliminares' \gset

-- ── Gasto ──
select registrar_gasto(pg_temp.j('{"id":"c2800000-0000-0000-0000-000000000001","tipo":"gasto","concepto":"Cemento","monto":1250,"fecha":"2026-12-20","proveedor":"Ferrosa","concepto_id":"' || :'estr' || '"}')) as g1 \gset
select ok((select comprometido = 1250 and pagado = 1250 and por_pagar = 0 and fecha = '2026-12-20' from v_compras_resumen where compra_id = :'g1'), 'gasto: queda pagado completo con su fecha');
select ok((select c.nombre = 'Mi bolsa' from pagos p join cajas c on c.id = p.caja_id where p.compra_id = :'g1'), 'gasto: sin decir caja, sale de Mi bolsa');
select ok(registrar_gasto(pg_temp.j('{"id":"c2800000-0000-0000-0000-000000000001","concepto":"Otra cosa","monto":9}')) = :'g1' and pg_temp.gastado() = 1250, 'gasto: reintentar no duplica ni cambia');
select ok((select count(*) = 1 from proveedores where empresa_id = :E and nombre = 'Ferrosa'), 'gasto: crea el proveedor una vez');
select debe_fallar($$select registrar_gasto(pg_temp.j('{"id":"c2800000-0000-0000-0000-0000000000f1","concepto":" ","monto":5}'))$$, 'qué compraste', 'gasto sin concepto no se guarda');
select debe_fallar($$select registrar_gasto(pg_temp.j('{"id":"c2800000-0000-0000-0000-0000000000f2","concepto":"X"}'))$$, 'monto', 'gasto sin monto no se guarda');
select debe_fallar(format($q$select registrar_gasto(pg_temp.j('{"id":"c2800000-0000-0000-0000-0000000000f3","concepto":"X","monto":5,"concepto_id":"%s"}'))$q$, (select id from conceptos_obra where proyecto_id <> :P limit 1)), 'no es de esta obra', 'gasto: no acepta la partida de otra obra');
select ok(not exists (select 1 from compras where id::text like 'c2800000%f%'), 'un gasto rechazado no deja nada a medias');
select registrar_gasto(pg_temp.j('{"id":"c2800000-0000-0000-0000-000000000002","fecha":"2026-12-21","pagado":false,"concepto_nuevo":"Jardín","renglones":[{"texto":"Lirios","cantidad":3,"unidad":"pza","monto":100},{"texto":"Tierra","monto":50.55}]}')) as g2 \gset
select ok((select comprometido = 150.55 and pagado = 0 from v_compras_resumen where compra_id = :'g2') and (select sum(importe) = 150.55 from compra_lineas where compra_id = :'g2'), 'gasto con renglones: 3 piezas por $100 suma exacto y queda por pagar');
select ok((select count(*) = 2 from compra_lineas l join conceptos_obra c on c.id = l.concepto_id where l.compra_id = :'g2' and c.nombre = 'Jardín'), 'gasto: crea la partida nueva');
select pagar_compra('d2800000-0000-0000-0000-000000000001', :'g2'), pagar_compra('d2800000-0000-0000-0000-000000000001', :'g2');
select ok((select por_pagar = 0 and pagado = 150.55 from v_compras_resumen where compra_id = :'g2'), 'pagar: liquida lo que falta y reintentar no duplica');
select debe_fallar(format('select pagar_compra(gen_random_uuid(), %L)', :'g2'), 'ya está pagada', 'pagar: no se paga dos veces');

-- ── Raya, anticipo, abono y finiquito ──
select registrar_gasto(pg_temp.j('{"id":"e2800000-0000-0000-0000-000000000001","tipo":"raya","persona":"Isaac","sueldo":500,"monto":1500,"concepto_id":"' || :'estr' || '"}')) as r1 \gset
select registrar_gasto(pg_temp.j('{"id":"e2800000-0000-0000-0000-000000000002","tipo":"raya","persona":" isaac ","monto":250}')) as r2 \gset
select ok((select count(*) = 1 and max(sueldo_diario) = 500 from trabajadores where empresa_id = :E and lower(nombre) = 'isaac') and (select count(*) = 1 from contratos_mano_obra k where proyecto_id = :P and forma_pago = 'dia'), 'raya: misma persona y mismo contrato aunque se escriba distinto');
select registrar_gasto(pg_temp.j('{"id":"e2800000-0000-0000-0000-000000000003","tipo":"anticipo","persona":"Javier","trato":5000,"monto":2000,"concepto_id":"' || :'estr' || '"}')) as a1 \gset
select contrato_id as trato from pagos_mano_obra where id = :'a1' \gset
select registrar_gasto(pg_temp.j('{"id":"e2800000-0000-0000-0000-000000000004","tipo":"abono","contrato_id":"' || :'trato' || '","monto":1000}'));
select ok((select monto_contratado = 5000 and pagado = 3000 and falta = 2000 and not finiquitado from v_contratos_saldo where contrato_id = :'trato'), 'trato de $5,000: anticipo $2,000 + abono $1,000, quedan $2,000');
select registrar_gasto(pg_temp.j('{"id":"e2800000-0000-0000-0000-000000000005","tipo":"finiquito","contrato_id":"' || :'trato' || '","monto":2000}')) as f1 \gset
select ok((select falta = 0 and finiquitado from v_contratos_saldo where contrato_id = :'trato'), 'finiquito: cierra el trato');
select debe_fallar(format($q$select registrar_gasto(pg_temp.j('{"id":"e2800000-0000-0000-0000-0000000000f1","tipo":"abono","contrato_id":"%s","monto":10}'))$q$, :'trato'), 'finiquitado', 'a un trato cerrado no se le abona');
select registrar_gasto(pg_temp.j('{"id":"e2800000-0000-0000-0000-000000000006","tipo":"anticipo","persona":"Javier","monto":300}'));
select ok((select count(*) = 2 from contratos_mano_obra where proyecto_id = :P and forma_pago = 'destajo'), 'otro trabajo de la misma persona abre un trato nuevo');
select ok(pg_temp.gastado() = 1250 + 150.55 + 1500 + 250 + 2000 + 1000 + 2000 + 300, 'todo suma en el costo de la obra');

-- ── Corregir una compra ──
select corregir_gasto(pg_temp.j('{"id":"' || :'g1' || '","monto":1300,"concepto":"Cemento gris","concepto_id":"' || :'prel' || '","fecha":"2026-12-19"}'));
select ok((select comprometido = 1300 and pagado = 1300 and fecha = '2026-12-19' from v_compras_resumen where compra_id = :'g1') and (select descripcion = 'Cemento gris' and concepto_id = :'prel' from compra_lineas where compra_id = :'g1'), 'corregir compra: cambia monto, concepto, partida y fecha, y sigue pagada');
select ok((select count(*) filter (where cancelado_en is null) = 1 and count(*) filter (where motivo_cancelacion = 'Corregido') = 1 from pagos where compra_id = :'g1') and (select fecha = '2026-12-19' from pagos where compra_id = :'g1' and cancelado_en is null), 'corregir compra: el pago anterior queda en el historial como corregido');
select count(*) as antes from pagos where compra_id = :'g1' \gset
select corregir_gasto(pg_temp.j('{"id":"' || :'g1' || '","monto":1300,"concepto":"Cemento gris"}'));
select ok((select count(*) = :antes from pagos where compra_id = :'g1'), 'corregir sin cambios no mueve los pagos');
select corregir_gasto(pg_temp.j('{"id":"' || :'g1' || '","pagado":false}'));
select ok((select por_pagar = 1300 from v_compras_resumen where compra_id = :'g1'), 'corregir: marcar que no está pagada');
select corregir_gasto(pg_temp.j('{"id":"' || :'g1' || '","pagado":true}'));
select ok((select por_pagar = 0 from v_compras_resumen where compra_id = :'g1'), 'corregir: volver a marcar pagada');
select debe_fallar(format($q$select corregir_gasto('{"id":"%s","monto":10}')$q$, :'g2'), 'varios renglones', 'compra con varios renglones: pide corregir cada uno');
select id as l1 from compra_lineas where compra_id = :'g2' and descripcion = 'Lirios' \gset
select corregir_gasto(format('{"id":"%s","renglones":[{"id":"%s","texto":"Lirios blancos","monto":120},{"texto":"Abono","monto":30}]}', :'g2', :'l1')::jsonb);
select ok((select comprometido = 150 and pagado = 150 from v_compras_resumen where compra_id = :'g2') and (select string_agg(descripcion, '|' order by descripcion) = 'Abono|Lirios blancos' from compra_lineas where compra_id = :'g2' and cancelado_en is null) and (select count(*) = 1 from compra_lineas where compra_id = :'g2' and cancelado_en is not null), 'corregir renglones: cambia, agrega y quita sin borrar');
select ok((select cantidad = 3 and importe = 120 from compra_lineas where id = :'l1'), 'corregir renglón: conserva la cantidad');
select ok((select count(distinct concepto_id) = 1 from compra_lineas where compra_id = :'g2' and cancelado_en is null), 'el renglón nuevo queda en la misma partida');

-- ── Corregir un pago a persona ──
insert into fotos_obra (empresa_id, proyecto_id, tipo, ruta, pago_id) values (:E, :P, 'ticket', 'a0000000-0000-0000-0000-00000000000a/recibo.jpg', :'r1');
select corregir_gasto(pg_temp.j('{"id":"' || :'r1' || '","nuevo_id":"e2800000-0000-0000-0000-000000000011","monto":1750,"concepto_id":"' || :'prel' || '"}')) as r1b \gset
select corregir_gasto(pg_temp.j('{"id":"' || :'r1' || '","nuevo_id":"e2800000-0000-0000-0000-000000000011","monto":1750}'));
select ok((select cancelado_en is not null and motivo_cancelacion = 'Corregido' from pagos_mano_obra where id = :'r1') and (select monto = 1750 and tipo = 'raya' and concepto_id = :'prel' and cancelado_en is null from pagos_mano_obra where id = :'r1b') and (select count(distinct contrato_id) = 1 from pagos_mano_obra where id in (:'r1', :'r1b')), 'corregir raya: cancela la anterior, crea la nueva en el mismo contrato y reintentar no duplica');
select ok((select count(*) = 1 from fotos_obra where pago_id = :'r1b' and cancelado_en is null) and not exists (select 1 from fotos_obra where pago_id = :'r1' and cancelado_en is null), 'corregir: el comprobante pasa al registro nuevo');
select corregir_gasto(format('{"id":"%s","nuevo_id":"e2800000-0000-0000-0000-000000000012","persona":"Kevin","tipo":"raya"}', :'r1b')::jsonb) as r1c \gset
select ok((select t.nombre = 'Kevin' and k.forma_pago = 'dia' from pagos_mano_obra p join contratos_mano_obra k on k.id = p.contrato_id join trabajadores t on t.id = k.trabajador_id where p.id = :'r1c'), 'corregir: cambiar de persona usa su propio contrato');
select corregir_gasto(format('{"id":"%s","nuevo_id":"e2800000-0000-0000-0000-000000000013","monto":1900}', :'f1')::jsonb) as f2 \gset
select ok((select falta = 100 and finiquitado from v_contratos_saldo where contrato_id = :'trato'), 'corregir finiquito: el trato sigue cerrado con el monto nuevo');
select debe_fallar(format($q$select corregir_gasto('{"id":"%s","nuevo_id":"%s","monto":1}')$q$, :'f1', gen_random_uuid()), 'ya estaba cancelado', 'no se corrige dos veces el mismo registro');

-- ── Cancelar ──
select cancelar_gasto(:'f2', 'Me equivoqué'), cancelar_gasto(:'f2');
select ok((select not finiquitado and falta = 2000 from v_contratos_saldo where contrato_id = :'trato') and (select motivo_cancelacion = 'Me equivoqué' from pagos_mano_obra where id = :'f2'), 'cancelar finiquito: reabre el trato, guarda el motivo y repetir no falla');
insert into recepciones (empresa_id, compra_linea_id, cantidad) values (:E, :'l1', 1);
select cancelar_gasto(:'g2');
select ok((select estado = 'cancelada' and comprometido = 0 and pagado = 0 from v_compras_resumen where compra_id = :'g2') and not exists (select 1 from recepciones where compra_linea_id = :'l1' and cancelado_en is null), 'cancelar compra: cancela pagos y entregas, y deja de sumar');
select debe_fallar(format($q$select corregir_gasto('{"id":"%s","concepto":"x"}')$q$, :'g2'), 'ya no se corrige', 'una compra cancelada no se corrige');
select debe_fallar($$select cancelar_gasto(gen_random_uuid())$$, 'No encontré', 'cancelar algo que no existe avisa');
select ok(pg_temp.gastado() = 1300 + 250 + 1750 + 2000 + 1000 + 300, 'después de corregir y cancelar, el costo cuadra');

-- ── Presupuesto editado: versión nueva, gastos en su lugar ──
insert into cambios (empresa_id, proyecto_id, tipo, descripcion, importe, estado) values (:E, :P, 'extra', 'Barda', 1000, 'aprobado');
select id as ren from partidas where presupuesto_id = :'v1' and clave = '1.1' \gset
reset role; alter table insumos_apu disable trigger t_borrador; insert into insumos_apu (empresa_id, partida_id, descripcion, cantidad, precio) values (:E, :'ren', 'Cal', 2, 10); alter table insumos_apu enable trigger t_borrador; set role authenticated;
select guardar_presupuesto(pg_temp.j(format('{"id":"b2800000-0000-0000-0000-000000000002","capitulos":[{"nombre":"PRELIMINARES","partidas":[{"clave":"1.1","texto":"Trazo y nivelación","unidad":"m2","cantidad":12,"pu":100,"origen":"%s"}]},{"nombre":"Techos","concepto_id":"%s","partidas":[{"texto":"Lámina","cantidad":1,"pu":4000}]}]}', :'ren', :'estr'))) as v2 \gset
select ok((select presupuesto_base = 5200 and presupuesto_vigente = 6200 from v_proyecto_finanzas where proyecto_id = :P) and (select estado = 'reemplazado' from presupuestos where id = :'v1') and (select count(*) = 3 from partidas where presupuesto_id = :'v1'), 'presupuesto editado: base nueva, extras intactos y la versión anterior completa');
select ok((select concepto_id = :'prel' from partidas where presupuesto_id = :'v2' and clave = '1.1') and (select concepto_id = :'estr' from partidas where presupuesto_id = :'v2' and capitulo = 'Techos'), 'presupuesto editado: cada capítulo conserva la partida de sus gastos aunque cambie de nombre');
select ok((select count(*) = 1 from insumos_apu i join partidas p on p.id = i.partida_id where p.presupuesto_id = :'v2'), 'presupuesto editado: conserva el análisis de precio');
select debe_fallar($$select guardar_presupuesto(pg_temp.j('{"id":"b2800000-0000-0000-0000-0000000000f1","capitulos":[{"nombre":"Vacío","partidas":[]}]}'))$$, 'no tiene conceptos', 'un presupuesto vacío no reemplaza al bueno');
select ok((select count(*) = 2 from presupuestos where proyecto_id = :P), 'un presupuesto rechazado no deja versión a medias');

-- ── Otra empresa no puede tocar nada ──
select set_config('request.jwt.claim.sub', '22222222-2222-2222-2222-222222222222', false);
select debe_fallar($$select registrar_gasto(pg_temp.j('{"id":"c2800000-0000-0000-0000-0000000000e1","concepto":"X","monto":5}'))$$, 'No encontré la obra', 'la empresa B no registra en la obra de A');
select debe_fallar(format('select cancelar_gasto(%L)', :'g1'), 'No encontré', 'la empresa B no cancela gastos de A');
select debe_fallar(format($q$select corregir_gasto('{"id":"%s","monto":1}')$q$, :'g1'), 'No encontré', 'la empresa B no corrige gastos de A');
select debe_fallar(format('select pagar_compra(gen_random_uuid(), %L)', :'g1'), 'No encontré', 'la empresa B no paga compras de A');
select debe_fallar($$select guardar_presupuesto(pg_temp.j('{"id":"b2800000-0000-0000-0000-0000000000e1","capitulos":[{"nombre":"X","partidas":[{"texto":"x","cantidad":1,"pu":1}]}]}'))$$, 'No encontré la obra', 'la empresa B no cambia el presupuesto de A');
select ok((select count(*) = 0 from v_costo_concepto where proyecto_id = :P), 'la empresa B no ve los costos de A');
reset role;
set role anon;
select debe_fallar($$select registrar_gasto('{}'::jsonb)$$, 'permission denied', 'sin sesión no se puede registrar');
reset role;
\echo 'TODAS LAS PRUEBAS 028 PASARON'
